import { writeFile, rename } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
const url = 'https://globallockersprod.z28.web.core.windows.net/PROD/greece/lockers/all.json';
const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
if (!response.ok) throw Error('BOX NOW locator HTTP '+response.status);
const bytes = Buffer.from(await response.arrayBuffer());
const data = JSON.parse((bytes[0]===31 && bytes[1]===139 ? gunzipSync(bytes) : bytes).toString('utf8'));
const rows = Object.values(data).map(p => {
  const parts=p.address.match(/^(.+),\s*([^,]+),\s*(\d{3}\s?\d{2})\s*$/);
  if (!parts || !p.title || !p.id) throw Error('Incomplete BOX NOW point '+p.id);
  return {id:String(p.id),name:p.title,address:parts[1].trim(),city:parts[2].trim(),postalCode:parts[3].replace(/\s/g,'')};
});
if (!rows.length) throw Error('Empty BOX NOW list');
const file = new URL('../src/data/boxnow-lockers.json',import.meta.url);
const tmp = new URL(file.href+'.tmp');
await writeFile(tmp,'[\n'+rows.map(r=>'  '+JSON.stringify(r)).join(',\n')+'\n]\n');
await rename(tmp,file);
console.log('BOX NOW lockers:',rows.length);
