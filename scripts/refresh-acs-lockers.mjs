import { chromium } from 'playwright-core';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

// Both sources are available to visitors. Let the official public locator load
// its own dataset. No ACS account or partner credentials are required.
const directory = 'https://www.acscourier.net/el/acs-lockers/';
const locator = 'https://www.acscourier.net/el/myacs/ta-ergaleia-mou/anazitisi-simeiwn/?branchTypes=5';
const file = fileURLToPath(new URL('../src/data/acs-lockers.json', import.meta.url));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const listing = await page.request.get(directory, { timeout: 60000, maxRetries: 2 });
  if (!listing.ok()) throw Error('ACS directory HTTP '+listing.status());
  const markup = await listing.text();
  const tables = markup.match(/<table\b[^>]*>[\s\S]*?<\/table>/gi);
  if (!tables?.length) throw Error('ACS directory has no HTML table');
  const directoryRows = await page.evaluate(({ markup, base }) => {
    const doc = new DOMParser().parseFromString(markup, 'text/html');
    return Array.from(doc.querySelectorAll('tr td a[href*="/acs-lockers/"]'), link => ({
      url: new URL(link.getAttribute('href'), base).href,
      name: link.textContent.trim()
    }));
  }, { markup: tables.join(''), base: directory });
  await listing.dispose();
  if (!directoryRows.length) throw Error('ACS directory has no locker entries');
  // The directory detail and the locator both load ACS's public branch list.
  async function loadBranches(url) {
    const [response] = await Promise.all([
      page.waitForResponse(r => new URL(r.url()).origin === 'https://api.acscourier.net'
        && new URL(r.url()).pathname === '/api/locators/branches' && r.request().method() !== 'OPTIONS' && r.status() === 200, { timeout: 90000 }),
      page.goto(url, { waitUntil: 'commit', timeout: 60000 })
    ]);
    return response.json();
  }
  const data = await loadBranches(locator).catch(() => loadBranches(directoryRows[0].url));
  if (!data.items?.length || data.count !== data.items.length) throw Error('Incomplete ACS locator response');
  const byId = new Map(), byUrl = new Map();
  const pathKey = value => new URL(value, directory).pathname.toLowerCase().replace(/\/$/, '');
  for (const point of data.items.filter(p => p.typeId === 8 && p.country === 1)) {
    const id = `${point.stationId}-${point.branchId}`;
    const address = point.storeAddress?.match(/^(.+?)[,\s]+(\d{3}\s?\d{2})\s*$/);
    const city = point.storeDescription?.replace(/^ACS\s+(?:Smartpoint\s+)?Locker\s+/i, '').trim();
    if (!address || !city || !point.stationId || !point.branchId || byId.has(id)) throw Error('Incomplete or duplicate ACS point '+id);
    const row = { id, name: point.storeDescription, address: address[1].trim(), city, postalCode: address[2].replace(/\s/g, '') };
    byId.set(id, row);
    if (point.pageUrl) byUrl.set(pathKey(point.pageUrl), row);
  }
  if (!byId.size) throw Error('No active Greek ACS lockers');
  const unmatched = [];
  for (const entry of directoryRows) {
    const row = byUrl.get(pathKey(entry.url));
    if (row) row.name = entry.name;
    else unmatched.push(entry);
  }
  const exceptions = [];
  const allPoints = new Map(data.items.map(p => [`${p.stationId}-${p.branchId}`, p]));
  const decodeId = value => value.replace(/&#x([a-f\d]+);/gi, (_,n)=>String.fromCodePoint(parseInt(n,16)))
    .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)));
  // Some CMS links were renamed. Reconcile them by the public locker ID.
  async function reconcile() {
    while (unmatched.length) {
      const entry = unmatched.pop();
      const res = await page.request.get(entry.url, {timeout:30000, maxRetries:2});
      if (!res.ok()) throw Error('ACS detail unavailable: '+res.status()+' '+entry.url);
      const id = (await res.text()).match(/\blockerId="([^"]+)"/i)?.[1];
      await res.dispose();
      const row = id && byId.get(decodeId(id));
      if (row) row.name = entry.name;
      else {
        const lockerId = id ? decodeId(id) : null;
        const point = lockerId && allPoints.get(lockerId);
        const reason = !lockerId ? 'no-public-id' : !point ? 'absent-from-locator'
          : point.country !== 1 ? 'outside-greece' : 'different-service';
        exceptions.push({ ...entry, id: lockerId, reason });
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, reconcile));
  const rows = [...byId.values()].sort((a,b)=>a.id.localeCompare(b.id,'el'));
  await mkdir(dirname(file), {recursive:true});
  await writeFile(file+'.tmp', '[\n'+rows.map(row=>'  '+JSON.stringify(row)).join(',\n')+'\n]\n');
  const review = fileURLToPath(new URL('./acs-directory-exceptions.json', import.meta.url));
  exceptions.sort((a, b) => a.url.localeCompare(b.url, 'en'));
  await writeFile(review+'.tmp', JSON.stringify(exceptions, null, 2)+'\n');
  await rename(review+'.tmp',review);
  await rename(file+'.tmp',file);
  console.log(`ACS: ${rows.length} active Greek lockers, ${directoryRows.length} directory entries, ${exceptions.length} directory entries without a matching active location.`);
} finally {
  await browser.close();
}
