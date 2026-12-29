import { createHash } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { customerProvider, deliverEmail, OWNER_EMAIL } from './order-notifications';
import { sendGmailReceipt } from './gmail-receipts';

type Declaration = { requestId: string; name: string; email: string; orderReference: string; locale: 'el' | 'en' };
type Receipt = Declaration & { receivedAt: string };
type Recipient = 'customer' | 'owner';
type Provider = 'gmail' | 'resend';
const recipients: Recipient[] = ['customer', 'owner'];
export class WithdrawalError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function parseDeclaration(input: unknown): Declaration {
  const data = (input || {}) as Record<string, unknown>;
  function field(key: string, maxLength: number) {
    const raw = data[key];
    if (typeof raw !== 'string' || !raw.trim() || raw.length > maxLength || /[\u0000-\u001f\u007f]/u.test(raw))
      throw new WithdrawalError(400, 'INVALID_DECLARATION');
    return raw.trim();
  }
  const requestId = field('requestId', 36), email = field('email', 254), locale = data.locale;
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(requestId) ||
      !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || (locale !== 'el' && locale !== 'en'))
    throw new WithdrawalError(400, 'INVALID_DECLARATION');
  return {requestId, name: field('name', 120), orderReference: field('orderReference', 250), email, locale};
}

export function withdrawalMessage(receipt: Receipt, audience: Recipient) {
  const en = audience === 'customer' && receipt.locale === 'en';
  const subject = en ? 'Acknowledgement of withdrawal' : 'Βεβαίωση παραλαβής υπαναχώρησης';
  const text = [
    en ? 'Aram Creations received the following declaration.' : 'Το Aram Creations έλαβε την ακόλουθη δήλωση.',
    en ? 'I hereby withdraw from the contract identified below.' : 'Δηλώνω ότι υπαναχωρώ από τη σύμβαση που προσδιορίζεται παρακάτω.',
    (en ? 'Name: ' : 'Ονοματεπώνυμο: ') + receipt.name,
    (en ? 'Order or contract: ' : 'Παραγγελία ή σύμβαση: ') + receipt.orderReference,
    'Email: ' + receipt.email,
    (en ? 'Date and time received (UTC): ' : 'Ημερομηνία και ώρα παραλαβής (UTC): ') + receipt.receivedAt,
    (en ? 'Reference: ' : 'Κωδικός: ') + receipt.requestId,
    OWNER_EMAIL,
  ].join('\n');
  return {subject: subject+' | Aram Creations', text, to: audience === 'customer' ? receipt.email : OWNER_EMAIL};
}

async function sendReceipt(receipt: Receipt, audience: Recipient, provider: Provider) {
  const message = withdrawalMessage(receipt,audience);
  const id = 'withdrawal-'+receipt.requestId+'-'+audience;
  if (provider === 'gmail') return sendGmailReceipt(id, {...message, sender: process.env.CUSTOMER_GMAIL_USER?.trim() || OWNER_EMAIL});
  const key = process.env.RESEND_API_KEY;
  const from = (audience === 'owner' ? process.env.ORDER_NOTIFICATION_FROM || 'onboarding@resend.dev' :
    process.env.CUSTOMER_ORDER_FROM || process.env.ORDER_NOTIFICATION_FROM || '').trim();
  if (!key || !from || (audience === 'customer' && /@resend\.dev$/i.test(from))) throw Error('MAIL_NOT_CONFIGURED');
  return deliverEmail(key,id,{...message,from:'Aram Creations <'+from+'>',to:[message.to]},fetch);
}

export async function recordWithdrawal(db: Firestore, declaration: Declaration, ip: string) {
  const ref = db.collection('withdrawals').doc(declaration.requestId);
  const now = Date.now(), receivedAt = new Date(now).toISOString();
  const counters = [['recipient',declaration.email.toLowerCase(),8],['network',ip,40]] as const;
  return db.runTransaction(async tx => {
    const prior = (await tx.get(ref)).data();
    if (prior) {
      if (Object.entries(declaration).some(([k,v])=>prior[k] !== v)) throw new WithdrawalError(409,'REQUEST_ID_IN_USE');
      return String(prior.receivedAt);
    }
    const limits = await Promise.all(counters.map(async ([kind,value,max]) => {
      const digest = createHash('sha256').update(kind+' '+value).digest('hex');
      const counter = db.collection('withdrawalLimits').doc(digest);
      const saved = (await tx.get(counter)).data();
      const count = saved?.until > now ? Number(saved?.count) : 0;
      if (count >= max) throw new WithdrawalError(429,'TRY_LATER');
      return {counter,count:count+1,until:count ? saved!.until : now+3600000};
    }));
    for (const {counter,count,until} of limits) tx.set(counter,{count,until});
    tx.create(ref,{...declaration,receivedAt,customer:{state:'pending',next:now},owner:{state:'pending',next:now}});
    return receivedAt;
  });
}

export async function notifyWithdrawal(db: Firestore, id: string, audience: Recipient, send = sendReceipt) {
  const ref=db.collection('withdrawals').doc(id);
  const claim=await db.runTransaction(async tx=>{
    const record=(await tx.get(ref)).data(), state=record?.[audience], now=Date.now();
    if (!record || !state || state.next == null || state.next > now) return null;
    const provider: Provider=state.provider || (audience === 'owner' ? 'resend' : customerProvider());
    // A worker may have died after SMTP accepted the message. Resend's idempotency window is 24h.
    if (state.smtpInFlight || (provider==='resend' && state.firstAttempt && now-state.firstAttempt >= 23*3600000)) {
      tx.update(ref,{[audience+'.state']:'review_required',[audience+'.next']:FieldValue.delete()});
      return null;
    }
    const attempt=(state.attempt||0)+1;
    tx.update(ref,{[audience]:{state:'pending',provider,attempt,firstAttempt:state.firstAttempt||now,next:now+120000,smtpInFlight:provider==='gmail'}});
    return {receipt:record as Receipt,provider,attempt};
  });
  if (!claim) return;
  let state='sent';
  try { await send(claim.receipt,audience,claim.provider); }
  catch(error) {
    const knownFailure = /^MAIL_GMAIL_(NOT_CONFIGURED|AUTH|REJECTED|CONNECTION)$/.test(error instanceof Error ? error.message : '');
    state = claim.provider==='gmail' && !knownFailure ? 'review_required' : 'pending';
  }
  await db.runTransaction(async tx=>{
    const current=(await tx.get(ref)).get(audience);
    if (current?.attempt !== claim.attempt || current?.state !== 'pending') return;
    tx.update(ref,{[audience+'.state']:state,[audience+'.smtpInFlight']:false,
      [audience+'.next']:state==='pending' ? Date.now()+600000 : FieldValue.delete()});
  });
}

export async function retryWithdrawals(db: Firestore) {
  await Promise.all(recipients.map(async audience=>{
    const due=await db.collection('withdrawals').where(audience+'.next','<=',Date.now()).limit(5).get();
    for(const row of due.docs) await notifyWithdrawal(db,row.id,audience);
  }));
}
