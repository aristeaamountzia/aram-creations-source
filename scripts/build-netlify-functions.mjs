import { copyFile, mkdir, readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = join(root, "netlify", "functions");
const output = join(root, ".netlify", "functions-dist");
const shell = await readFile(join(root, 'dist', 'index.html'), 'utf8');
const script = shell.match(/<script\s+type="module"[^>]*\ssrc="(\/assets\/[A-Za-z0-9._-]+\.js)"/i)?.[1];
const styles = [...shell.matchAll(/<link\s+rel="stylesheet"[^>]*\shref="(\/assets\/[A-Za-z0-9._-]+\.css)"/gi)].map(match => match[1]);
if (!script || !styles.length) throw new Error('Built storefront entry assets are missing from dist/index.html.');

await mkdir(output, { recursive: true });
await copyFile(join(source, "api.ts"), join(output, "api.ts"));
await build({
  entryPoints: [join(source, "backoffice-ai.ts")],
  outfile: join(output, "backoffice-ai.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "bundle",
  external: ["firebase-admin"],
  target: "node20",
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
});

await build({
  entryPoints: [join(source, "orders.ts")], outfile: join(output, "orders.mjs"),
  bundle: true, platform: "node", format: "esm", packages: "bundle", target: "node20",
  external: ["firebase-admin"],
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
});

await build({
  entryPoints: [join(source, 'media.ts')], outfile: join(output, 'media.mjs'), bundle: true,
  platform: 'node', format: 'esm', packages: 'bundle', target: 'node20',
  external: ['firebase-admin'],
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
});

for (const name of ['artist-profile', 'shop-metrics', 'contact', 'catalog-backups', 'catalog-backup-schedule', 'catalog-backup-daily-schedule', 'catalog-backup-worker', 'order-email-retry', 'withdrawals', 'order-email-test', 'wix-project', 'stripe-confirm', 'stripe-webhook', 'vinted-reviews', 'public-content']) {
  const define = name === 'public-content'
    ? { 'process.env.CONTEXT': JSON.stringify(process.env.CONTEXT || ''), '__ARAM_PRODUCT_APP_ASSETS__': JSON.stringify({ script, styles }) }
    : undefined;
  await build({ entryPoints: [join(source, `${name}.ts`)], outfile: join(output, `${name}.mjs`), bundle: true, define, platform: 'node', format: 'esm', packages: 'bundle', target: 'node20', external: ['firebase-admin'], banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
}

// Firebase's Firestore SDK loads protobuf files relative to its own CommonJS
// modules. Keep it external here and in netlify.toml so those paths survive.
// Importing the finished bundles catches runtime failures before a deploy.
const bundles = (await readdir(output)).filter(name => name.endsWith('.mjs'));
for (const name of bundles) await import(pathToFileURL(join(output, name)).href);
const publicContent = await import(pathToFileURL(join(output, 'public-content.mjs')).href);
const expectedPublicContentPaths = [
  '/sitemap.xml', '/product/:id', '/en/product/:id', '/portfolio/:id', '/en/portfolio/:id',
  '/collection/:id', '/en/collection/:id', '/api/public-portfolio', '/api/public-catalog',
];
if (JSON.stringify(publicContent.config?.path) !== JSON.stringify(expectedPublicContentPaths)) {
  throw new Error('The public-content function is missing its expected Netlify custom paths.');
}
console.log(`Netlify Functions prepared and import-checked (${bundles.length} bundles).`);
