#!/usr/bin/env python3
"""Allinea un circuito intero (modello 3D, vertici in JSON) alla pista del gioco: scala, rotazione, spostamento
(e se serve specchiatura). Si cerca la trasformazione che mette più vertici "a terra" del modello sulla pista del gioco
(una fascia di 16 m attorno alla linea centrale), prima a griglia larga poi rifinendo.

Uso: python3 tools/fit_circuit.py <vertici.json> <pit.json> <fit.json> [--png controllo.png] [--scale 1.9] [--mirror] [--all]
  (--all: tutti i vertici, per le piste in collina dove il filtro "vicino al suolo" non funziona)
  vertici.json: [[x, y, z], ...] del modello (es. node verts.mjs circuito.glb)
  pit.json: con "track": [[x, y, z], ...] (la pista del gioco)
Scrive fit.json: { s, th, mir, tx, tz, mcx, mcz, score }
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw


def main():
    a = sys.argv
    V = np.array(json.load(open(a[1])))
    T = np.array([[p[0], p[2]] for p in json.load(open(a[2]))['track']])
    s_hint = float(a[a.index('--scale') + 1]) if '--scale' in a else None
    mirrors = (0, 1) if '--mirror' in a else (0,)
    if '--all' not in a: V = V[(V[:, 1] > np.percentile(V[:, 1], 2) - 1) & (V[:, 1] < np.percentile(V[:, 1], 2) + 3)]   # vicino al suolo (piste piatte)
    M = V[:, [0, 2]]
    R = 2.0
    X0, Z0 = T[:, 0].min() - 600, T[:, 1].min() - 600
    NX, NZ = int((T[:, 0].max() + 600 - X0) / R), int((T[:, 1].max() + 600 - Z0) / R)
    im = Image.new('L', (NX, NZ), 0)
    ImageDraw.Draw(im).line([((x - X0) / R, (z - Z0) / R) for x, z in np.vstack([T, T[:1]])], fill=255, width=int(16 / R))
    mask = np.array(im) > 0
    mc, tc = M.mean(0), T.mean(0)
    rs = np.random.RandomState(1)
    Ms = M[rs.choice(len(M), min(len(M), 20000), replace=False)]

    def tf(p, P):
        s, th, mir, tx, tz = p
        x = (P[:, 0] - mc[0]) * (-1 if mir else 1); z = P[:, 1] - mc[1]; c, sn = np.cos(th), np.sin(th)
        return (c * x - sn * z) * s + tx, (sn * x + c * z) * s + tz

    def score(p):
        X, Z = tf(p, Ms); i = ((Z - Z0) / R).astype(int); j = ((X - X0) / R).astype(int)
        ok = (i >= 0) & (i < NZ) & (j >= 0) & (j < NX); r = np.zeros(len(X), bool); r[ok] = mask[i[ok], j[ok]]
        return r.mean()

    # scala: dalle dimensioni (se non data)
    ext_m = np.percentile(M, 99, 0) - np.percentile(M, 1, 0); ext_t = np.ptp(T, 0)   # (percentili: niente cupola del cielo)
    s0 = s_hint or float(np.sqrt((ext_t ** 2).sum() / (ext_m ** 2).sum()))
    best = (0, None)
    span = max(ext_t) * 0.25
    for mir in mirrors:
        for th in np.radians(np.arange(0, 360, 2)):
            for s in (s0 * 0.95, s0, s0 * 1.05):
                for dx in np.linspace(-span, span, 13):
                    for dz in np.linspace(-span, span, 13):
                        sc = score((s, th, mir, tc[0] + dx, tc[1] + dz))
                        if sc > best[0]: best = (sc, (s, th, mir, tc[0] + dx, tc[1] + dz))
    sc, (s, th, mir, tx, tz) = best
    print('grossolano', round(sc, 3), round(s, 4), round(np.degrees(th), 1), mir)
    for step in (16, 6, 2, 0.7, 0.25):
        imp = True
        while imp:
            imp = False
            for ds in (-0.004 * step * s, 0, 0.004 * step * s):
                for dth in np.radians((-step / 8, 0, step / 8)):
                    for dx in (-step, 0, step):
                        for dz in (-step, 0, step):
                            p = (s + ds, th + dth, mir, tx + dx, tz + dz); v = score(p)
                            if v > sc + 1e-6: sc, (s, th, mir, tx, tz) = v, p; imp = True
    print('fine', round(sc, 3), round(s, 4), round(np.degrees(th), 2), mir, round(tx, 1), round(tz, 1))
    json.dump(dict(s=s, th=th, mir=mir, tx=tx, tz=tz, mcx=float(mc[0]), mcz=float(mc[1]), score=sc), open(a[3], 'w'))
    if '--png' in a:
        X, Z = tf((s, th, mir, tx, tz), M)
        o = Image.new('RGB', (NX // 2, NZ // 2), 'white'); d = ImageDraw.Draw(o)
        for x, z in zip(X[::4], Z[::4]): d.point(((x - X0) / R / 2, (z - Z0) / R / 2), fill=(120, 120, 255))
        d.line([((x - X0) / R / 2, (z - Z0) / R / 2) for x, z in T], fill=(255, 0, 0), width=2)
        o.save(a[a.index('--png') + 1])


if __name__ == '__main__':
    main()
