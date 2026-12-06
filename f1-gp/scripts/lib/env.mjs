import { existsSync, readFileSync } from 'node:fs';

/** Legge una variabile dall'ambiente o dal file .env (senza mai stamparla). */
export function secret(name) {
  if (process.env[name]) return process.env[name];
  for (const f of ['.env', '.env.local']) {
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && m[1] === name) return m[2].replace(/^['"]|['"]$/g, '');
    }
  }
  return null;
}

export const UA = 'f1gp-fetch-assets/0.1 (personal non-commercial game; Node)';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** fetch con tentativi e attesa progressiva */
export async function fetchRetry(url, opts = {}, tries = 4) {
  let last;
  for (let k = 0; k < tries; k++) {
    try {
      const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...(opts.headers || {}) } });
      if (r.status === 429 || r.status >= 500) throw new Error(`HTTP ${r.status}`);
      return r;
    } catch (e) {
      last = e;
      await sleep(1500 * 2 ** k);
    }
  }
  throw last;
}
