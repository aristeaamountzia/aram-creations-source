import { createBackup, dispatchBackupJob, type BackupContext } from '../../server/catalog-backups';
export default async function handler(_request: Request, context?: BackupContext) {
  await createBackup(new Date(), undefined, (id, token) => dispatchBackupJob(id, token, context), undefined, 'frequent');
  return new Response(null, { status: 204 });
}
// Frequent tier, every 30 minutes: catalog, Portfolio, settings, orders,
// notifications and the artist profile — but NOT the unbounded catalogHistory
// and its parts, whose re-read 48x/day was the major Firestore read cost.
// History is captured by the daily full backup (catalog-backup-daily-schedule)
// and by the manual "Backup now" button.
export const config = { schedule: '*/30 * * * *' };
