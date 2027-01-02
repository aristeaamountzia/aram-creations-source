import { createBackup, dispatchBackupJob, type BackupContext } from '../../server/catalog-backups';
export default async function handler(_request: Request, context?: BackupContext) {
  await createBackup(new Date(), undefined, (id, token) => dispatchBackupJob(id, token, context), undefined, 'full');
  return new Response(null, { status: 204 });
}
// Daily full backup, including catalogHistory and its parts. 03:00 UTC =
// 05:00/06:00 Athens. This is the only scheduled backup; a manual full
// backup remains available from the Back Office.
export const config = { schedule: '0 3 * * *' };
