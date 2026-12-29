import { adminDatabase } from '../../server/admin-database';
import { retryNotifications } from '../../server/order-notifications';
import { retryWithdrawals } from '../../server/withdrawals';
export default async function handler() {
  const { db } = adminDatabase();
  await Promise.all([retryNotifications(db), retryWithdrawals(db)]);
  return new Response(null, { status: 204 });
}
export const config = { schedule: '*/10 * * * *' };
