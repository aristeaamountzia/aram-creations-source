import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

// The Firestore emulator integration runs separately; all offline tests are discovered.
const integration = new Set([
  'server/orders-integration.test.ts',
  'server/portfolio-integration.test.ts',
  'server/portfolio-privacy-integration.test.ts',
  'server/shop-catalog-integration.test.ts',
  'server/shop-settings-integration.test.ts',
  'server/vinted-import-integration.test.ts',
  'server/stripe-checkout-integration.test.ts',
  'server/stripe-webhook-integration.test.ts',
]);
function discover(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? discover(path) : path.endsWith('.test.ts') ? [path.replaceAll('\\', '/')] : [];
  });
}
const files = ['server', 'tests'].flatMap(discover).filter(path => !integration.has(path)).sort();
if (!files.length) throw new Error('No offline tests were found.');
const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', ...files], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
