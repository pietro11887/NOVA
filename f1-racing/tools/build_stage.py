#!/usr/bin/env python3
"""Fabbrica di prove speciali di rally (da A a B su strade vere): costruisce src/tracks/<id>Data.js.

Dati: OpenStreetMap (API 0.6, © OpenStreetMap contributors, ODbL), quote IGN RGE ALTI (Francia, Licence Ouverte)
lungo la strada e Terrarium (SRTM/GMTED) per il terreno attorno.

Uso:  python3 tools/build_stage.py <id> [--png anteprima.png]
La configurazione è in tools/stages.json: punti di passaggio (paese di partenza, colli, paese d'arrivo), punto
di partenza e d'arrivo della prova, larghezza della strada, fondo per quota ed esposizione.

Il gioco lavora su anelli chiusi: dopo l'arrivo la prova continua con un "ritorno" nascosto (sottoterra, largo zero,
chiuso da transenne) fino a prima della partenza. I campioni del ritorno sono segnati con larghezza 0.
"""
import json, math, os, sys, heapq
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_track import fetch_osm, DEM, ElevAPI, resample, simplify, runs, draw_png, R_EARTH  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
STEP = 4.0


def main():
    tid = sys.argv[1]
    cfg = json.load(open(os.path.join(HERE, 'stages.json')))[tid]
    cache = os.path.join(os.environ.get('TRACK_CACHE', '/tmp/trackcache'), tid)
    lat0, lon0, half = cfg['lat'], cfg['lon'], cfg['half']
    print(f'{tid}: scarico OpenStreetMap ({half} m attorno a {lat0},{lon0})…')
    nodes, ways, rels = fetch_osm(lat0, lon0, half, cache)
    print(f'  nodi {len(nodes)}, vie {len(ways)}')
    kx = math.radians(1) * R_EARTH * math.cos(math.radians(lat0)); kz = math.radians(1) * R_EARTH
    xy = {i: ((lo - lon0) * kx, -(la - lat0) * kz) for i, (la, lo, t) in nodes.items()}
    to_ll = lambda x, z: (lat0 - z / kz, lon0 + x / kx)
    ll_xy = lambda la, lo: ((lo - lon0) * kx, -(la - lat0) * kz)

    # ---- grafo stradale e percorso più breve tra i punti di passaggio (le strade principali pesano meno)
    PEN = {'primary': 1, 'secondary': 1, 'tertiary': 1, 'unclassified': 1.7, 'residential': 3, 'living_street': 4}
    G = {}; way_of = {}
    for wid, (nds, t) in ways.items():
        k = PEN.get(t.get('highway'))
        if not k: continue
        nds = [n for n in nds if n in xy]
        for a, b in zip(nds, nds[1:]):
            l = math.dist(xy[a], xy[b]) * k
            G.setdefault(a, []).append((b, l)); G.setdefault(b, []).append((a, l))
            way_of[(a, b)] = way_of[(b, a)] = wid
    def near(la, lo):
        p = ll_xy(la, lo); return min(G, key=lambda n: math.dist(xy[n], p))
    def path(a, b):
        D = {a: 0}; prev = {}; h = [(0, a)]
        while h:
            c, n = heapq.heappop(h)
            if n == b: break
            if c > D[n]: continue
            for m, l in G[n]:
                if c + l < D.get(m, 1e18): D[m] = c + l; prev[m] = n; heapq.heappush(h, (c + l, m))
        out = [b]
        while out[-1] != a: out.append(prev[out[-1]])
        return out[::-1]
    wps = [near(*w) for w in cfg['waypoints']]
    seq = [wps[0]]
    for a, b in zip(wps, wps[1:]): seq += path(a, b)[1:]
    P = [xy[n] for n in seq]
    cov = {}
    for wid, (nds, t) in ways.items():
        tun = t.get('tunnel') in ('yes', 'building_passage', 'covered')
        if tun or t.get('bridge') not in (None, 'no'):
            for a, b in zip(nds, nds[1:]): cov[(a, b)] = cov[(b, a)] = 'T' if tun else 'B'
    cov_seg = [(xy[a], xy[b], cov[(a, b)]) for a, b in zip(seq, seq[1:]) if (a, b) in cov]

    # ---- ricampionamento ogni 4 m; partenza e arrivo dove dice la configurazione
    R, L = resample(P, STEP, closed=False)
    def nearest_i(x, z):
        return min(range(len(R)), key=lambda i: (R[i][0] - x) ** 2 + (R[i][1] - z) ** 2)
    i_start = nearest_i(*ll_xy(*cfg['start_ll'])); i_fin = nearest_i(*ll_xy(*cfg['finish_ll']))
    pre = int(cfg.get('pre', 160) / STEP); post = int(cfg.get('post', 220) / STEP)
    a0 = max(0, i_start - pre); a1 = min(len(R) - 1, i_fin + post)
    R = R[a0:a1 + 1]; i_start -= a0; i_fin -= a0
    nS = len(R)
    print(f'  prova {(i_fin - i_start) * STEP / 1000:.2f} km (strada usata {nS * STEP / 1000:.2f} km)')

    # ---- quote lungo la strada: rilievo IGN ad alta risoluzione, gallerie e ponti raccordati, lisciatura leggera
    dem = DEM(os.path.join(cache, 'dem'))
    hires = ElevAPI(cfg.get('dem', 'ign'), cache, dem)
    raw = hires.many([to_ll(x, z) for x, z in R])
    def seg_d(p, a, b):
        dx, dz = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dz * dz or 1
        t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2))
        return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)
    covered = [any(seg_d(p, a, b) < 3 for a, b, k in cov_seg) for p in R]
    tunnel_mask = [any(seg_d(p, a, b) < 3 for a, b, k in cov_seg if k == 'T') for p in R]
    i = 1
    while i < nS - 1:
        if covered[i] and not covered[i - 1]:
            j = i
            while j < nS - 1 and covered[j]: j += 1
            a, b = max(0, i - 3), min(nS - 1, j + 2)
            for k in range(a + 1, b): t = (k - a) / (b - a); t = t * t * (3 - 2 * t); raw[k] = raw[a] + (raw[b] - raw[a]) * t
            i = j
        else: i += 1
    W = int(cfg.get('smooth', 24) / STEP)
    sm = []
    for i in range(nS):
        acc = ws = 0
        for k in range(-W, W + 1):
            j = min(nS - 1, max(0, i + k)); w = math.exp(-(k / (W * 0.5 + 1e-9)) ** 2); acc += raw[j] * w; ws += w
        sm.append(acc / ws)
    mg = cfg.get('max_grade', 0.16)
    for it in range(300):
        ch = False
        for i in range(nS - 1):
            d = sm[i + 1] - sm[i]
            if abs(d) > mg * STEP: ex = (abs(d) - mg * STEP) / 2 * (1 if d > 0 else -1); sm[i] += ex; sm[i + 1] -= ex; ch = True
        if not ch: break

    # ---- ritorno nascosto: dall'ultima curva dopo l'arrivo a prima della partenza, 60 m sotto il terreno
    A, B = R[-1], R[0]
    dAB = math.dist(A, B); nH = max(20, int(dAB / STEP))
    ta = ((R[-1][0] - R[-2][0]) / STEP, (R[-1][1] - R[-2][1]) / STEP); tb = ((R[1][0] - R[0][0]) / STEP, (R[1][1] - R[0][1]) / STEP)
    H = []; Hy = []
    for k in range(1, nH):
        t = k / nH
        # curva di Hermite (esce dritta dall'arrivo, rientra dritta prima della partenza)
        h00, h10, h01, h11 = 2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2
        s = dAB * 0.6
        x = h00 * A[0] + h10 * ta[0] * s + h01 * B[0] + h11 * tb[0] * s
        z = h00 * A[1] + h10 * ta[1] * s + h01 * B[1] + h11 * tb[1] * s
        H.append((x, z))
        dip = min(1, k / 12, (nH - k) / 12); dip = dip * dip * (3 - 2 * dip)
        Hy.append(sm[-1] + (sm[0] - sm[-1]) * t - 120 * dip)
    Hr, _ = resample([A] + H + [B], STEP, closed=False)
    Hy_r = []
    for (x, z) in Hr[1:-1]:
        k = min(range(len(H)), key=lambda q: (H[q][0] - x) ** 2 + (H[q][1] - z) ** 2); Hy_r.append(Hy[k])
    hidden = Hr[1:-1]

    base = round(min(sm + Hy_r), 1)
    hw = cfg.get('hw', 3.0)
    points = [[round(x, 2), round(h - base, 2), round(z, 2), hw] for (x, z), h in zip(R, sm)]
    points += [[round(x, 2), round(h - base, 2), round(z, 2), 0] for (x, z), h in zip(hidden, Hy_r)]
    Ltot = sum(math.dist((points[i][0], points[i][2]), (points[(i + 1) % len(points)][0], points[(i + 1) % len(points)][2])) for i in range(len(points)))

    # ---- fondo (codici: 0 asciutto, 1 umido, 2 bagnato, 3 ghiaccio, 4 neve battuta) per quota e lato all'ombra
    # Monte Carlo: in basso asciutto; più su umido; poi ghiaccio a chiazze (nelle curve all'ombra, tra tratti umidi);
    # in cima neve battuta. Il versante di Moulinet (a nord-est, all'ombra) gela più in basso di quello di La Bollène.
    # codici: 0 asciutto, 1 umido, 2 bagnato, 3 ghiaccio, 4 neve battuta; 13 = chiazze di ghiaccio sull'umido
    import random
    rr = random.Random(7)
    S = cfg['surface']; i_col = max(range(nS), key=lambda i: sm[i])
    surf = []
    for i in range(nS):
        zs_ = S['climb'] if i <= i_col else S['descent']
        code = 0
        for y_, c_ in zs_:
            if sm[i] >= y_: code = c_
        surf.append(code)
    i = 0
    while i < nS:
        if surf[i] == 13:
            run_ice = rr.random() < 0.42
            n = int((rr.uniform(12, 70) if run_ice else rr.uniform(30, 160)) / STEP)
            for k in range(i, min(nS, i + n)):
                if surf[k] == 13: surf[k] = 3 if run_ice else 1
            i += max(1, n)
        else: i += 1
    srun = []
    i = 0
    while i < nS:
        j = i
        while j + 1 < nS and surf[j + 1] == surf[i]: j += 1
        srun.append([round(i * STEP, 1), round((j + 1) * STEP, 1), surf[i]]); i = j + 1

    # ---- guard-rail e muri veri ai lati (barrier=guard_rail / wall / retaining_wall) e paesi
    side_obj = []
    for wid, (nds, t) in ways.items():
        b = t.get('barrier')
        if b not in ('guard_rail', 'wall', 'retaining_wall', 'jersey_barrier'): continue
        Q = [xy[n] for n in nds if n in xy]
        if len(Q) < 2: continue
        Qr, Lq = resample(Q, 3.0, closed=False)
        hits = []
        for q in Qr:
            k = min(range(0, nS, 2), key=lambda i: (R[i][0] - q[0]) ** 2 + (R[i][1] - q[1]) ** 2)
            d = math.dist(R[k], q)
            if d < hw + 6:
                tx, tz = (R[min(nS - 1, k + 1)][0] - R[max(0, k - 1)][0]), (R[min(nS - 1, k + 1)][1] - R[max(0, k - 1)][1])
                side = 1 if tx * (q[1] - R[k][1]) - tz * (q[0] - R[k][0]) < 0 else -1
                hits.append((k, side, d))
        if len(hits) < 3: continue
        ks = sorted(h[0] for h in hits); sd = round(sum(h[1] for h in hits) / len(hits))
        side_obj.append([round(ks[0] * STEP, 1), round(ks[-1] * STEP, 1), sd or 1, 'rail' if b in ('guard_rail', 'jersey_barrier') else 'wall'])
    side_obj.sort()
    print(f'  guard-rail {sum(1 for s in side_obj if s[3] == "rail")} · muri {sum(1 for s in side_obj if s[3] == "wall")} (dai dati)')

    # ---- terreno attorno (griglia), edifici, boschi, prati, strade, acqua
    xs = [p[0] for p in points[:nS]]; zs = [p[2] for p in points[:nS]]
    pad = cfg.get('pad', 900); step = cfg.get('grid_step', 30)
    x0 = math.floor((min(xs) - pad) / step) * step; z0 = math.floor((min(zs) - pad) / step) * step
    nx = int((max(xs) + pad - x0) / step) + 1; nz = int((max(zs) + pad - z0) / step) + 1
    print(f'  terreno {nx}×{nz}…')
    grid_h = [round(dem.at(*to_ll(x0 + i * step, z0 + j * step)) - base, 1) for j in range(nz) for i in range(nx)]
    X0, X1, Z0, Z1 = x0 + 60, x0 + (nx - 1) * step - 60, z0 + 60, z0 + (nz - 1) * step - 60
    inside = lambda p: X0 < p[0] < X1 and Z0 < p[1] < Z1
    def dtrack(p):
        return min((p[0] - q[0]) ** 2 + (p[1] - q[2]) ** 2 for q in points[:nS:6]) ** 0.5
    def poly(ids):
        P2 = [xy[n] for n in ids if n in xy]
        if len(P2) > 3 and ids[0] == ids[-1]: P2 = P2[:-1]
        P2 = simplify(P2, 1.0)
        return [[round(x, 1), round(z, 1)] for x, z in P2]
    buildings, forest, meadow, water, roads, trees, rock = [], [], [], [], [], [], []
    def bh(t):
        try:
            if 'height' in t: return round(float(t['height'].replace('m', '').strip()), 1)
            if 'building:levels' in t: return round(float(t['building:levels']) * 3 + 1, 1)
        except ValueError: pass
        return {'church': 14, 'chapel': 8, 'garage': 3.2, 'shed': 3, 'hut': 3, 'hotel': 13, 'apartments': 12}.get(t.get('building'), 8)
    RW = {'primary': 9, 'secondary': 8, 'tertiary': 6, 'residential': 5, 'unclassified': 5, 'service': 3.5, 'living_street': 4, 'track': 3}
    for wid, (nds, t) in ways.items():
        nds2 = [n for n in nds if n in xy]
        if len(nds2) < 2: continue
        closed = nds[0] == nds[-1]
        if closed and len(nds2) >= 4:
            P2 = poly(nds)
            if len(P2) < 3 or not any(inside(p) for p in P2): continue
            if 'building' in t:
                if dtrack(P2[0]) < 1500: buildings.append({'p': P2, 'h': bh(t), 'k': t.get('building', 'yes'), 'n': t.get('name', '')})
            elif t.get('landuse') == 'forest' or t.get('natural') in ('wood', 'scrub'): forest.append(P2)
            elif t.get('natural') in ('bare_rock', 'scree', 'cliff'): rock.append(P2)
            elif t.get('landuse') in ('grass', 'meadow', 'farmland') or t.get('natural') in ('grassland', 'heath'): meadow.append(P2)
            elif t.get('natural') == 'water': water.append(P2)
        elif t.get('highway') in RW and t.get('area') != 'yes':
            P2 = poly(nds2)
            if any(inside(p) for p in P2): roads.append({'w': RW[t['highway']], 'p': P2})
    for rid, (mem, t) in rels.items():
        if t.get('type') != 'multipolygon': continue
        from build_track import rings_from_ways
        for ring in rings_from_ways([ref for typ, ref, role in mem if typ == 'way' and role in ('outer', '')], ways):
            P2 = poly(ring)
            if len(P2) < 3 or not any(inside(p) for p in P2): continue
            if t.get('landuse') == 'forest' or t.get('natural') in ('wood', 'scrub'): forest.append(P2)
            elif t.get('landuse') in ('grass', 'meadow') or t.get('natural') in ('grassland', 'heath'): meadow.append(P2)
            elif t.get('natural') in ('bare_rock', 'scree'): rock.append(P2)
    buildings.sort(key=lambda b: dtrack(b['p'][0])); buildings = buildings[:cfg.get('bmax', 1800)]
    # nomi lungo la prova: paesi, colli, tornanti con un nome
    names = []
    for nid, (la, lo, t) in nodes.items():
        nm = t.get('name')
        if not nm or not (t.get('place') in ('village', 'hamlet') or t.get('mountain_pass') == 'yes'): continue
        x, z = xy[nid]
        k = min(range(nS), key=lambda i: (R[i][0] - x) ** 2 + (R[i][1] - z) ** 2)
        if math.dist(R[k], (x, z)) < 400: names.append([round((k - i_start) * STEP), nm])
    names.sort()
    out = {
        'source': 'OpenStreetMap contributors (ODbL); IGN RGE ALTI (Licence Ouverte); Terrarium terrain tiles (SRTM, GMTED – Mapzen/AWS)',
        'lat0': lat0, 'lon0': lon0, 'length': round(Ltot, 1), 'base': base, 'points': points, 'pit': None, 'pitSide': 1,
        'grid': {'x0': x0, 'z0': z0, 'step': step, 'nx': nx, 'nz': nz, 'h': grid_h},
        'buildings': buildings, 'forest': forest, 'meadow': meadow, 'water': water, 'roads': roads, 'trees': trees, 'rock': rock, 'corners': {},
        'tunnels': [[a * STEP, b * STEP] for a, b in runs(tunnel_mask)],
        'names': names, 'banks': [],
        'stage': {'start': round(i_start * STEP, 1), 'finish': round(i_fin * STEP, 1), 'road': round(nS * STEP, 1), 'col': cfg.get('col_name', ''),
                  'surf': srun, 'side': side_obj},
    }
    fn = os.path.join(ROOT, 'src', 'tracks', f'{tid}Data.js')
    with open(fn, 'w') as f:
        f.write(f'// {cfg["name"]} — prova speciale su strade vere: OpenStreetMap (© OpenStreetMap contributors, ODbL), quote IGN RGE ALTI (Licence Ouverte).\n')
        f.write('// Generato da tools/build_stage.py: coordinate in metri, x verso est, z verso sud; dopo l\'arrivo un ritorno nascosto (larghezza 0) chiude l\'anello.\n')
        f.write('export default ' + json.dumps(out, separators=(',', ':')) + ';\n')
    ys = sm
    print(f'  scritto {fn}: {os.path.getsize(fn) // 1024} KB · quota {min(ys):.0f}–{max(ys):.0f} m · edifici {len(buildings)} · boschi {len(forest)} · rocce {len(rock)} · gallerie {len(out["tunnels"])} · nomi {names}')
    if '--png' in sys.argv:
        draw_png(points[:nS], None, buildings, water, forest, sys.argv[sys.argv.index('--png') + 1])


if __name__ == '__main__':
    main()
