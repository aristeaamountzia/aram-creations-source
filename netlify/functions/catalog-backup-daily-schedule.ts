import { createBackup, dispatchBackupJob, type BackupContext } from '../../server/catalog-backups';
export default async function handler(_request: Request, context?: BackupContext) {
  await createBackup(new Date(), undefined, (id, token) => dispatchBackupJob(id, token, context), undefined, 'full');
  return new Response(null, { status: 204 });
}
// Daily full backup, including catalogHistory and its parts. 03:00 UTC =
// 05:00/06:00 Athens. The 30-minute frequent tier keeps catalog/orders
// granularity without re-reading the whole history 48 times a day.
export const config = { schedule: '0 3 * * *' };
