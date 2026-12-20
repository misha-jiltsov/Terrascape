# The car models, made in Blender: run inside Blender, see README.md beside this file.
# Every car is made from its measures alone, no real make is copied. A body is three smooth surfaces: the lower body wrapped around like a belt, the cabin wrapped the same way, and the lids on
# top (bonnet, roof, boot). Windows, lamps, doors and arches are outlines cut into those surfaces, so their edges are sharp while the body stays round.
# Blender axes: x forwards, y to the left, z up. Sizes in metres.
import bpy, math, json, struct
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

# l w h: length, width, height. low: sill. R: wheel. ax: axles from the middle. top: shoulder line [x, height] from nose to tail. cab: base and top of the windscreen, top and base of the rear window (x).
# n: how square the nose, tail and cabin are from above. tum: how much the sides lean in. cp: rear pillar. doors: cuts between the side windows. blind: no glass behind this x
T = {
 'city':   dict(l=3.62, w=1.65, h=1.50, low=.2,  R=.295, ax=(1.20,-1.18), top=[(1.81,.72),(1.3,.90),(.95,.98),(0,.97),(-1.81,1.02)], cab=(1.02,.28,-1.30,-1.68), n=(3.6,5,8), tum=.84, cp=.30, doors=(-.42,)),
 'hatch':  dict(l=4.26, w=1.79, h=1.46, low=.19, R=.32,  ax=(1.32,-1.30), top=[(2.13,.70),(1.5,.87),(1.02,.96),(0,.95),(-2.13,1.02)], cab=(1.08,.18,-1.28,-1.92), n=(3.6,5,8), tum=.80, cp=.40, doors=(-.18,-1.02)),
 'saloon': dict(l=4.72, w=1.84, h=1.44, low=.18, R=.335, ax=(1.46,-1.40), top=[(2.36,.68),(1.6,.86),(1.1,.95),(0,.94),(-1.5,1.0),(-2.36,1.0)], cab=(1.16,.2,-.95,-1.72), n=(3.6,4.6,8), tum=.78, cp=.42, doors=(-.15,-1.02)),
 'estate': dict(l=4.72, w=1.84, h=1.48, low=.18, R=.335, ax=(1.46,-1.40), top=[(2.36,.68),(1.6,.86),(1.1,.95),(0,.94),(-2.36,1.02)], cab=(1.16,.2,-1.86,-2.2), n=(3.6,5.4,8), tum=.79, cp=.26, doors=(-.15,-1.02), rails=1),
 'suv':    dict(l=4.50, w=1.86, h=1.67, low=.27, R=.365, ax=(1.36,-1.34), top=[(2.25,.86),(1.6,1.02),(1.05,1.09),(0,1.07),(-2.25,1.14)], cab=(1.08,.3,-1.52,-2.02), n=(4,5.4,8), tum=.80, cp=.36, doors=(-.12,-1.0), rails=1, clad=1),
 'mpv':    dict(l=4.56, w=1.83, h=1.65, low=.2,  R=.33,  ax=(1.40,-1.36), top=[(2.28,.74),(1.75,.94),(1.4,1.04),(0,1.0),(-2.28,1.06)], cab=(1.5,.4,-1.78,-2.16), n=(3.4,5.4,8), tum=.80, cp=.28, doors=(-.05,-1.0)),
 'smallvan': dict(l=4.42, w=1.82, h=1.83, low=.21, R=.32, ax=(1.36,-1.34), top=[(2.21,.78),(1.6,1.0),(1.2,1.1),(0,1.08),(-2.21,1.1)], cab=(1.26,.5,-2.06,-2.15), n=(3.6,7,9), tum=.88, cp=.3, doors=(), blind=-.2),
 'van':    dict(l=5.20, w=1.99, h=1.98, low=.24, R=.345, ax=(1.66,-1.50), top=[(2.6,.86),(2.1,1.08),(1.75,1.18),(0,1.14),(-2.6,1.16)], cab=(1.82,.98,-2.45,-2.54), n=(3.8,8,10), tum=.89, cp=.3, doors=(), blind=.36),
 'bigvan': dict(l=5.75, w=2.04, h=2.50, low=.28, R=.36,  ax=(1.92,-1.72), top=[(2.875,.95),(2.4,1.2),(2.05,1.32),(0,1.24),(-2.875,1.26)], cab=(2.12,1.12,-2.74,-2.82), n=(3.8,9,10), tum=.90, cp=.3, doors=(), blind=.62, eye=1),
 'pickup': dict(l=5.28, w=1.87, h=1.80, low=.34, R=.385, ax=(1.60,-1.52), top=[(2.64,.96),(1.9,1.08),(1.3,1.16),(0,1.14),(-2.64,1.16)], cab=(1.24,.5,-.74,-1.02), n=(4,7,8), tum=.82, cp=.24, doors=(.1,), bed=1, clad=1),
}
PAINT, GLASS, TRIM, LAMP, RED, CHROME, TYRE, RIM, DARK, PLATE, AMBER = range(11)
# colour (linear) and how much each material shines, 0 to 1
LOOK = {GLASS: ((.012,.015,.019), 1), TRIM: ((.016,.016,.017), .45), LAMP: ((.62,.66,.7), 1), RED: ((.34,.008,.01), .9), CHROME: ((.5,.51,.53), .9), TYRE: ((.014,.014,.015), 0), RIM: ((.36,.37,.39), .7), DARK: ((.006,.006,.007), 0), PLATE: ((.72,.73,.72), .1), AMBER: ((.6,.2,.02), .8)}

def smooth(P):  # a smooth line through points, without overshoot
    xs = np.array([p[0] for p in P][::-1], float); ys = np.array([p[1] for p in P][::-1], float); d = np.diff(ys) / np.diff(xs); m = np.zeros(len(xs)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(xs) - 1): m[i] = 0 if d[i-1] * d[i] <= 0 else 2 * d[i-1] * d[i] / (d[i-1] + d[i])
    xs, ys, m = xs.tolist(), ys.tolist(), m.tolist()
    def f(x):
        x = min(max(x, xs[0]), xs[-1]); i = 0
        while i < len(xs) - 2 and x > xs[i+1]: i += 1
        h = xs[i+1] - xs[i]; t = (x - xs[i]) / h
        return (2*t**3 - 3*t*t + 1) * ys[i] + (t**3 - 2*t*t + t) * h * m[i] + (-2*t**3 + 3*t*t) * ys[i+1] + (t**3 - t*t) * h * m[i+1]
    return f
def lerp(P, v):
    for (a, p), (b, q) in zip(P, P[1:]):
        if v <= b: return p + (q - p) * (v - a) / (b - a)
    return P[-1][1]
def ease(t): t = min(1, max(0, t)); return t * t * (3 - 2 * t)
def spread(n): return np.interp([i / n for i in range(n + 1)], [0, .4, .6, 1], [0, .27, .73, 1]).tolist()  # 0 to 1, closer together around the corners of the car
RINGS = {}
def outline_of(nf, nr, aspect):  # half a rounded rectangle from above, as even steps along its edge: x from 1 (nose) to -1 (tail), y from 0 to 1 and back
    key = (nf, nr, round(aspect, 2))
    if key not in RINGS:
        t = np.linspace(0, math.pi, 8001); c, d = np.cos(t), np.sin(t); c[4000] = 0; d[-1] = 0; n = np.where(c > 0, nf, nr); k = (np.abs(c) ** n + np.abs(d) ** n) ** (-1 / n); x, y = c * k, d * k; l = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x) * aspect, np.diff(y)))]); q = np.linspace(0, 1, 2001) * l[-1]; RINGS[key] = (np.interp(q, l, x).tolist(), np.interp(q, l, y).tolist())
    return RINGS[key]

class Car:
    def __init__(s, name, level):
        s.k = k = T[name]; s.name = name; s.level = level; s.top = smooth(k['top']); s.V = []; s.N = []; s.F = []; s.tables = {}  # faces: (a, b, c, material)
        s.hl = k['l'] / 2; s.hw = k['w'] / 2; s.shelf = k['cab'][3] + s.hl > .35  # a boot lid or a bed behind the cabin
    # ---------- the surfaces. The belt: q from nose (0) over the side to the tail (1), v from sill (0) to shoulder (1). Only the left half, the right one is its mirror image
    def ring(s, q, xf, xr, w, nf, nr):
        X, Y = outline_of(nf, nr, s.hl / s.hw); t = min(1, max(0, q)) * 2000; i = min(1999, int(t)); t -= i; x = X[i] + (X[i+1] - X[i]) * t; return (xf + xr) / 2 + (xf - xr) / 2 * x, w * (Y[i] + (Y[i+1] - Y[i]) * t)
    def body(s, q, v):
        k = s.k; e = .86; t = min(1, v / e); arc = max(0, (v - e) / (1 - e)) * math.pi / 2; inn, up = 1 - math.cos(arc), math.sin(arc)
        wide = lerp([(0,.93),(.12,.962),(.42,.995),(.62,1),(.8,.978),(.86,.97)], t * e) - inn * .055
        nose = lerp([(0,.10),(.12,.03),(.3,0),(.45,.012),(.62,.05),(.86,.115)], t * e) + inn * .2; tail = lerp([(0,.12),(.14,.035),(.36,0),(.5,.03),(.62,.045),(.86,.08)], t * e) + inn * (.1 if s.shelf else .05)
        x, y = s.ring(q, s.hl - nose, -s.hl + tail, s.hw * wide, k['n'][0], k['n'][1]); r = .075; z = k['low'] + (s.top(x) - r - k['low']) * t + r * up + .07 * (1 - t) ** 3 * (abs(x) / s.hl) ** 6
        for a in k['ax']: d = math.hypot(x - a, z - k['R']); y += (.026 if k.get('clad') else .016) * ease(1 - (d - k['R'] - .05) / .16) * ease((y / s.hw - .8) * 8)  # the wings stand out over the wheels
        return Vector((x, y, z))
    def roof(s, x): a, b, c, d = s.k['cab']; m = (b + c) / 2; return s.k['h'] - .02 - .05 * (abs(x - m) / max(.3, (b - c) / 2)) ** 2.4 * (.55 if x > m else 1) * (.5 if 'blind' in s.k else 1)
    def front_at(s, u): a, b, _, _ = s.k['cab']; t = min(1, u / .86); return a + (b - a) * t + math.sin(t * math.pi) * .035
    def rear_at(s, u): _, _, c, d = s.k['cab']; t = min(1, u / .86); return d + (c - d) * t - math.sin(t * math.pi) * .024
    def cabin(s, q, u):
        k = s.k; e = .86; t = min(1, u / e); arc = max(0, (u - e) / (1 - e)) * math.pi / 2; inn, up = 1 - math.cos(arc), math.sin(arc); w = s.hw * (.925 + (k['tum'] - .925) * t ** 1.25) - inn * .075
        x, y = s.ring(q, s.front_at(u) - inn * .12, s.rear_at(u) + inn * .1, w, k['n'][2], k['n'][2]); base = s.top(x) - .02; r = .07; return Vector((x, y, base + (s.roof(x) - .02 - r - base) * t + r * up))
    # ---------- putting triangles down
    def tri(s, a, b, c, m):
        n = (s.V[b] - s.V[a]).cross(s.V[c] - s.V[a])
        if n.length > 1e-9: s.F.append((a, b, c, m) if n.dot(s.N[a] + s.N[b] + s.N[c]) > 0 else (a, c, b, m))
    def add(s, f, P, F, mat):  # P: places in the surface f. The normals come from the surface itself. Both halves are added
        h = 1e-3; pn = []
        for a, b in P:
            a0, a1, b0, b1 = max(0, a - h), min(1, a + h), max(0, b - h), min(1, b + h); p = f(a, b); n = (f(a1, b) - f(a0, b)).cross(f(a, b1) - f(a, b0)); n = n.normalized() if n.length > 1e-12 else Vector((0, 0, 1))
            if n.dot(Vector((p.x * .2, p.y, max(0, p.z - .7) + .05))) < 0: n = -n
            if p.y < 1e-4: n = Vector((n.x, 0, n.z)).normalized()
            pn.append((p, n))
        for g in (1, -1):
            o = len(s.V)
            for p, n in pn: s.V.append(Vector((p.x, p.y * g, p.z))); s.N.append(Vector((n.x, n.y * g, n.z)))
            for (i, j, l), m in zip(F, mat): s.tri(o + i, o + j, o + l, m)
    def cut(s, f, qs, vs, shapes):  # a surface with outlines cut into it. shapes: [(outline in the surface, material or None for a hole)], later ones lie on top
        P = [Vector((a, b)) for a in qs for b in vs]; kinds, faces = [], []; edges = [(i * len(vs) + j, (i + 1) * len(vs) + j) for i in range(len(qs) - 1) for j in range(len(vs))]
        for pts, m in shapes:
            c = []
            for p in pts:
                if not c or abs(p[0] - c[-1][0]) + abs(p[1] - c[-1][1]) > 1e-5: c.append((min(1, max(0, p[0])), min(1, max(0, p[1]))))
            if len(c) < 3: continue
            if sum(c[i][0] * c[(i+1) % len(c)][1] - c[(i+1) % len(c)][0] * c[i][1] for i in range(len(c))) < 0: c = c[::-1]
            o = len(P); P += [Vector(p) for p in c]; faces.append(list(range(o, len(P)))); kinds.append((m, c, min(p[0] for p in c), max(p[0] for p in c), min(p[1] for p in c), max(p[1] for p in c)))
        # triangles are chosen in metres, so that none reaches around a corner of the car
        kq = sum((f(i / 40 + .025, .5) - f(i / 40, .5)).length for i in range(40)); kv = sum((f(.5, i / 10 + .1) - f(.5, i / 10)).length for i in range(10)); V, _, F, _, _, _ = delaunay_2d_cdt([Vector((v.x * kq, v.y * kv)) for v in P], edges, faces, 0, 1e-5); V = [Vector((v.x / kq, v.y / kv)) for v in V]; tris, mat = [], []
        for t in F:
            x, y = sum(V[i].x for i in t) / 3, sum(V[i].y for i in t) / 3; m = PAINT
            for kind, c, x0, x1, y0, y1 in reversed(kinds):
                if x0 <= x <= x1 and y0 <= y <= y1 and sum((a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(c, c[1:] + c[:1])) % 2: m = kind; break
            if m is not None: tris.append(tuple(t)); mat.append(m)
        s.add(f, [(v.x, v.y) for v in V], tris, mat)
    # where in a surface a point lies, seen from the side (x, z) or from the front or rear (y, z)
    def find(s, f, want, view):
        g = (lambda p: (p.x, p.z)) if view == 'side' else (lambda p: (p.y, p.z)); lo, hi = {'side': (.06, .94), 'front': (0, .5), 'rear': (.5, 1)}[view]; key = (f.__name__, view)
        if key not in s.tables: s.tables[key] = [(a, b, *g(f(a, b))) for a in np.linspace(lo, hi, 90).tolist() for b in np.linspace(0, 1, 32).tolist()]
        a, b, _, _ = min(s.tables[key], key=lambda r: (r[2] - want[0]) ** 2 + (r[3] - want[1]) ** 2)
        best = (9, a, b); lo, hi, b0, b1 = max(lo, a - .03), min(hi, a + .03), max(0, b - .06), min(1, b + .06)  # the table is close already: never far from it, also where the surface turns away
        for _ in range(12):
            p = g(f(a, b)); ex, ey = want[0] - p[0], want[1] - p[1]; best = min(best, (abs(ex) + abs(ey), a, b))
            if abs(ex) + abs(ey) < 2e-5: break
            h1 = 1e-4 if a < hi - 1e-4 else -1e-4; h2 = 1e-4 if b < 1 - 1e-4 else -1e-4; pa, pb = g(f(a + h1, b)), g(f(a, b + h2)); A, B, D, E = (pa[0]-p[0])/h1, (pb[0]-p[0])/h2, (pa[1]-p[1])/h1, (pb[1]-p[1])/h2; det = A*E - B*D
            if abs(det) < 1e-9: break
            a = min(hi, max(lo, a + .8 * (ex * E - B * ey) / det)); b = min(b1, max(b0, b + .8 * (A * ey - D * ex) / det))
        return best[1:]
    def outline(s, f, P, view, n): return [s.find(f, (p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n), view) for p, q in zip(P, P[1:] + P[:1]) for j in range(n)]
    def strip(s, f, A, B, w, view='side', n=8):  # a thin line on a surface, w wide
        d = Vector((B[0] - A[0], B[1] - A[1])).normalized() * (w / 2); P = [(A[0] + (B[0] - A[0]) * i / n, A[1] + (B[1] - A[1]) * i / n) for i in range(n + 1)]
        return [s.find(f, (p[0] - d.y, p[1] + d.x), view) for p in P] + [s.find(f, (p[0] + d.y, p[1] - d.x), view) for p in P[::-1]]
    def solid(s, P, F, m, round_=False):  # a separate part, with flat faces or smooth from its centre
        c = sum(P, Vector()) / len(P)
        for f in F:
            for i in range(1, len(f) - 1):
                t = [P[f[0]], P[f[i]], P[f[i+1]]]; n = (t[1] - t[0]).cross(t[2] - t[0])
                if n.length < 1e-10: continue
                n.normalize(); n = n if n.dot(sum(t, Vector()) / 3 - c) > 0 else -n; o = len(s.V); s.V += t; s.N += [(p - c).normalized() if round_ else n for p in t]; s.tri(o, o+1, o+2, m)
    def box(s, x0, x1, y0, y1, z0, z1, m): s.solid([Vector((x, y, z)) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)], [(0,1,3,2),(4,5,7,6),(0,1,5,4),(2,3,7,6),(0,2,6,4),(1,3,7,5)], m)

    def build(s):
        k = s.k; full = s.level == 0; hl, hw, low, R = s.hl, s.hw, k['low'], k['R']; a, b, c, d = k['cab']; van, clad, doors = 'blind' in k, k.get('clad'), k['doors']; s.lower(full, hl, hw, low, R, van, clad, doors); s.lids(full, hl, a, d, k); s.upper(full, van, k, doors); s.extras(full, hl, hw, low, R, van, clad, k)

    def lower(s, full, hl, hw, low, R, van, clad, doors):
        k, body = s.k, s.body; shapes = []; put = lambda pts, m: shapes.append((pts, m)); n = 2 if full else 1; H = s.top(hl); hz = lambda f: low + (H - low) * f; tall = s.top(-hl + .1)
        face = lambda P, view, n=n: s.outline(body, P, view, n)
        if clad: v = s.find(body, (0, low + .13), 'side')[1]; put([(0, 0), (1, 0), (1, v), (0, v)], TRIM)
        # grille and intake; only the half with y > 0, the other is its mirror image
        g0, g1, gw = (.46, .80, .56) if clad or van else (.52, .76, .50)
        put(face([(0, hz(g0)), (hw * gw, hz(g0 + .05)), (hw * (gw + .04), hz(g1)), (0, hz(g1))], 'front'), TRIM); put(face([(0, hz(.10)), (hw * .72, hz(.10)), (hw * .62, hz(.30)), (0, hz(.30))], 'front'), TRIM)
        if full:
            for i in range(3): z = g0 + .05 + (g1 - g0 - .05) * i / 3; put(face([(.0, hz(z)), (hw * gw * .95, hz(z + .02)), (hw * gw * .95, hz(z + .042)), (0, hz(z + .022))], 'front'), CHROME if i == 2 else DARK)
        # lamps
        q0 = s.find(body, (hw * (gw + .07), hz(.72)), 'front')[0]; q1 = s.find(body, (hl - (.42 if van else .52), hz(.8)), 'side')[0]; e = lambda u, v: (q0 + (q1 - q0) * u, v)
        put([e(0,.60), e(.5,.62), e(1,.74), e(.99,.83), e(.5,.80), e(0,.75)], TRIM); put([e(.06,.625), e(.48,.64), e(.5,.785), e(.06,.735)], LAMP); put([e(.56,.66), e(.9,.74), e(.92,.8), e(.56,.785)], LAMP)
        if full: put([e(.14,.645), e(.4,.655), e(.4,.765), e(.14,.725)], CHROME); put([e(.93,.75), e(.985,.765), e(.985,.815), e(.93,.8)], AMBER)
        r0 = s.find(body, (-hl + (.10 if van else .30), tall - .2), 'side')[0]; r1 = s.find(body, (hw * (.83 if van else .6), tall - .2), 'rear')[0]; lo, hi = (.42, .84) if van else (.60, .80); m = lo + (hi - lo) * .6
        put([(r0, lo + .05), ((r0 + r1) / 2, lo), (r1, lo + .03), (r1, hi), ((r0 + r1) / 2, hi + .01), (r0, hi)], RED)
        if full: put([(r0 + (r1 - r0) * .4, m - .03), (r0 + (r1 - r0) * .92, m - .03), (r0 + (r1 - r0) * .92, m + .03), (r0 + (r1 - r0) * .4, m + .03)], LAMP)
        put(face([(0, hz(.02)), (hw * .72, hz(.02)), (hw * .66, hz(.16)), (0, hz(.16))], 'rear'), TRIM)
        if full:  # the gaps around doors, bonnet and boot, and the handles
            w = .011; z0 = low + .10; fr, rr = k['ax']
            if van: x1, x2 = k['blind'] + .42 - .55, k['blind'] - 1.5; D = [fr - R - .12, x1]
            elif len(doors) == 1 and not k.get('bed'): D = [fr - R - .12, doors[0]]
            else: D = [fr - R - .12, doors[0], doors[1] if len(doors) > 1 else s.k['cab'][3] + .12]
            arch = not van and len(D) == 3 and not k.get('bed')  # the rear door follows the wheel
            for i, x in enumerate(D):
                zt = s.top(x) - .012
                if arch and i == 2: z1 = R + (R + .08) * .72; x_ = rr + (R + .08) * .72; put(s.strip(body, (x_, z1), (x - .02, zt), w), DARK); put(s.strip(body, (rr + R + .12, z0), (x_, z1), w, n=4), DARK)
                else: put(s.strip(body, (x, z0), (x, zt), w), DARK)
            for i, (x0, x1) in enumerate(zip(D, D[1:])):
                end = rr + R + .12 if arch and i == 1 else x1; put(s.strip(body, (end, z0), (x0, z0), w, n=12), DARK); zt = s.top(x1) - .13; put(s.strip(body, (x1 + .08, zt), (x1 + .27, zt), .024, n=3), TRIM if van else CHROME)
            if van: z = s.top(-1) - .16; put(s.strip(body, (D[1] - .04, z), (-hl + .28, z), .02, n=16), DARK); put(s.strip(body, (x2, z0), (x2, s.top(x2) - .012), w), DARK)
            else: put(s.strip(body, (0, hz(.40)), (hw * .86, hz(.40)), w, 'rear'), DARK)
        for x in k['ax']:
            n = 22 if full else 9
            def arch_(r): return [(q, 0) if z <= low + .012 else (q, v) for z, (q, v) in ((z, s.find(body, (x_, max(z, low + .004)), 'side')) for x_, z in ((x + math.cos(t) * r, R + math.sin(t) * r) for t in np.linspace(-.42, math.pi + .42, n).tolist()))]
            if clad: put(arch_(R + .12), TRIM)
            put(arch_(R + .055), None)
        s.cut(body, spread(46 if full else 20), [0, .05, .12, .3, .42, .55, .62, .74, .86, .91, .955, 1] if full else [0, .12, .42, .62, .86, 1], shapes)

    def lids(s, full, hl, a, d, k):  # the bonnet, the boot or the bed: what closes the belt from above
        x0, xe = s.body(0, 1).x, s.body(1, 1).x; shapes = []; line = [(s.body(i / 400, 1).x, i / 400) for i in range(401)]; at = lambda x: min((abs(x_ - x), q) for x_, q in line)[1]
        def lid(q, f): p = s.body(q, 1); return Vector((p.x, p.y * f, s.top(p.x) + (.028 + .016 * ease((p.x - a) / .5)) * (1 - f ** 2.5) * ease((x0 - p.x) / .35) * ease((p.x - xe) / .3)))
        if full and x0 - a > .25: shapes.append(([(at(a + .02), .91), (at(x0 - .12), .86), (at(x0 - .12), .875), (at(a + .02), .923)], DARK))
        if k.get('bed'): shapes.append(([(at(d - .06), 0), (at(d - .06), .9), (at(-hl + .2), .9), (at(-hl + .2), 0)], TRIM))
        elif full and s.shelf: shapes.append(([(at(d - .02), .88), (at(-hl + .22), .86), (at(-hl + .22), .873), (at(d - .02), .893)], DARK))
        s.cut(lid, spread(46 if full else 20), [i / 5 for i in range(6)] if full else [0, .5, 1], shapes)

    def upper(s, full, van, k, doors):
        cab = s.cabin; shapes = []; put = lambda pts, m: shapes.append((pts, m)); stop, eye = k.get('blind'), k.get('eye'); nn = 6 if full else 2; cp = k['cp']
        qx = lambda x, u: s.find(cab, (x, cab(.5, u).z), 'side')[0]
        F_ = lambda u: s.front_at(u) - .20; B_ = (lambda u: max(stop, s.rear_at(u) + cp)) if van else (lambda u: s.rear_at(u) + cp + .10 * u)
        def side(u0, u1, f, g, m): U = [u0 + (u1 - u0) * i / nn for i in range(nn + 1)]; put([(qx(f(u), u), u) for u in U] + [(qx(g(u), u), u) for u in U[::-1]], m)
        hi = .62 if eye else .80; side(.06, hi, F_, B_, TRIM)  # the dark frame, and the panes inside it
        marks = [None, *doors, None]
        for x0, x1 in zip(marks, marks[1:]): side(.095, hi - .035, (lambda u: F_(u) - .03) if x0 is None else (lambda u: min(x0 - .035, F_(u) - .018)), (lambda u: B_(u) + .03) if x1 is None else (lambda u: x1 + .035), GLASS)
        def pane(u0, u1, f, view, m):
            n = 5 if full else 2; end = 0 if view == 'front' else 1; U = [u0 + (u1 - u0) * i / n for i in range(n + 1)]; put([(end, u0)] + [(s.find(cab, (cab(.5, u).y * f, cab(end, u).z), view)[0], u) for u in U] + [(end, u1)], m)
        ws = .72 if eye else .84; pane(.0, ws, .93, 'front', TRIM); pane(.05, ws - .03, .895, 'front', GLASS)
        if van: pane(.14, .56, .80, 'rear', TRIM); pane(.17, .53, .76, 'rear', GLASS)
        else: pane(.08, .80, .88, 'rear', TRIM); pane(.11, .77, .84, 'rear', GLASS)
        if full and van:
            for x in (stop - .13, stop - 1.5): q, r = qx(x, .05), qx(x - .011, .05); put([(q, 0), (r, 0), (r, .9), (q, .9)], DARK)
        s.cut(cab, spread(40 if full else 16), [0, .12, .25, .4, .55, .7, .8, .86, .905, .95, 1] if full else [0, .4, .86, 1], shapes)
        rim = [cab(i / 160, 1) for i in range(161)]; xs = [p.x for p in rim][::-1]; ys = [p.y for p in rim][::-1]; s.half = lambda x: float(np.interp(x, xs, ys)); s.ends = rim[0].x, rim[-1].x
        def rooflid(q, f): p = cab(q, 1); return Vector((p.x, p.y * f, s.roof(p.x) - .02 + .03 * (1 - f ** 2.5) * ease((s.ends[0] - p.x) / .35) * ease((p.x - s.ends[1]) / .35)))
        s.cut(rooflid, spread(40 if full else 16), [i / 5 for i in range(6)] if full else [0, .5, 1], [])

    def extras(s, full, hl, hw, low, R, van, clad, k):  # things that stand out, the floor and the wheels
        if k.get('rails'):
            X = np.linspace(s.ends[0] - .18, s.ends[1] + .12, 13 if full else 4).tolist()
            for xa, xb in zip(X, X[1:]):
                for g in (1, -1): s.solid([Vector((x, g * (s.half(x) * .97 + o), s.roof(x) - .012 + z)) for x in (xa, xb) for o in (-.014, .014) for z in (0, .04)], [(0,1,3,2),(4,5,7,6),(0,1,5,4),(2,3,7,6),(1,3,7,5)], TRIM if clad else CHROME)
        mx = s.front_at(.12) - .34; my = s.cabin(s.find(s.cabin, (mx, s.cabin(.5, .12).z), 'side')[0], .12).y; mz = s.top(mx) + .10; big = 1.35 if van else 1; nu, nv = (12, 7) if full else (6, 3)
        for g in (1, -1):  # mirrors
            sq = lambda t: math.copysign(abs(t) ** .6, t); P = [Vector((mx + math.sin(v) ** .6 * sq(math.cos(u)) * .07 * big * (1 if math.cos(u) > 0 else .4), g * (my + .15 + math.sin(v) ** .6 * sq(math.sin(u)) * .105), mz + sq(math.cos(v)) * .06 * big ** 1.8)) for v in np.linspace(.01, math.pi - .01, nv + 1).tolist() for u in np.linspace(0, 2 * math.pi, nu, endpoint=False).tolist()]
            s.solid(P, [(i * nu + j, i * nu + (j + 1) % nu, (i + 1) * nu + (j + 1) % nu, (i + 1) * nu + j) for i in range(nv) for j in range(nu)], TRIM if van or clad else PAINT, True); ya, yb = sorted((g * (my - .03), g * (my + .09))); s.box(mx - .02, mx + .03, ya, yb, mz - .06, mz - .02, TRIM)
        if van:  # where the two rear doors meet
            P = [s.body(1, .12 + .74 * i / 8) for i in range(9)] + [s.cabin(1, .05 + .81 * i / 8) for i in range(9)]
            for p, q in zip(P, P[1:]): s.solid([Vector((v.x + dx, y, v.z)) for v in (p, q) for dx in (-.004, .02) for y in (-.007, .007)], [(0,1,5,4)], DARK)
        H = s.top(hl); z = low + (H - low) * .33; x = s.body(*s.find(s.body, (0, z + .05), 'front')).x; s.box(x - .05, x + .012, -.26, .26, z, z + .11, PLATE)
        z = low + .32 if van or clad else s.top(-hl + .1) - .30; x = s.body(*s.find(s.body, (0, z + .05), 'rear')).x; s.box(x - .012, x + .07, -.26, .26, z, z + .11, PLATE)
        s.box(-hl + .25, hl - .25, -hw * .55, hw * .55, low - .02, low + .2, DARK); n = 14 if full else 6; fr, rr = k['ax']; s.box(rr + R + .1, fr - R - .1, -hw * .88, hw * .88, low - .01, low + .03, DARK)
        for x in k['ax']:
            Ra = R + .075
            for g in (1, -1):
                o = len(s.V); P = [Vector((x + math.cos(t) * Ra, g * y, max(low - .02, R + math.sin(t) * Ra))) for t in np.linspace(-.5, math.pi + .5, n + 1).tolist() for y in (hw * .55, 0)]
                for p in P[1::2]: p.y = g * (s.body(*s.find(s.body, (p.x, max(p.z, low + .01)), 'side')).y - .006)
                s.V += P; s.N += [(Vector((x, p.y, R)) - p).normalized() for p in P]
                for i in range(n): s.tri(o+2*i, o+2*i+1, o+2*i+3, DARK); s.tri(o+2*i, o+2*i+3, o+2*i+2, DARK)
                ya, yb = sorted((g * hw * .52, g * hw * .56)); s.box(x - Ra, x + Ra, ya, yb, low, R + Ra * .98, DARK); s.wheel(x, g, full)

    def wheel(s, x, g, full):
        R = s.k['R']; r = R * .68; y1 = s.hw * .945; n = 30 if full else 12; wd = .21
        def lathe(prof, m):  # a ring around the axle. prof: [(radius, y)]
            o = len(s.V); K = len(prof)
            for i in range(n):
                c, d = math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)
                for j, (rr, yy) in enumerate(prof): p, q = prof[max(0, j-1)], prof[min(K-1, j+1)]; nr, ny = -(q[1] - p[1]), q[0] - p[0]; l = math.hypot(nr, ny) or 1; s.V.append(Vector((x + c * rr, g * yy, R + d * rr))); s.N.append(Vector((c * nr / l, g * ny / l, d * nr / l)))
            for i in range(n):
                for j in range(K - 1): A, B = o + i * K + j, o + ((i + 1) % n) * K + j; s.tri(A, B, B + 1, m); s.tri(A, B + 1, A + 1, m)
        # the outline runs from the axle outwards where it faces out, and from outside to inside over the tread
        if not full: lathe([(.01, y1 - .03), (r, y1 - .012)], RIM); lathe([(r, y1 - .012), (R, y1 - .03), (R, y1 - wd)], TYRE); return
        lathe([(r, y1 - .012), (R * .80, y1), (R * .93, y1 - .008), (R * .985, y1 - .03), (R, y1 - .055), (R, y1 - wd)], TYRE); lathe([(r * .9, y1 - .03), (r * .95, y1 - .006), (r, y1 - .012)], RIM); lathe([(.01, y1 - .09), (r * .93, y1 - .09)], DARK); lathe([(.012, y1 - .022), (r * .27, y1 - .028), (r * .30, y1 - .06)], RIM)
        for i in range(5):  # five double spokes
            for e in (-.2, .2):
                t = 2 * math.pi * i / 5 + math.pi / 2; A, B = t + e * .55, t + e; w0, w1 = .022, .017; at = lambda a, rr, off, yy: Vector((x + math.cos(a) * rr - math.sin(a) * off, g * yy, R + math.sin(a) * rr + math.cos(a) * off))
                s.solid([at(A, r * .2, -w0, y1 - .03), at(A, r * .2, w0, y1 - .03), at(B, r * .93, w1, y1 - .016), at(B, r * .93, -w1, y1 - .016), at(A, r * .2, -w0, y1 - .075), at(A, r * .2, w0, y1 - .075), at(B, r * .93, w1, y1 - .06), at(B, r * .93, -w1, y1 - .06)], [(0,1,2,3),(0,3,7,4),(1,2,6,5)], RIM)

def weld(car, paint):  # the corners of one half (painted, or fittings), each once
    seen, P, N, C, I = {}, [], [], [], []
    for a, b, c, m in car.F:
        if (m == PAINT) != paint: continue
        for i in (a, b, c):
            p, n = car.V[i], car.N[i]; key = (*(round(v * 2000) for v in p), *(round(v * 100) for v in n), m)
            if key not in seen: seen[key] = len(P); P.append(p); N.append(n); C.append(m)
            I.append(seen[key])
    return P, N, C, I

def heights(car, step=.1):  # the car as a scan from above sees it: the greatest height in every square of 10 cm, 7 by 2.6 metres
    nx, ny = 70, 26; G = np.zeros((nx, ny))
    for ia, ib, ic, _ in car.F:
        a, b, c = car.V[ia], car.V[ib], car.V[ic]; det = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)
        if abs(det) < 1e-9: continue
        for i in range(max(0, int((min(a.x, b.x, c.x) + 3.5) / step)), min(nx, int((max(a.x, b.x, c.x) + 3.5) / step) + 1)):
            for j in range(max(0, int((min(a.y, b.y, c.y) + 1.3) / step)), min(ny, int((max(a.y, b.y, c.y) + 1.3) / step) + 1)):
                px, py = (i + .5) * step - 3.5, (j + .5) * step - 1.3; u = ((px - a.x) * (c.y - a.y) - (c.x - a.x) * (py - a.y)) / det; v = ((b.x - a.x) * (py - a.y) - (px - a.x) * (b.y - a.y)) / det
                if u >= -.01 and v >= -.01 and u + v <= 1.01: G[i, j] = max(G[i, j], a.z + u * (b.z - a.z) + v * (c.z - a.z))
    return G

# out: the file for the app. names: which types, all if empty. show: also puts them into a scene of their own, "Terrascape cars". grids: a file for the heights, which train_types.mjs learns from
def run(out=None, names=None, show=True, grids=None):
    head, blob, maps, mats = [], bytearray(), {}, []
    if show:
        sc = bpy.data.scenes.get('Terrascape cars') or bpy.data.scenes.new('Terrascape cars')
        for o in list(sc.objects): bpy.data.objects.remove(o)
        for m in range(11):
            M = bpy.data.materials.get(f'car {m}') or bpy.data.materials.new(f'car {m}'); M.use_nodes = True; b = next(n for n in M.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); col, sh = LOOK.get(m, ((.25, .03, .035), .9)); b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = .85 - .72 * sh; b.inputs['Metallic'].default_value = .8 if m in (RIM, CHROME) else 0; mats.append(M)
    for n, name in enumerate(names or T):
        for level in (0, 1):
            car = Car(name, level); car.build(); rec = {'type': name, 'level': level, 'l': T[name]['l'], 'w': T[name]['w'], 'h': T[name]['h']}
            for part in ('skin', 'parts'):
                P, N, C, I = weld(car, part == 'skin'); assert len(P) < 65536; rec[part] = {'at': len(blob), 'v': len(P), 'i': len(I)}
                blob += b''.join(struct.pack('<3h', *(round(c * 8192) for c in (p.x, p.z, -p.y))) for p in P); blob += b''.join(struct.pack('<3b', *(round(c * 127) for c in (q.x, q.z, -q.y))) for q in N); blob += bytes(C); blob += b'\0' * (-len(blob) % 4); blob += struct.pack(f'<{len(I)}H', *I); blob += b'\0' * (-len(blob) % 4)
            head.append(rec); print(name, level, 'triangles', len(car.F), 'size', [round(max(v[i] for v in car.V) - min(v[i] for v in car.V), 2) for i in range(3)], flush=True)
            if level == 0 and grids: maps[name] = np.round(heights(car), 3).tolist()
            if show:
                me = bpy.data.meshes.new(f'{name} {level}'); me.from_pydata(car.V, [], [f[:3] for f in car.F])
                for m in mats: me.materials.append(m)
                me.polygons.foreach_set('material_index', [f[3] for f in car.F]); me.polygons.foreach_set('use_smooth', [True] * len(car.F)); me.use_auto_smooth = True; me.normals_split_custom_set([car.N[l.vertex_index] for l in me.loops]); o = bpy.data.objects.new(me.name, me); o.location = (n % 5 * 3.4, -(n // 5) * 8 - level * 60, 0); o.rotation_euler = (0, 0, -math.pi / 2); sc.collection.objects.link(o)
    if out:
        h = json.dumps({'looks': {str(k): [*v[0], v[1]] for k, v in LOOK.items()}, 'models': head}).encode(); h += b' ' * (-len(h) % 4)
        with open(out, 'wb') as f: f.write(struct.pack('<I', len(h)) + h + blob)
        print('wrote', out, len(blob) + len(h) + 4)
    if grids:
        with open(grids, 'w') as f: json.dump(maps, f)
