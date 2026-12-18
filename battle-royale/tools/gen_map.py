#!/usr/bin/env python3
"""Genera la mappa grande dal disegno a mano.

Le forme (coste, isole, fiume) sono state ricalcate dal disegno: le coordinate
qui sotto sono in pixel dell'immagine del disegno ridotta a 870x800.
Uscita in assets/map/:
  height.bin  Uint16 (G+1)^2, altezza = HMIN + v/65535*(HMAX-HMIN)
  water.bin   Int16  (W+1)^2 livello acqua in cm (-32768 = niente acqua), Int8 x2 corrente
  splat_a.png RGB: roccia, sabbia, neve      (l'erba e' il resto)
  splat_b.png RGB: terra, strada, campi
  zones.png   RGB: bosco, erba alta, -
  minimap.jpg mappa dall'alto senza scritte (per l'HUD)
  map.json    luoghi, fiumi, strade, ponti, isole, metadati
  preview.png anteprima dall'alto con nomi
Uso: python3 tools/gen_map.py
"""
import json, math, os, heapq
import numpy as np
import cv2
from scipy import ndimage as ndi

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'map')
os.makedirs(OUT, exist_ok=True)

HALF = 1600.0          # mondo da -HALF a +HALF (3.2 km)
G = 800                # celle del terreno (4 m)
CS = 2 * HALF / G
WG = 400               # celle della griglia dell'acqua (8 m)
HMIN, HMAX = -40.0, 260.0
PX = 3.6               # metri per pixel del disegno
CX, CY = 425, 390      # centro del disegno


def w(p):
    return ((p[0] - CX) * PX, (p[1] - CY) * PX)


def W(pts):
    return [w(p) for p in pts]


# ---------------------------------------------------------------- forme
MAIN = [(265, 70), (300, 48), (350, 30), (420, 20), (480, 25), (520, 62), (600, 74), (660, 84), (720, 104),
        (770, 150), (795, 205), (812, 240), (816, 300), (812, 400), (816, 480), (802, 560), (790, 612),
        (776, 652), (700, 680), (620, 698), (575, 714), (530, 724), (470, 744), (400, 760), (300, 758),
        (220, 742), (166, 712), (160, 680), (198, 632), (238, 600), (262, 552), (300, 518), (345, 486),
        (400, 472), (450, 466), (520, 456), (542, 432), (500, 414), (440, 400), (380, 386), (355, 342),
        (320, 300), (276, 250), (250, 200), (240, 150), (236, 104)]
ISLANDS = {
    'Isola Croce': [(85, 190), (130, 160), (160, 166), (166, 210), (205, 204), (232, 240), (216, 276), (182, 272),
                    (180, 302), (160, 346), (110, 356), (94, 320), (120, 282), (80, 270), (70, 230)],
    'Isola Arco': [(200, 400), (238, 356), (270, 368), (302, 402), (302, 456), (272, 470), (240, 496), (206, 452)],
    'Isola Lunga': [(70, 400), (105, 398), (132, 412), (162, 490), (186, 526), (192, 580), (172, 626), (122, 640),
                    (100, 680), (62, 706), (36, 662), (54, 582), (98, 546), (72, 500), (64, 440)],
}
# fiumi: centro, larghezza (m) e livello dell'acqua (m) per punto
LAKE = {'name': 'Lago Sorgente', 'c': (585, 242), 'r': 30, 'level': 12.0}
RIVERS = [
    {'name': 'Fiume Nord', 'pts': [(585, 242), (545, 212), (500, 182), (450, 158), (400, 138), (350, 130), (305, 122), (272, 96), (250, 70)],
     'w0': 34, 'w1': 46},
    {'name': 'Fiume Est', 'pts': [(585, 242), (640, 258), (690, 248), (735, 222), (775, 200), (815, 188)],
     'w0': 30, 'w1': 40},
    {'name': 'Fiume Sud', 'pts': [(585, 242), (592, 320), (596, 392), (626, 438), (668, 458), (706, 482), (712, 540), (702, 598),
                                  (662, 618), (602, 604), (540, 622), (470, 632), (420, 610), (390, 572), (360, 530), (330, 498)],
     'w0': 32, 'w1': 52, 'fall': (3, 4, 12.0, 4.0)},   # cascata tra il punto 3 e 4: da 12 a 4 m
]
# torrente del delta: dal Fiume Sud verso la costa sud
CREEK = {'name': 'Rio Delta', 'pts': [(395, 585), (378, 618), (398, 652), (384, 692), (404, 728), (398, 764)], 'w0': 16, 'w1': 22}

POIS = [
    # nome, pixel, raggio (m), tipo, altezza (None = dal terreno)
    ('Nova City', (690, 335), 170, 'city', None),
    ('Borgo Sorgente', (548, 282), 80, 'village', 15),
    ('Aeroporto', (470, 82), 120, 'airport', 9),
    ('Monte Gelo', (690, 140), 45, 'summit', None),
    ('Base Radar', (772, 535), 70, 'military', 68),
    ('Rocca Antica', (300, 655), 55, 'castle', None),
    ('Porto Ruggine', (585, 690), 95, 'port', 4),
    ('Cava Grigia', (472, 690), 70, 'quarry', None),
    ('Campi Dorati', (520, 540), 120, 'farm', None),
    ('Bosco Nero', (440, 300), 35, 'cabins', None),
    ('Borgo Fiume', (380, 175), 70, 'town', None),
    ('Palude', (360, 560), 70, 'swamp', 1.3),
    ('Deposito 7', (720, 645), 70, 'industrial', 6),
    ('Faro Croce', (130, 205), 35, 'lighthouse', None),
    ('Baia Arco', (262, 420), 40, 'cabins', None),
    ('Spiaggia Lunga', (120, 590), 60, 'resort', 4),
]
FOREST = [(330, 190), (420, 200), (520, 230), (560, 300), (570, 380), (520, 420), (440, 395), (385, 380), (360, 330), (320, 280), (290, 230)]
PLATEAU = [(745, 440), (795, 430), (810, 500), (802, 580), (782, 632), (745, 632), (735, 560)]
MOUNTAIN = {'c': (690, 135), 'h': 195}


# ---------------------------------------------------------------- utilita
xs = np.linspace(-HALF, HALF, G + 1)
X, Z = np.meshgrid(xs, xs)                      # Z righe (nord->sud), X colonne


def grid_pts(pts, n=G):
    s = n / (2 * HALF)
    return np.array([[(x + HALF) * s, (z + HALF) * s] for x, z in pts])


def fill(pts, n=G):
    m = np.zeros((n + 1, n + 1), np.uint8)
    cv2.fillPoly(m, [np.round(grid_pts(pts, n) * 16).astype(np.int32)], 1, lineType=cv2.LINE_AA, shift=4)
    return m


def smooth_poly(pts, it=3, closed=True):
    p = np.array(pts, float)
    for _ in range(it):
        q = np.roll(p, -1, 0) if closed else p[1:]
        a = p if closed else p[:-1]
        new = np.empty((len(a) * 2, 2))
        new[0::2] = a * 0.75 + q * 0.25
        new[1::2] = a * 0.25 + q * 0.75
        p = new if closed else np.vstack([p[:1], new, p[-1:]])
    return p


rng = np.random.default_rng(7)
PERM = rng.permutation(256)
PERM = np.concatenate([PERM, PERM])
GRAD = np.array([[math.cos(a), math.sin(a)] for a in np.linspace(0, 2 * math.pi, 16, endpoint=False)])


def noise(x, y):
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int)
    xf, yf = x - xi, y - yi
    xi &= 255; yi &= 255
    u = xf * xf * xf * (xf * (xf * 6 - 15) + 10)
    v = yf * yf * yf * (yf * (yf * 6 - 15) + 10)

    def g(ix, iy, dx, dy):
        h = PERM[PERM[ix] + iy] & 15
        return GRAD[h, 0] * dx + GRAD[h, 1] * dy
    n00 = g(xi, yi, xf, yf); n10 = g(xi + 1, yi, xf - 1, yf)
    n01 = g(xi, yi + 1, xf, yf - 1); n11 = g(xi + 1, yi + 1, xf - 1, yf - 1)
    a = n00 + u * (n10 - n00); b = n01 + u * (n11 - n01)
    return (a + v * (b - a)) * 1.4          # circa -1..1


def fbm(x, y, oct=5, seed=0, ridged=False):
    s, a, t, norm = 1.0, 0.5, 0, 0
    for o in range(oct):
        n = noise(x * s + seed * 17.3 + o * 31.7, y * s - seed * 9.1 + o * 13.3)
        if ridged:
            n = 1 - abs(n); n = n * n
        t = t + n * a; norm += a; s *= 2.03; a *= 0.5
    return t / norm


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def sdist(mask):
    """distanza con segno in metri (positiva dentro)"""
    inside = ndi.distance_transform_edt(mask) * CS
    outside = ndi.distance_transform_edt(1 - mask) * CS
    return inside - outside


# ---------------------------------------------------------------- terra e mare
print('coste...')
land_polys = {'main': smooth_poly(W(MAIN))}
for k, v in ISLANDS.items():
    land_polys[k] = smooth_poly(W(v))
land = np.zeros((G + 1, G + 1), np.uint8)
for p in land_polys.values():
    land |= fill(p)
dcoast = sdist(land)
dcoast = dcoast + fbm(X / 180, Z / 180, 4, 3) * 28 + fbm(X / 40, Z / 40, 3, 4) * 6   # coste naturali

# ---------------------------------------------------------------- fiumi
print('fiumi...')


def resample(pts, step=6.0):
    p = smooth_poly(pts, 3, closed=False)
    seg = np.linalg.norm(np.diff(p, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(s[-1] / step))
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], 1), t, s[-1]


rivers = []
for R in RIVERS + [CREEK]:
    raw = W(R['pts'])
    pts, t, L = resample(raw)
    u = t / L
    width = R['w0'] + (R['w1'] - R['w0']) * u
    width = width * (1 + 0.18 * np.sin(t / 37.0) * np.sin(t / 91.0 + 1))
    if R is CREEK:
        level = 2.2 * (1 - u)
    elif 'fall' in R:
        i0, i1, la, lb = R['fall']
        # posizione della cascata: punto del disegno i0..i1 -> arco piu vicino
        fp = np.array(w(R['pts'][i0])) * 0.45 + np.array(w(R['pts'][i1])) * 0.55
        k = int(np.argmin(np.linalg.norm(pts - fp, axis=1)))
        sf = t[k]
        level = np.where(t < sf, la - 0.6 * (t / sf), lb * (1 - (t - sf) / (L - sf)) + 0.15)
        level = np.where((t >= sf) & (t < sf + 7), la - 0.6 - (la - 0.6 - lb) * (t - sf) / 7, level)
        R['fall_at'] = [float(pts[k][0]), float(pts[k][1])]
    else:
        level = LAKE['level'] * (1 - u) ** 1.15 + 0.15 * u
    level = np.maximum(level, 0.0)
    depth = 2.2 + width / 22
    rivers.append({'name': R['name'], 'pts': pts, 'w': width, 'level': level, 'depth': depth,
                   'fall': R.get('fall_at')})

lake_c = np.array(w(LAKE['c'])); lake_r = LAKE['r'] * PX
lake_shape = smooth_poly([(lake_c[0] + math.cos(a) * lake_r * (1 + 0.18 * math.sin(a * 3 + 1)),
                           lake_c[1] + math.sin(a) * lake_r * (0.85 + 0.12 * math.cos(a * 2)))
                          for a in np.linspace(0, 2 * math.pi, 18, endpoint=False)])

# rasterizza la distanza dal centro del fiume e i dati del punto piu vicino
rmask = np.ones((G + 1, G + 1), np.uint8)
ridx = np.full((G + 1, G + 1), -1, np.int32)
allpts = []
for ri, r in enumerate(rivers):
    for k in range(len(r['pts'])):
        allpts.append((ri, k))
gp_all = []
for ri, r in enumerate(rivers):
    gp = grid_pts(r['pts'])
    for k in range(len(gp) - 1):
        a, b = gp[k], gp[k + 1]
        n = int(max(abs(b - a)) * 2) + 1
        for s in np.linspace(0, 1, n, endpoint=False):
            q = a + (b - a) * s
            i, j = int(round(q[0])), int(round(q[1]))
            if 0 <= i <= G and 0 <= j <= G:
                rmask[j, i] = 0
                ridx[j, i] = len(gp_all) + (k if s < 0.5 else k + 1)
    gp_all.extend((ri, k) for k in range(len(gp)))
# indice globale -> dati
flat_w = np.concatenate([r['w'] for r in rivers])
flat_l = np.concatenate([r['level'] for r in rivers])
flat_d = np.concatenate([np.full(len(r['w']), 0.0) + r['depth'] for r in rivers])
dr, ind = ndi.distance_transform_edt(rmask, return_indices=True)
dr = dr * CS
near = ridx[ind[0], ind[1]]
rw = flat_w[near]; rl = flat_l[near]; rd = flat_d[near]

lakemask = fill(lake_shape)
dlake = sdist(lakemask)

# ---------------------------------------------------------------- altezze
print('altezze...')
P = {n: np.array(w(p)) for n, p, *_ in POIS}
fx, fz = X, Z
h = 4 + np.clip(dcoast, 0, 400) * 0.035
h += (fbm(fx / 520, fz / 520, 5, 1) * 0.5 + 0.5) ** 2 * 38
h += fbm(fx / 140, fz / 140, 4, 2) * 5
# bosco: colline ondulate
forest = fill(smooth_poly(W(FOREST)))
fdist = sdist(forest)
fw = sstep(-120, 60, fdist)
h += fw * (fbm(fx / 230, fz / 230, 4, 6) * 0.5 + 0.55) * 34
# montagna innevata (cresta)
mc = np.array(w(MOUNTAIN['c']))
md = np.hypot((fx - mc[0]) / 1.05, fz - mc[1])
ridge = fbm(fx / 260, fz / 260, 6, 8, ridged=True)
mount = MOUNTAIN['h'] * np.exp(-(md / 330) ** 2) * (0.55 + 0.6 * ridge)
mount += 70 * np.exp(-((fx - mc[0] - 200) ** 2 + (fz - mc[1] - 160) ** 2) / (2 * 170 ** 2)) * (0.6 + 0.5 * ridge)
h = np.maximum(h, h * 0.4 + mount)
# altopiano con scogliere
plat = fill(smooth_poly(W(PLATEAU)))
pd = sdist(plat) + fbm(fx / 60, fz / 60, 3, 9) * 14
h = np.where(pd > 0, np.maximum(h, 64 + fbm(fx / 90, fz / 90, 3, 10) * 3 + sstep(0, 25, pd) * 3), h)
cl = sstep(-55, 0, pd)
h = np.maximum(h, h * (1 - cl) + (64 * cl ** 1.6) * (pd <= 0))
# colle della rocca
cc = P['Rocca Antica']
h += 52 * np.exp(-(((fx - cc[0]) ** 2 + (fz - cc[1]) ** 2) / (2 * 120 ** 2)) ** 1.4)
# collina della cava (poi scavata a gradoni)
qc = P['Cava Grigia']
qd = np.hypot(fx - qc[0], fz - qc[1])
h += 34 * np.exp(-(qd / 170) ** 2)

# costa: spiagge e fondale
beach = sstep(0, 70, dcoast)
h_land = 1.0 + (h - 1.0) * beach ** 1.3
h_sea = -1.5 + dcoast * 0.07 - np.clip(-dcoast - 40, 0, 1e9) * 0.04
h_sea = np.maximum(h_sea, -38)
h = np.where(dcoast > 0, h_land, np.minimum(h_sea, 0.4) + 0.6 * sstep(-30, 0, dcoast))
h += fbm(fx / 22, fz / 22, 2, 11) * 0.6 * (dcoast > 0)

# luoghi piani
pois_out = []
for name, pp, rad, typ, ph in POIS:
    c = np.array(w(pp))
    d = np.hypot(fx - c[0], fz - c[1])
    gi, gj = int((c[0] + HALF) / CS), int((c[1] + HALF) / CS)
    if ph is None:
        rr = int(rad / CS)
        ph = float(np.median(h[max(0, gj - rr):gj + rr + 1, max(0, gi - rr):gi + rr + 1]))
        if typ == 'summit': ph = float(h[max(0, gj - 12):gj + 13, max(0, gi - 12):gi + 13].max()) - 4
    ph = float(ph)
    if typ == 'quarry':
        pit = sstep(rad + 50, rad - 10, d)
        terr = np.floor((h - 4) / 6) * 6 + 4
        h = np.where(d < rad + 60, h * (1 - pit) + np.minimum(terr, 8 + d * 0.32) * pit, h)
    elif typ == 'swamp':
        wgt = sstep(rad + 80, rad, d)
        h = h * (1 - wgt) + (ph + fbm(fx / 18, fz / 18, 3, 12) * 1.6) * wgt
    elif typ in ('summit', 'castle', 'lighthouse', 'cabins'):
        wgt = sstep(rad + 25, rad * 0.7, d)
        h = h * (1 - wgt) + ph * wgt
    else:
        wgt = sstep(rad + max(60, rad * 0.7), rad + 5, d)
        h = h * (1 - wgt) + ph * wgt
    pois_out.append({'name': name, 'x': round(c[0], 1), 'z': round(c[1], 1), 'r': rad, 'type': typ, 'h': round(ph, 2)})

# aeroporto: pista piana
ra, rb = np.array(w((330, 66))), np.array(w((545, 94)))
rdir = (rb - ra) / np.linalg.norm(rb - ra)
rel = np.stack([fx - ra[0], fz - ra[1]], -1)
along = rel @ rdir
side = rel @ np.array([-rdir[1], rdir[0]])
rwgt = sstep(150, 75, np.abs(side)) * sstep(-90, 0, along) * sstep(np.linalg.norm(rb - ra) + 90, np.linalg.norm(rb - ra), along)
h = h * (1 - rwgt) + 9 * rwgt

# lago e fiumi: valle, argini e letto
print('letti dei fiumi...')
valley = sstep(rw * 0.5 + 140, rw * 0.5 + 10, dr)
bank = rl + 1.6
h = np.where(h > bank, h * (1 - valley * 0.55) + (bank + (h - bank) * 0.25) * valley * 0.55, h)
inner = sstep(rw * 0.5 + 8, rw * 0.5 - 4, dr)
bed = rl - rd * (1 - np.clip(dr / (rw * 0.5 + 1e-3), 0, 1) ** 2) - 0.3
h = np.where(inner > 0, h * (1 - inner) + np.minimum(h, bed) * inner, h)
# gola: dove il terreno e' molto alto le sponde diventano pareti
lk = sstep(-45, 0, dlake)
h = h * (1 - lk) + np.minimum(h, LAKE['level'] + 1.2 - 7.5 * sstep(-4, 30, dlake)) * lk

# ---------------------------------------------------------------- strade (A*)
print('strade...')
RS = 4                          # griglia delle strade = 4 celle (16 m)
hs = h[::RS, ::RS]
n = hs.shape[0]
wet = (hs < 0.5) | (dr[::RS, ::RS] < rw[::RS, ::RS] * 0.5 + 4) | (dlake[::RS, ::RS] > -6)
sea = dcoast[::RS, ::RS] < 6
gy, gx = np.gradient(hs, CS * RS)
slope = np.hypot(gx, gy)
nearw = (dr[::RS, ::RS] < rw[::RS, ::RS] * 0.5 + 30) | (dlake[::RS, ::RS] > -30)
cost = 1 + slope * 25 + (slope > 0.22) * 40 + wet * 60 + nearw * 2
cost[sea] = 1e6
road_pois = ['Nova City', 'Borgo Sorgente', 'Aeroporto', 'Base Radar', 'Rocca Antica', 'Porto Ruggine', 'Cava Grigia',
             'Campi Dorati', 'Borgo Fiume', 'Palude', 'Deposito 7', 'Bosco Nero']
EDGES = [('Borgo Fiume', 'Aeroporto'), ('Borgo Fiume', 'Borgo Sorgente'), ('Borgo Sorgente', 'Nova City'),
         ('Borgo Sorgente', 'Bosco Nero'), ('Bosco Nero', 'Borgo Fiume'), ('Borgo Sorgente', 'Campi Dorati'),
         ('Campi Dorati', 'Palude'), ('Palude', 'Rocca Antica'), ('Campi Dorati', 'Porto Ruggine'),
         ('Porto Ruggine', 'Cava Grigia'), ('Porto Ruggine', 'Deposito 7'), ('Deposito 7', 'Base Radar'),
         ('Base Radar', 'Nova City'), ('Cava Grigia', 'Rocca Antica'), ('Aeroporto', 'Nova City')]


def astar(a, b):
    sx, sy = a; tx, ty = b
    dist = {a: 0.0}; prev = {}
    pq = [(0.0, a)]
    nb = [(1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414), (-1, -1, 1.414)]
    while pq:
        f, u = heapq.heappop(pq)
        if u == b: break
        du = dist[u]
        if f - math.hypot(u[0] - tx, u[1] - ty) > du + 1e-6: continue
        for dx, dy, l in nb:
            v = (u[0] + dx, u[1] + dy)
            if not (0 <= v[0] < n and 0 <= v[1] < n): continue
            c = (cost[v[1], v[0]] + cost[u[1], u[0]]) * 0.5 * l
            nd = du + c
            if nd < dist.get(v, 1e18):
                dist[v] = nd; prev[v] = u
                heapq.heappush(pq, (nd + math.hypot(v[0] - tx, v[1] - ty), v))
    path = [b]
    while path[-1] != a: path.append(prev[path[-1]])
    return path[::-1]


def to_cell(p):
    return (int(round((p[0] + HALF) / CS / RS)), int(round((p[1] + HALF) / CS / RS)))


roads = []
for A, B in EDGES:
    path = astar(to_cell(P[A]), to_cell(P[B]))
    pts = np.array([[c[0] * RS * CS - HALF, c[1] * RS * CS - HALF] for c in path])
    pts = smooth_poly(pts, 3, closed=False)
    seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    t = np.arange(0, s[-1], 4.0)
    pts = np.stack([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])], 1)
    roads.append({'a': A, 'b': B, 'pts': pts})


def sample(arr, x, z):
    fxx = np.clip((x + HALF) / CS, 0, G - 1e-3); fzz = np.clip((z + HALF) / CS, 0, G - 1e-3)
    i, j = fxx.astype(int), fzz.astype(int); u, v = fxx - i, fzz - j
    return (arr[j, i] * (1 - u) * (1 - v) + arr[j, i + 1] * u * (1 - v) + arr[j + 1, i] * (1 - u) * v + arr[j + 1, i + 1] * u * v)


# altezza lungo la strada: liscia, pendenza massima, ponti sull'acqua
bridges = []
road_h = np.full((G + 1, G + 1), np.nan); road_w = np.zeros((G + 1, G + 1))
roadmask = np.ones((G + 1, G + 1), np.uint8); road_id = np.full((G + 1, G + 1), -1, np.int32)
road_flat = []
for r in roads:
    p = r['pts']
    th = sample(h, p[:, 0], p[:, 1])
    water = (sample(dr, p[:, 0], p[:, 1]) < sample(rw, p[:, 0], p[:, 1]) * 0.5 + 3) | (sample(dlake, p[:, 0], p[:, 1]) > -3)
    # unisce i tratti vicini e toglie i tocchi isolati
    water = ndi.binary_closing(water, np.ones(9)) | water
    water = ndi.binary_opening(water, np.ones(3))
    lvl = sample(rl, p[:, 0], p[:, 1])
    # tratti d'acqua -> ponte
    lab, nseg = ndi.label(water)
    br = np.zeros(len(p), bool)
    for sl in ndi.find_objects(lab):
        i, j = sl[0].start, sl[0].stop
        a, b = max(0, i - 3), min(len(p) - 1, j + 2)
        deck = max(float(lvl[i:j].max()) + 3.2, float(th[a]), float(th[b]))
        th[a:b + 1] = deck
        br[a:b + 1] = True
        bridges.append({'a': [round(float(p[a][0]), 1), round(float(p[a][1]), 1)],
                        'b': [round(float(p[b][0]), 1), round(float(p[b][1]), 1)], 'y': round(deck, 2)})
    water = br
    k = np.ones(9) / 9
    for _ in range(3):
        sm = np.convolve(np.pad(th, 4, mode='edge'), k, mode='valid')
        th = np.where(water, th, sm)
    r['h'] = th; r['bridge'] = water
    gp = grid_pts(p)
    for q, y, wt in zip(gp, th, water):
        ii, jj = int(round(q[0])), int(round(q[1]))
        if 0 <= ii <= G and 0 <= jj <= G and not wt:
            roadmask[jj, ii] = 0; road_id[jj, ii] = len(road_flat)
        road_flat.append(y)
road_flat = np.array(road_flat)
drd, rind = ndi.distance_transform_edt(roadmask, return_indices=True)
drd *= CS
rh = road_flat[np.maximum(road_id[rind[0], rind[1]], 0)]
rwgt = sstep(14, 5, drd) * (dcoast > -5)
h = h * (1 - rwgt) + rh * rwgt
# niente strada sotto il livello del fiume vicino (rampe ai ponti)

# ---------------------------------------------------------------- acqua (livello e corrente)
print('acqua...')
ws = 2 * HALF / WG
wl = np.full((WG + 1, WG + 1), -32768, np.int16)
flow = np.zeros((WG + 1, WG + 1, 2), np.int8)
# direzione della corrente: tangente del fiume
tang = []
for r in rivers:
    d = np.gradient(r['pts'], axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
    sp = 1.2 + 1.6 * (r['w'].max() / r['w'])
    tang.append(d * sp[:, None])
tang = np.concatenate(tang)
ss = slice(None, None, 2)
drw, rww, rlw, nw = dr[ss, ss], rw[ss, ss], rl[ss, ss], near[ss, ss]
inr = drw < rww * 0.5 + 6
lvl = np.where(inr, rlw, -1000.0)
lk = dlake[ss, ss] > -10
lvl = np.where(lk, LAKE['level'], lvl)
wl[:] = np.where(lvl > -999, np.round(lvl * 100), -32768).astype(np.int16)
fv = tang[nw] * (inr & ~lk)[..., None] * sstep(rww * 0.5 + 6, rww * 0.2, drw)[..., None]
flow[:] = np.clip(np.round(fv * 30), -127, 127).astype(np.int8)

# ---------------------------------------------------------------- texture: splat e zone
print('texture...')
gz, gx = np.gradient(h, CS)
slp = np.hypot(gx, gz)
rock = sstep(0.55, 0.95, slp) + sstep(150, 175, h) * 0.3
snow = sstep(118, 140, h + fbm(fx / 60, fz / 60, 3, 13) * 14) * (1 - sstep(0.9, 1.3, slp))
sand = sstep(3.0, 1.4, h) * (dcoast > -40) + sstep(rw * 0.5 + 5, rw * 0.5 - 2, dr) * 0.8 + sstep(-10, -2, dlake) * 0.6
sand = np.clip(sand, 0, 1) * (1 - rock)
dirt = sstep(9, 4, drd) * 0.95
for po in pois_out:
    d = np.hypot(fx - po['x'], fz - po['z'])
    kk = {'quarry': 0, 'swamp': 0.0, 'farm': 0.0, 'summit': 0, 'castle': 0.45, 'city': 0.15, 'military': 0.5, 'industrial': 0.5, 'port': 0.45}.get(po['type'], 0.3)
    dirt = np.maximum(dirt, sstep(po['r'] * 0.8, po['r'] * 0.4, d) * kk)
    if po['type'] == 'quarry':
        rock = np.maximum(rock, sstep(po['r'] + 40, po['r'], d) * 0.9)
dirt = np.clip(dirt, 0, 1) * (1 - rock)
splat = np.stack([rock, sand, snow, dirt], -1)
splat = np.clip(splat, 0, 1)
fdens = sstep(-60, 40, fdist) * (fbm(fx / 70, fz / 70, 3, 14) * 0.25 + 0.85)
fdens *= (1 - sstep(16, 6, drd)) * (dr > rw * 0.5 + 6) * (dcoast > 20) * (dlake < -10)
for po in pois_out:
    if po['type'] == 'cabins': fdens *= sstep(po['r'] * 0.5, po['r'] + 12, np.hypot(fx - po['x'], fz - po['z']))
fdens = np.clip(fdens, 0, 1)
tall = np.clip(sstep(0.25, 0.75, fbm(fx / 90, fz / 90, 3, 15) * 0.5 + 0.5) * (1 - rock) * (1 - sand) * (1 - snow) * (1 - dirt), 0, 1)
fields = np.zeros_like(h)
fc = P['Campi Dorati']
fd = np.hypot(fx - fc[0], fz - fc[1])
stripes = (np.floor((fx * 0.8 + fz * 0.6) / 36) % 3)
fields = sstep(130, 100, fd) * (1 - sstep(10, 4, drd)) * (0.35 + stripes * 0.3)
roadv = sstep(7, 3.5, drd)
zones = np.clip(np.stack([fdens, tall, roadv, fields], -1), 0, 1)


def save_png(path, arr):
    a = (np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)
    cv2.imwrite(path, cv2.cvtColor(a, cv2.COLOR_RGBA2BGRA))


def save_rgb(path, arr):
    a = (np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)
    cv2.imwrite(path, cv2.cvtColor(a, cv2.COLOR_RGB2BGR))


save_rgb(os.path.join(OUT, 'splat_a.png'), splat[..., :3])
save_rgb(os.path.join(OUT, 'splat_b.png'), np.stack([splat[..., 3], zones[..., 2], zones[..., 3]], -1))
save_rgb(os.path.join(OUT, 'zones.png'), np.stack([zones[..., 0], zones[..., 1], np.zeros_like(h)], -1))
for old in ('splat.png',):
    if os.path.exists(os.path.join(OUT, old)): os.remove(os.path.join(OUT, old))
hq = np.round((np.clip(h, HMIN, HMAX) - HMIN) / (HMAX - HMIN) * 65535).astype('<u2')
hq.tofile(os.path.join(OUT, 'height.bin'))
with open(os.path.join(OUT, 'water.bin'), 'wb') as f:
    f.write(wl.astype('<i2').tobytes()); f.write(flow.tobytes())

meta = {
    'half': HALF, 'grid': G, 'hmin': HMIN, 'hmax': HMAX, 'wgrid': WG,
    'pois': pois_out,
    'lake': {'name': LAKE['name'], 'level': LAKE['level'], 'shape': [[round(a, 1), round(b, 1)] for a, b in lake_shape]},
    'rivers': [{'name': r['name'], 'pts': [[round(a, 1), round(b, 1)] for a, b in r['pts']],
                'w': [round(float(v), 1) for v in r['w']], 'level': [round(float(v), 2) for v in r['level']],
                'fall': r['fall']} for r in rivers],
    'roads': [{'a': r['a'], 'b': r['b'], 'pts': [[round(a, 1), round(b, 1), round(float(y), 2)] for (a, b), y in zip(r['pts'], r['h'])]} for r in roads],
    'bridges': bridges,
    'islands': {k: [[round(a, 1), round(b, 1)] for a, b in v[::2]] for k, v in land_polys.items()},
    'runway': {'a': [round(ra[0], 1), round(ra[1], 1)], 'b': [round(rb[0], 1), round(rb[1], 1)], 'y': 9},
    'forest': [[round(a, 1), round(b, 1)] for a, b in W(FOREST)],
    'plateau': [[round(a, 1), round(b, 1)] for a, b in W(PLATEAU)],
}
with open(os.path.join(OUT, 'map.json'), 'w') as f:
    json.dump(meta, f, separators=(',', ':'))

# ---------------------------------------------------------------- anteprima
print('anteprima...')
S = 1600
hh = cv2.resize(h.astype(np.float32), (S, S), interpolation=cv2.INTER_LINEAR)
sp = cv2.resize(splat.astype(np.float32), (S, S))
zn = cv2.resize(zones.astype(np.float32), (S, S))
nx = np.gradient(hh, axis=1); nz = np.gradient(hh, axis=0)
shade = np.clip(0.75 + (-nx * 0.7 - nz * 0.7) * 0.35, 0.35, 1.25)[..., None]
grass = np.array([0.36, 0.55, 0.22]); grass2 = np.array([0.45, 0.6, 0.27])
img = grass + (grass2 - grass) * (cv2.resize(fbm(X / 300, Z / 300, 3, 16).astype(np.float32), (S, S))[..., None] * 0.5 + 0.5)
img = img * (1 - zn[..., 1:2] * 0.15)
img = img * (1 - zn[..., 3:4]) + np.array([0.78, 0.68, 0.32]) * zn[..., 3:4]
img = img * (1 - zn[..., 0:1] * 0.6) + np.array([0.12, 0.28, 0.1]) * zn[..., 0:1] * 0.6
for k, col in enumerate([[0.5, 0.48, 0.45], [0.86, 0.78, 0.55], [0.95, 0.96, 0.98], [0.55, 0.45, 0.32]]):
    a = sp[..., k:k + 1]
    img = img * (1 - a) + np.array(col) * a
img = img * (1 - zn[..., 2:3]) + np.array([0.42, 0.38, 0.33]) * zn[..., 2:3]
img = img * shade
# acqua
wlv = cv2.resize(np.where(wl > -32768, wl / 100.0, -1e3).astype(np.float32), (S, S), interpolation=cv2.INTER_NEAREST)
water = np.maximum(wlv, 0.0)
dep = water - hh
wc = np.array([0.1, 0.38, 0.55]); shallow = np.array([0.25, 0.62, 0.7])
m = dep > 0
t = np.clip(dep / 12, 0, 1)[..., None]
img = np.where(m[..., None], shallow * (1 - t) + wc * t, img)
img = np.clip(img, 0, 1)
out = (img[..., ::-1] * 255).astype(np.uint8)
out = np.ascontiguousarray(out)


def w2p(x, z):
    return int((x + HALF) / (2 * HALF) * S), int((z + HALF) / (2 * HALF) * S)


for b in bridges:
    cv2.line(out, w2p(*b['a']), w2p(*b['b']), (60, 70, 90), 5)
cv2.imwrite(os.path.join(OUT, 'minimap.jpg'), cv2.resize(out, (1024, 1024), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 85])
icons = {'city': (40, 40, 200), 'village': (40, 140, 220), 'town': (40, 140, 220), 'airport': (180, 80, 40), 'summit': (255, 255, 255),
         'military': (40, 90, 60), 'castle': (90, 90, 140), 'port': (160, 110, 30), 'quarry': (110, 110, 110), 'farm': (40, 190, 230),
         'cabins': (30, 80, 50), 'swamp': (80, 120, 70), 'industrial': (70, 70, 90), 'lighthouse': (30, 30, 230), 'resort': (180, 160, 40)}
for po in pois_out:
    c = w2p(po['x'], po['z'])
    cv2.circle(out, c, 7, (255, 255, 255), -1); cv2.circle(out, c, 5, icons.get(po['type'], (0, 0, 0)), -1)
    label = po['name']
    (tw, th_), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_DUPLEX, 0.62, 1)
    o = (c[0] - tw // 2, c[1] - 14)
    cv2.putText(out, label, o, cv2.FONT_HERSHEY_DUPLEX, 0.62, (0, 0, 0), 4, cv2.LINE_AA)
    cv2.putText(out, label, o, cv2.FONT_HERSHEY_DUPLEX, 0.62, (255, 255, 255), 1, cv2.LINE_AA)
for r in rivers[:3]:
    k = len(r['pts']) // 3
    c = w2p(*r['pts'][k])
    cv2.putText(out, r['name'], (c[0] + 10, c[1] + 26), cv2.FONT_HERSHEY_DUPLEX | cv2.FONT_ITALIC, 0.55, (120, 60, 10), 1, cv2.LINE_AA)
if rivers[2]['fall']:
    c = w2p(*rivers[2]['fall'])
    cv2.putText(out, 'cascata', (c[0] + 12, c[1]), cv2.FONT_HERSHEY_DUPLEX | cv2.FONT_ITALIC, 0.5, (255, 255, 255), 1, cv2.LINE_AA)
# scala
cv2.line(out, (60, S - 50), (60 + int(500 / (2 * HALF) * S), S - 50), (255, 255, 255), 4)
cv2.putText(out, '500 m', (60, S - 62), cv2.FONT_HERSHEY_DUPLEX, 0.6, (255, 255, 255), 1, cv2.LINE_AA)
cv2.imwrite(os.path.join(OUT, 'preview.png'), out)
print('fatto: altezza min %.1f max %.1f, strade %d, ponti %d' % (h.min(), h.max(), len(roads), len(bridges)))
