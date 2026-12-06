import { writeFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { fetchRetry, sleep } from './env.mjs';

// Wikimedia limita le richieste: una alla volta, con pause e tentativi.
async function wiki(host, params) {
  const p = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let k = 0; k < 5; k++) {
    await sleep(1200 + k * 4000);
    const r = await fetchRetry(`https://${host}/w/api.php?${p}`);
    const txt = await r.text();
    if (txt.startsWith('{')) return JSON.parse(txt);
  }
  throw new Error('Wikimedia: troppe richieste');
}

async function fileUrl(host, title) {
  const d = await wiki(host, { action: 'query', titles: title, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '1024' });
  const page = d.query?.pages?.[0];
  const ii = page?.imageinfo?.[0];
  if (!ii) return null;
  const lic = ii.extmetadata?.LicenseShortName?.value ?? '';
  return { url: ii.thumburl ?? ii.url, page: ii.descriptionurl, license: lic.replace(/<[^>]+>/g, '') };
}

/** Logo da una pagina di Wikipedia (file con "logo" nel nome) o da una ricerca su Commons. */
export async function fetchLogo(spec, outDir) {
  let found = null;
  if (spec.file) { found = await fileUrl('commons.wikimedia.org', spec.file); if (found) found.title = spec.file; }
  for (const page of found ? [] : spec.pages ?? []) {
    const d = await wiki('en.wikipedia.org', { action: 'query', titles: page, prop: 'images', imlimit: '200', redirects: '1' });
    const imgs = (d.query?.pages?.[0]?.images ?? []).map((i) => i.title).filter((t) => /logo/i.test(t) && !/commons-logo|wiki|flag|icon|symbol|edit|question|indycar|arrow|bruce|kiwi|formula.?e\b|extreme/i.test(t));
    const re = spec.match ?? /./;
    const pick = imgs.filter((t) => re.test(t)).sort((a, b) => Number(/20(2[5-6])/.test(b)) - Number(/20(2[5-6])/.test(a)) || Number(/\.svg$/i.test(b)) - Number(/\.svg$/i.test(a)))[0];
    if (pick) { found = await fileUrl('en.wikipedia.org', pick); if (found) { found.title = pick; break; } }
  }
  if (!found && spec.commons) {
    const d = await wiki('commons.wikimedia.org', { action: 'query', list: 'search', srsearch: `${spec.commons} filetype:bitmap|drawing`, srnamespace: '6', srlimit: '5' });
    const pick = (d.query?.search ?? []).map((s) => s.title).find((t) => /logo/i.test(t));
    if (pick) { found = await fileUrl('commons.wikimedia.org', pick); if (found) found.title = pick; }
  }
  if (!found) throw new Error('logo non trovato');
  const r = await fetchRetry(found.url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  mkdirSync(outDir, { recursive: true });
  const file = `${outDir}/${spec.id}.png`;
  // PNG con trasparenza, lato massimo 1024 px, ritagliato
  await sharp(buf).trim().resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).png().toFile(file);
  return { file, ...found };
}
