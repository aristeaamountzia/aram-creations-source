import { adminDatabase } from '../../server/admin-database';
import { notifyWithdrawal, parseDeclaration, recordWithdrawal, WithdrawalError } from '../../server/withdrawals';

const reply = (data: unknown, status: number) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});

export default async function handler(request: Request, context?: { ip?: string; waitUntil?: (work: Promise<unknown>) => void }) {
  if (request.method !== 'POST') return reply({ok:false,error:'METHOD_NOT_ALLOWED'},405);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return reply({ok:false,error:'JSON_REQUIRED'},415);
  const origin=request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return reply({ok:false,error:'ORIGIN_MISMATCH'},403);
  try {
    const body=await request.text();
    if (body.length>8192) return reply({ok:false,error:'TOO_LARGE'},413);
    const declaration=parseDeclaration(JSON.parse(body));
    const {db}=adminDatabase();
    const receivedAt=await recordWithdrawal(db,declaration,context?.ip || 'unknown');
    // Both deliveries are already queued. Netlify can dispatch them immediately
    // after responding. A cold start or interrupted worker is covered by the scheduler.
    if (context?.waitUntil) {
      context.waitUntil(Promise.allSettled([
        notifyWithdrawal(db,declaration.requestId,'customer'),
        notifyWithdrawal(db,declaration.requestId,'owner'),
      ]));
    }
    return reply({ok:true,requestId:declaration.requestId,receivedAt},200);
  } catch(error) {
    if(error instanceof SyntaxError) return reply({ok:false,error:'INVALID_JSON'},400);
    if(error instanceof WithdrawalError) return reply({ok:false,error:error.message},error.status);
    return reply({ok:false,error:'WITHDRAWAL_UNAVAILABLE'},503);
  }
}
