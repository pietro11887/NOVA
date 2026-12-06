#!/usr/bin/env python3
"""Pulisce la mappa delle superfici attorno alla pista (surf, letta dalle foto satellitari da sat_side.py).

Nelle foto di piste nel deserto (Abu Dhabi) sabbia chiara, cemento e riflessi vengono letti a macchie
come erba, bianco o ombra: la via di fuga diventa un mosaico. Qui, senza riscaricare le foto:
  - il bianco (cemento, riflessi) diventa asfalto: le righe bianche vere sono disegnate a parte;
  - ombre e alberi isolati prendono la superficie che hanno attorno;
  - le chiazze piccole (erba, ghiaia, vernice) spariscono dentro la superficie che le circonda;
  - un filtro "di maggioranza" largo ammorbidisce i bordi tra una superficie e l'altra.
Uso: python3 tools/surf_clean.py <id>
"""
import base64, io, json, os, sys
from collections import deque
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GRASS, ASPH, GRAVEL, RED, WHITE, BLUE, GREENP, DARK = range(8)
MIN_AREA = {GRASS: 5000, GRAVEL: 1600, BLUE: 700, RED: 300, GREENP: 700, ASPH: 1600}   # pixel da 0,5 m²


def mode_filter(c, ka, kd):
    cnt = np.zeros((8,) + c.shape, np.int16)
    for a in range(-(ka // 2), ka // 2 + 1):
        sh = np.roll(c, a, 0)                       # lungo la pista il giro si chiude
        for b in range(-(kd // 2), kd // 2 + 1):
            if b > 0: s2 = np.concatenate([sh[:, b:], np.repeat(sh[:, -1:], b, 1)], 1)
            elif b < 0: s2 = np.concatenate([np.repeat(sh[:, :1], -b, 1), sh[:, :b]], 1)
            else: s2 = sh
            for k in range(8): cnt[k] += (s2 == k)
    return cnt.argmax(0).astype(np.uint8)


def components(c):
    n, m = c.shape
    lab = np.full(c.shape, -1, np.int32)
    comps = []
    for i0 in range(n):
        for j0 in range(m):
            if lab[i0, j0] >= 0: continue
            k = c[i0, j0]; idx = len(comps); lab[i0, j0] = idx
            q = deque([(i0, j0)]); px = []
            while q:
                i, j = q.popleft(); px.append((i, j))
                for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    a, b = (i + di) % n, j + dj
                    if 0 <= b < m and lab[a, b] < 0 and c[a, b] == k: lab[a, b] = idx; q.append((a, b))
            comps.append((k, px))
    return lab, comps


def runmed(x, k):
    n = len(x); h = k // 2
    xp = np.concatenate([x[-h:], x, x[:h]])
    return np.median(np.lib.stride_tricks.sliding_window_view(xp, k), axis=1)


def bands(c, edges=None):
    """vie di fuga a fasce: per ogni lato, dal bordo pista verso l'esterno una fascia di larghezza che cambia
    piano lungo il giro, di un solo tipo per tratto (asfalto, ghiaia o vernice), poi prato fino al muro"""
    n, m = c.shape; c0 = m // 2
    out = np.full_like(c, GRASS)
    for sd in (1, -1):
        cols = np.arange(c0, m) if sd > 0 else np.arange(c0, -1, -1)
        # bordo pista: prima colonna non asfalto partendo dal centro (riga per riga), ammorbidito
        width = np.zeros(n); kind = np.zeros(n, int); edge = np.zeros(n)
        for i in range(n):
            row = c[i, cols]
            if edges:                                                      # bordo vero della carreggiata (dati)
                ep = edges[min(len(edges) - 1, i // 4)]; e = int(round((ep[0] if sd > 0 else ep[1]) / 0.5))
            else:
                e = 0
                while e < len(row) and row[e] == ASPH and e < 30: e += 1  # carreggiata (fino a 15 m)
            edge[i] = e
            # fascia: pezzi non prato contigui dal bordo (tollerati buchi d'erba fino a 2 m)
            k, gap, last = e, 0, e
            while k < len(row):
                if row[k] != GRASS: last = k; gap = 0
                else:
                    gap += 1
                    if gap > 4: break
                k += 1
            width[i] = last - e if last > e else 0
            seg = row[e:last + 1]; seg = seg[seg != GRASS]
            kind[i] = np.bincount(seg, minlength=8).argmax() if len(seg) else GRASS
        edge = runmed(edge, 9)
        width = runmed(width, 31); width = np.convolve(np.concatenate([width[-10:], width, width[:10]]), np.ones(21) / 21, 'valid')
        # tipo per tratto: maggioranza su 60 m
        kk = kind.copy()
        for i in range(n):
            w = kind[[(i + q) % n for q in range(-30, 31)]]; w = w[w != GRASS]
            kk[i] = np.bincount(w, minlength=8).argmax() if len(w) else GRASS
        for i in range(n):
            e = int(round(edge[i])); w = int(round(width[i]))
            row = cols
            out[i, row[:e]] = ASPH
            if w >= 2 and kk[i] != GRASS: out[i, row[e:e + w]] = kk[i]
    return out


def main():
    tid = sys.argv[1]
    fn = os.path.join(ROOT, 'src', 'tracks', f'{tid}Data.js')
    src = open(fn).read(); head, body = src.split('export default ', 1)
    D = json.loads(body.rstrip().rstrip(';'))
    c = (np.array(Image.open(io.BytesIO(base64.b64decode(D['surf']['png'])))) // 32).astype(np.uint8)
    before = np.bincount(c.ravel(), minlength=8)
    c[c == WHITE] = ASPH
    c[c == GREENP] = GRASS
    c = mode_filter(c, 5, 3)
    # ombre e chiazze piccole: prendono la superficie più comune lungo il loro contorno
    for _ in range(4):
        lab, comps = components(c)
        changed = 0
        for idx, (k, px) in enumerate(comps):
            if not (k == DARK or len(px) < MIN_AREA.get(k, 0)): continue
            cnt = np.zeros(8, int); n, m = c.shape
            for i, j in px:
                for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    a, b = (i + di) % n, j + dj
                    if 0 <= b < m and lab[a, b] != idx: cnt[c[a, b]] += 1
            cnt[DARK] = 0
            cnt[RED] = cnt[BLUE] = cnt[GREENP] = 0      # (la vernice non si allarga mai)
            new = int(cnt.argmax()) if cnt.sum() else ASPH
            for i, j in px: c[i, j] = new
            changed += 1
        if not changed: break
    # fasce continue lungo la pista (come le vie di fuga vere): maggioranza su finestre lunghe lungo il giro
    for _ in range(2): c = mode_filter(c, 31, 5)
    c = mode_filter(c, 9, 5)
    # vernice rossa: solo strisce (le macchie grandi sono tetti, terra rossa, riflessi): diventano asfalto
    lab, comps = components(c)
    c0 = c.shape[1] // 2
    for idx, (k, px) in enumerate(comps):
        if k not in (RED, BLUE): continue
        near = min(abs(j - c0) for _, j in px) * 0.5           # metri dal centro pista
        if k == RED and len(px) > 2500: new = ASPH
        elif near > 10:                                         # vernice staccata dal bordo pista: non è vernice
            cnt = np.zeros(8, int); n, m = c.shape
            for i, j in px:
                for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    a2, b2 = (i + di) % n, j + dj
                    if 0 <= b2 < m and lab[a2, b2] != idx: cnt[c[a2, b2]] += 1
            cnt[DARK] = cnt[RED] = cnt[BLUE] = cnt[GREENP] = 0
            new = int(cnt.argmax()) if cnt.sum() else GRASS
        else: continue
        for i, j in px: c[i, j] = new
    c[c == DARK] = ASPH
    c = bands(c, D.get('edges'))
    after = np.bincount(c.ravel(), minlength=8)
    buf = io.BytesIO(); Image.fromarray((c * 32).astype(np.uint8)).save(buf, 'PNG', optimize=True)
    D['surf']['png'] = base64.b64encode(buf.getvalue()).decode()
    if 'surf_clean' not in head: head = head.rstrip('\n') + '\n// Mappa delle superfici ripulita dalle macchie (tools/surf_clean.py).\n'
    open(fn, 'w').write(head + 'export default ' + json.dumps(D, separators=(',', ':')) + ';\n')
    names = ['prato', 'asfalto', 'ghiaia', 'rosso', 'bianco', 'blu', 'verde', 'ombra']
    print(tid, 'prima', dict(zip(names, before.tolist())), '\n   dopo', dict(zip(names, after.tolist())))
    if '--png' in sys.argv:
        PAL = np.array([[70, 120, 50], [95, 95, 98], [215, 190, 140], [210, 40, 40], [240, 240, 240], [40, 80, 200], [40, 160, 90], [20, 30, 20]], np.uint8)
        Image.fromarray(np.ascontiguousarray(PAL[c])).save(sys.argv[sys.argv.index('--png') + 1])


if __name__ == '__main__':
    main()
