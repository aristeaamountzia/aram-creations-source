import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import handler from '../netlify/functions/withdrawals';
import { parseDeclaration, recordWithdrawal, notifyWithdrawal, withdrawalMessage } from '../server/withdrawals';

const data={requestId:randomUUID(),name:'QA Test',orderReference:'QA — test order',email:'qa@example.invalid',locale:'en' as const};
test('withdrawal confirmations preserve the declared contract and time in both languages',()=>{
  assert.deepEqual(parseDeclaration(data),data);
  for(const locale of ['el','en'] as const) {
    const receipt={...data,locale,receivedAt:'2026-12-28T13:00:00.000Z'};
    for (const audience of ['owner','customer'] as const) {
      const message=withdrawalMessage(receipt,audience);
      for (const field of [data.name,data.orderReference,data.email,data.requestId,receipt.receivedAt]) assert.ok(message.text.includes(field));
      assert.equal(message.to,audience==='owner'?'aristeaamnta@gmail.com':data.email);
    }
  }
});
test('withdrawal rejects invalid submissions before accessing storage',async()=>{
  for(const change of [{name:''},{email:'bad'},{locale:'unknown'},{requestId:'?'},{orderReference:'one\ntwo'}])
    assert.throws(()=>parseDeclaration({...data,...change}));
  const request=new Request('https://example.test/api/withdrawals',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'});
  assert.equal((await handler(request)).status,400);
});
test('withdrawal retries, collision handling and receipt state on local Firestore', {
  skip: !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ''),
},async()=>{
  const app=initializeApp({projectId:'demo-aram-qa'},'withdrawal-qa');
  try {
    const db=getFirestore(app),ip=randomUUID();
    const [first,second]=await Promise.all([recordWithdrawal(db,data,ip),recordWithdrawal(db,data,ip)]);
    assert.equal(first,second);
    await assert.rejects(recordWithdrawal(db,{...data,name:'Different'},ip),/REQUEST_ID_IN_USE/);
    let count=0;
    const send=async()=>{count++;return 'qa-receipt'};
    await Promise.all([notifyWithdrawal(db,data.requestId,'customer',send),notifyWithdrawal(db,data.requestId,'customer',send)]);
    assert.equal(count,1);
    await notifyWithdrawal(db,data.requestId,'owner',async()=>{throw Error('MAIL_HTTP_503')});
    const ref=db.doc('withdrawals/'+data.requestId);
    assert.equal((await ref.get()).get('owner.state'),'pending');
    await ref.update({'owner.next':0});
    await notifyWithdrawal(db,data.requestId,'owner',send);
    assert.equal((await ref.get()).get('owner.state'),'sent');
    assert.equal((await ref.get()).get('customer.state'),'sent');
    assert.equal(count,2);
  }finally{await deleteApp(app)}
});
