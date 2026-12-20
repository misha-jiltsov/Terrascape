# The play equipment, made in Blender: run inside Blender, see README.md beside this file. Usual sizes of ordinary equipment, no maker's model is copied.
# Blender axes: x along the thing, y to the left, z up. Sizes in metres. Each shape stands on the ground at 0 in its middle.
import bpy, bmesh, math, json, struct
from mathutils import Vector, Matrix

STEEL, DARK, RED, YELLOW, BLUE, GREEN, WOOD, PALE, RUBBER, SAND, ROPE = (.40,.42,.44), (.05,.055,.06), (.52,.035,.03), (.78,.46,.04), (.04,.16,.42), (.07,.27,.10), (.28,.16,.075), (.46,.33,.19), (.03,.03,.032), (.58,.45,.28), (.10,.07,.045)
PI = math.pi

class Kit:
    def __init__(k): k.V, k.N, k.C, k.I = [], [], [], []
    def take(k, bm, m, colour, smooth=40):  # adds a small mesh; edges flatter than `smooth` degrees are rounded in the light
        bm.transform(m); bm.normal_update(); lim = math.cos(math.radians(smooth))
        for f in bm.faces:
            ring = []
            for l in f.loops:
                n = Vector((0, 0, 0))
                for g in l.vert.link_faces:
                    if g.normal.dot(f.normal) > lim: n += g.normal * g.calc_area()
                n = n.normalized() if n.length > 1e-9 else f.normal; ring.append(len(k.V)); k.V.append(l.vert.co.copy()); k.N.append(n.copy()); k.C.append(colour)
            for i in range(1, len(ring) - 1): k.I += [ring[0], ring[i], ring[i + 1]]
        bm.free()
    def box(k, x, y, z, w, d, h, colour, turn=None, round_=.012):  # middle and size
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts); r = min(round_, min(w, d, h) * .3)
        if r > .004: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=1, affect='EDGES')
        k.take(bm, Matrix.Translation((x, y, z)) @ (turn.to_4x4() if turn else Matrix()), colour, 30); return k
    def tube(k, a, b, r, colour, n=10, r2=None):  # a round bar between two points, closed at both ends
        a, b = Vector(a), Vector(b); d = b - a; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
        k.take(bm, Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), colour, 50); return k
    def line(k, pts, r, colour, n=8):
        for a, b in zip(pts, pts[1:]): k.tube(a, b, r, colour, n)
        for p in pts[1:-1]: k.ball(p, r, colour, n, 4)
        return k
    def ball(k, p, r, colour, n=10, m=6, flat=1):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=m, radius=r); bmesh.ops.scale(bm, vec=(1, 1, flat), verts=bm.verts); k.take(bm, Matrix.Translation(p), colour, 70); return k
    def disc(k, x, y, z, r, h, colour, n=28, r2=None): return k.tube((x, y, z), (x, y, z + h), r, colour, n, r2)
    def plate(k, pts, thick, colour, side=(0, 1, 0)):  # a flat outline in a plane, given its thickness along `side`
        bm = bmesh.new(); s = Vector(side) * thick / 2; A = [bm.verts.new(Vector(p) - s) for p in pts]; B = [bm.verts.new(Vector(p) + s) for p in pts]; bm.faces.new(A); bm.faces.new(B[::-1])
        for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((A[i], B[i], B[j], A[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); k.take(bm, Matrix(), colour, 20); return k
    def chute(k, path, wide, colour, rim, high=.17):  # a slide: a trough with rounded sides that follows a line of points
        prof = [(-wide/2 - .035, high), (-wide/2, high), (-wide/2 + .015, .05), (-wide/2 + .06, 0), (wide/2 - .06, 0), (wide/2 - .015, .05), (wide/2, high), (wide/2 + .035, high), (wide/2 + .035, -.035), (-wide/2 - .035, -.035)]
        bm = bmesh.new(); rows = []
        for i, p in enumerate(path):
            p = Vector(p); t = (Vector(path[min(i + 1, len(path) - 1)]) - Vector(path[max(i - 1, 0)])).normalized(); side = Vector((0, 0, 1)).cross(t).normalized(); up = t.cross(side)
            rows.append([bm.verts.new(p + side * a + up * b) for a, b in prof])
        n = len(prof)
        for a, b in zip(rows, rows[1:]):
            for i in range(n): j = (i + 1) % n; bm.faces.new((a[i], b[i], b[j], a[j]))
        bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); k.take(bm, Matrix(), colour, 50)
        for s in (-1, 1): k.line([Vector(p) + Vector((0, 0, 1)).cross((Vector(path[min(i+1, len(path)-1)]) - Vector(path[max(i-1, 0)])).normalized()).normalized() * s * (wide / 2 + .017) + Vector((0, 0, high)) for i, p in enumerate(path)], .026, rim, 6)
        return k

def curve(x0, z0, x1, z1, y=0, n=12):  # from a platform down to a flat end
    out = [(x0, y, z0), (x0 + .18, y, z0 - .01)]
    for i in range(1, n): t = i / n; s = t * t * (3 - 2 * t); out.append((x0 + .18 + (x1 - .5 - x0 - .18) * t, y, z0 - .01 + (z1 + .03 - z0) * (.75 * t + .25 * s)))
    return out + [(x1 - .5, y, z1 + .02), (x1, y, z1)]
def ladder(k, x, y, top, wide, colour, rung, lean=.28, steps=None):
    n = steps or max(3, round(top / .27))
    for s in (-1, 1): k.tube((x - lean, y + s * wide / 2, 0), (x, y + s * wide / 2, top + .75), .022, colour)
    for i in range(1, n + 1): t = i / n * top / (top + .75); k.tube((x - lean * (1 - t), y - wide / 2, i / n * top), (x - lean * (1 - t), y + wide / 2, i / n * top), .016, rung, 8)

def swing(k, basket=False):
    H, W = 2.35, 1.35 if basket else 1.75
    for s in (-1, 1):
        for e in (-1, 1): k.tube((e * .95, s * (W + .28), 0), (0, s * W, H), .048, BLUE if not basket else GREEN, 12); k.disc(e * .95, s * (W + .28), 0, .085, .02, STEEL, 12)
        k.tube((-.42, s * (W + .165), 1.36), (.42, s * (W + .165), 1.36), .026, STEEL, 8)
    k.tube((0, -W - .12, H), (0, W + .12, H), .055, RED if not basket else YELLOW, 14)
    if basket:
        pts = [(math.cos(a) * .55, math.sin(a) * .55, .5) for a in [i * PI / 10 for i in range(21)]]; k.line(pts, .045, RUBBER, 8)
        for i in range(-3, 4): w = math.sqrt(max(0, .55**2 - (i * .15)**2)); d = .09 * (1 - (i / 4)**2); k.line([(i * .15, -w, .5), (i * .15, 0, .5 - d), (i * .15, w, .5)], .011, ROPE, 5); k.line([(-w, i * .15, .5), (0, i * .15, .5 - d), (w, i * .15, .5)], .011, ROPE, 5)
        for s in (-1, 1):
            for e in (-1, 1): k.tube((e * .36, s * .41, .52), (0, s * .62, H - .05), .011, STEEL, 6)
    else:
        for y in (-.82, .82):
            k.box(0, y, .47, .17, .45, .035, RUBBER)
            for e in (-1, 1): k.tube((0, y + e * .2, .48), (0, y + e * .23, H - .05), .009, STEEL, 6); k.box(0, y + e * .23, H - .07, .05, .035, .08, DARK)

def slide(k):
    for y in (-.36, .36):
        for x in (-1.75, -1.05): k.tube((x, y, 0), (x, y, 2.35), .045, GREEN, 12); k.ball((x, y, 2.36), .05, YELLOW)
        k.tube((-1.75, y, 2.1), (-1.05, y, 2.1), .02, STEEL, 8); k.tube((-1.75, y, 1.75), (-1.05, y, 1.75), .02, STEEL, 8)
    k.box(-1.4, 0, 1.42, .78, .74, .05, PALE); ladder(k, -1.78, 0, 1.42, .56, GREEN, STEEL, .5); k.chute(curve(-1.05, 1.44, 1.9, .27), .5, STEEL, YELLOW); k.tube((1.35, 0, 0), (1.35, 0, .27), .04, GREEN)

def multiplay(k):  # two towers with a bridge, a roof, a slide, a pole, a climbing wall and a net
    def tower(x, y, floor, roof, colour):
        for a in (-.55, .55):
            for b in (-.55, .55): k.box(x + a, y + b, (floor + (1.95 if roof else 1.0)) / 2, .1, .1, floor + (1.95 if roof else 1.0), WOOD, None, .015); k.disc(x + a, y + b, 0, .09, .03, STEEL, 10)
        for i in range(8): k.box(x, y - .49 + i * .14, floor, 1.18, .125, .04, PALE)
        for s in (-1, 1): k.box(x, y + s * .5, floor - .08, 1.1, .05, .12, WOOD); k.box(x + s * .5, y, floor - .08, .05, 1.1, .12, WOOD)
        if roof:
            z = floor + 1.93
            for s in (-1, 1): k.plate([(x - .78, y + s * .86, z - .12), (x + .78, y + s * .86, z - .12), (x + .78, y, z + .5), (x - .78, y, z + .5)], .035, colour, (0, s * .55, .83)); k.plate([(x + s * .6, y - .62, z), (x + s * .6, y + .62, z), (x + s * .6, y, z + .42)], .03, YELLOW, (1, 0, 0))
            k.tube((x - .8, y, z + .5), (x + .8, y, z + .5), .03, colour)
    def rail(x0, y0, x1, y1, z, colour):  # a panel of bars
        L = math.hypot(x1 - x0, y1 - y0); k.tube((x0, y0, z + .78), (x1, y1, z + .78), .024, colour); k.tube((x0, y0, z + .12), (x1, y1, z + .12), .02, colour); n = round(L / .13)
        for i in range(1, n): t = i / n; k.tube((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z + .12), (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z + .78), .011, STEEL, 6)
    A, B = (-1.7, 0, 1.5), (1.5, 0, 1.2); tower(*A, True, RED); tower(*B, False, RED)
    n = 13  # the hanging bridge between them
    for i in range(n): t = (i + .5) / n; x = -1.1 + 2.0 * t; z = 1.5 - .3 * t - .13 * 4 * t * (1 - t); k.box(x, 0, z, .135, .82, .035, PALE)
    for s in (-1, 1):
        low = [(-1.15 + 2.1 * i / 8, s * .43, 1.5 - .3 * i / 8 - .13 * 4 * i / 8 * (1 - i / 8)) for i in range(9)]; k.line(low, .012, ROPE, 6); k.line([(x, y, z + .75) for x, y, z in low], .016, ROPE, 6)
        for x, y, z in low[1:-1]: k.tube((x, y, z), (x, y, z + .75), .009, ROPE, 5)
    k.chute([(-1.7, p[1] - .55 - (p[0] + 1), p[2]) for p in curve(-1, 1.52, 1.95, .27)], .5, YELLOW, YELLOW); k.tube((-1.7, -3.0, 0), (-1.7, -3.0, .27), .035, STEEL)
    k.box(-2.18, -.55, 1.5 + .4, .1, .04, .78, YELLOW); k.box(-1.22, -.55, 1.5 + .4, .1, .04, .78, YELLOW)
    rail(-2.25, -.5, -2.25, .5, 1.5, BLUE); k.plate([(-2.2, .55, 1.56), (-1.2, .55, 1.56), (-1.2, .55, 2.2), (-1.45, .55, 2.42), (-1.95, .55, 2.42), (-2.2, .55, 2.2)], .025, BLUE)
    ladder(k, 1.5, 0, 0, .1, WOOD, WOOD) if False else None
    for i in range(5): k.box(2.17 + (4 - i) * .24, 0, (i + 1) * .2, .27, .9, .045, PALE)  # steps up to the lower tower
    for s in (-1, 1): k.plate([(2.02, s * .47, 1.2), (3.27, s * .47, .16), (3.27, s * .47, 0), (3.08, s * .47, 0), (2.02, s * .47, .95)], .045, WOOD); k.line([(2.05, s * .5, 2.1), (3.2, s * .5, 1.05), (3.2, s * .5, .1)], .022, GREEN)
    k.plate([(.98, .6, .05), (2.02, .6, .05), (2.02, .6, 1.2), (.98, .6, 1.2)], .04, GREEN)  # a wall with grips
    for i, (u, v) in enumerate([(.2,.2),(.6,.3),(.35,.5),(.8,.55),(.2,.75),(.55,.85),(.85,.95),(.4,1.0)]): k.ball((.98 + u, .64, v + .05), .05, (RED, YELLOW, BLUE)[i % 3], 8, 5)
    for i in range(6): k.tube((1.0 + i * .2, -.6, 1.15), (1.0 + i * .2, -1.45, .03), .011, ROPE, 6)  # a net on the other side
    for i in range(1, 6): t = i / 6; k.tube((1.0, -.6 - .85 * t, 1.15 - 1.12 * t), (2.0, -.6 - .85 * t, 1.15 - 1.12 * t), .011, ROPE, 6)
    k.box(1.5, -1.47, .04, 1.15, .09, .08, WOOD); k.line([(-2.25, .95, 0), (-2.25, .95, 2.5), (-2.0, .6, 2.6)], .024, STEEL, 10)  # the pole

def seesaw(k):
    k.box(0, 0, .28, .22, .3, .56, GREEN); k.tube((0, -.2, .56), (0, .2, .56), .045, STEEL, 12); t = Matrix.Rotation(.13, 3, 'Y'); at = lambda x, z: t @ Vector((x, 0, z)) + Vector((0, 0, .6)); p = at(0, .03); k.box(*p, 3.1, .14, .1, RED, t)
    for s in (-1, 1): p = at(s * 1.38, .1); k.box(*p, .36, .26, .04, RUBBER, t); a = at(s * 1.08, .08); b = at(s * 1.08, .36); k.tube(a, b, .018, STEEL); k.tube(b + Vector((0, -.17, 0)), b + Vector((0, .17, 0)), .018, RUBBER); k.tube((s * 1.42, 0, 0), (s * 1.42, 0, .12), .14, RUBBER, 14)

def springer(k):
    pts = [(math.cos(a) * .085, math.sin(a) * .085, .03 + a / (2 * PI) * .078) for a in [i * PI / 5 for i in range(46)]]; k.line(pts, .015, RED, 6); k.disc(0, 0, 0, .16, .03, STEEL, 16); k.box(0, 0, .42, .34, .18, .03, STEEL)
    for y in (-.075, .075): k.plate([(-.42, y, .44), (.3, y, .44), (.43, y, .56), (.42, y, .72), (.56, y, .78), (.55, y, .9), (.38, y, 1.0), (.24, y, .95), (.18, y, .72), (-.22, y, .68), (-.4, y, .84), (-.5, y, .78), (-.47, y, .6)], .03, YELLOW)
    k.box(-.06, 0, .7, .34, .26, .04, BLUE); k.tube((.26, -.24, .84), (.26, .24, .84), .016, DARK); k.tube((.12, -.26, .5), (.12, .26, .5), .016, DARK)

def roundabout(k):
    k.disc(0, 0, .07, 1.02, .06, STEEL, 40); k.disc(0, 0, .13, .97, .012, GREEN, 40); k.disc(0, 0, 0, .2, .07, DARK, 16); k.tube((0, 0, .13), (0, 0, .74), .06, RED, 14); k.disc(0, 0, .74, .21, .035, RED, 24)
    for i in range(5): a = i * 2 * PI / 5; c, s = math.cos(a), math.sin(a); k.line([(c * .9, s * .9, .14), (c * .9, s * .9, .82), (c * .45, s * .45, .86), (c * .18, s * .18, .75)], .02, STEEL, 8)

def climber(k):  # a mast with a net around it
    H, R = 3.6, 2.1; k.tube((0, 0, 0), (0, 0, H), .075, STEEL, 16); k.ball((0, 0, H + .03), .11, RED); P = [(math.cos(i * PI / 3), math.sin(i * PI / 3)) for i in range(6)]
    for c, s in P: k.tube((c * R, s * R, .06), (0, 0, H - .1), .014, BLUE, 6); k.disc(c * R, s * R, 0, .09, .08, DARK, 10)
    for j in range(1, 8):
        t = j / 8; z = .06 + (H - .16) * t; r = R * (1 - t); ring = [(c * r, s * r, z) for c, s in P]
        for a, b in zip(ring, ring[1:] + ring[:1]): k.tube(a, b, .011, BLUE, 5)
        if j in (2, 4):
            for p in ring: k.tube(p, (0, 0, z), .011, BLUE, 5)
    for i, (c, s) in enumerate(P):
        d, e = P[(i + 1) % 6]; k.tube(((c + d) / 2 * R, (s + e) / 2 * R, .06), ((c + d) / 2 * R * .25, (s + e) / 2 * R * .25, .06 + (H - .16) * .75), .011, BLUE, 5)

def frame(k):  # a low climbing frame of bars
    for y in (-.6, .6):
        for x, z in ((-1.3, 1.5), (0, 2.1), (1.3, 1.5)): k.tube((x, y, 0), (x, y, z), .04, RED, 12); k.disc(x, y, 0, .08, .02, STEEL, 10)
        k.line([(-1.3, y, 1.5), (0, y, 2.1), (1.3, y, 1.5)], .03, RED)
    for i in range(11): x = -1.3 + i * .26; z = 1.5 + .6 * (1 - abs(x) / 1.3); k.tube((x, -.6, z), (x, .6, z), .018, YELLOW, 8)
    for x in (-1.3, 1.3):
        for i in range(1, 5): k.tube((x, -.6, i * .3), (x, .6, i * .3), .018, YELLOW, 8)
    for i in range(1, 4): k.tube((0, -.6, i * .45), (0, .6, i * .45), .018, YELLOW, 8)

def sandpit(k):
    for s in (-1, 1): k.box(0, s * 1.5, .13, 3.2, .2, .26, WOOD, None, .03); k.box(s * 1.5, 0, .13, .2, 2.8, .26, WOOD, None, .03)
    for x in (-1.5, 1.5):
        for y in (-1.5, 1.5): k.box(x, y, .275, .5, .5, .035, PALE)
    bm = bmesh.new(); n = 14; g = [[bm.verts.new((-1.4 + 2.8 * i / n, -1.4 + 2.8 * j / n, .12 + .035 * math.sin(i * 1.3 + j * .7) * math.sin(j * 1.1 - i * .4) + .1 * math.exp(-((i - 9) ** 2 + (j - 5) ** 2) / 5))) for j in range(n + 1)] for i in range(n + 1)]
    for i in range(n):
        for j in range(n): bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    k.take(bm, Matrix(), SAND, 80)

def beams(k):
    for a, b, z in (((-2.2, -.5), (-.5, .35), .28), ((-.4, .35), (1.1, -.4), .38), ((1.25, -.4), (2.4, .4), .28)):
        u = Vector((b[0] - a[0], b[1] - a[1], 0)); t = Matrix.Rotation(math.atan2(u.y, u.x), 3, 'Z'); k.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, u.length, .16, .12, WOOD, t, .03)
        for q in (a, b): k.tube((q[0], q[1], 0), (q[0], q[1], z + .02), .09, PALE, 12)

def house(k):
    for x in (-.65, .65):
        for y in (-.6, .6): k.box(x, y, .7, .08, .08, 1.4, WOOD)
    k.box(0, 0, .06, 1.4, 1.3, .05, PALE); k.plate([(-.69, .6, .09), (.69, .6, .09), (.69, .6, 1.35), (-.69, .6, 1.35)], .03, BLUE); k.plate([(-.65, -.6, .09), (-.65, .6, .09), (-.65, .6, .62), (-.65, -.6, .62)], .03, GREEN, (1, 0, 0)); k.box(.66, 0, .62, .22, 1.2, .04, PALE); k.plate([(.65, -.6, .09), (.65, .6, .09), (.65, .6, .55), (.65, -.6, .55)], .03, GREEN, (1, 0, 0))
    for s in (-1, 1): k.plate([(-.85, s * .82, 1.28), (.85, s * .82, 1.28), (.85, 0, 1.86), (-.85, 0, 1.86)], .035, RED, (0, s * .58, .82)); k.plate([(s * .64, -.6, 1.36), (s * .64, .6, 1.36), (s * .64, 0, 1.78)], .03, YELLOW, (1, 0, 0))
    k.box(0, .4, .34, 1.1, .28, .035, PALE)

def shed(k):  # a small garden shed of boards with a felt roof
    k.box(0, 0, .05, 1.9, 1.5, .1, DARK)
    for i in range(13):
        x = -.84 + i * .14
        for s in (-1, 1): k.box(x, s * .68, 1.0, .132, .03, 1.82, WOOD, None, .004)
    for i in range(10):
        y = -.63 + i * .14; h = 2.28 - abs(y) * .62
        for s in (-1, 1): k.box(s * .9, y, .1 + h / 2 - .05, .03, .132, h - .1, WOOD, None, .004)
    for s in (-1, 1): k.plate([(-1.02, s * .84, 1.84), (1.02, s * .84, 1.84), (1.02, 0, 2.36), (-1.02, 0, 2.36)], .04, DARK, (0, s * .53, .85))
    k.box(.925, 0, 1.0, .03, .74, 1.74, PALE); k.box(.945, 0, .5, .02, .7, .08, WOOD); k.box(.945, 0, 1.5, .02, .7, .08, WOOD); k.box(.95, .28, 1.02, .03, .03, .12, STEEL)
    k.box(0, .705, 1.35, .7, .03, .5, PALE); k.box(0, .715, 1.35, .6, .03, .4, (.12, .16, .19))

def gardenset(k):  # a table with four chairs
    k.box(0, 0, .72, 1.3, .8, .04, PALE)
    for x in (-.56, .56):
        for y in (-.32, .32): k.box(x, y, .35, .05, .05, .7, WOOD)
    for s in (-1, 1):
        for x in (-.33, .33):
            y = s * .72; k.box(x, y, .44, .42, .42, .035, PALE); k.box(x, y + s * .21, .72, .42, .03, .34, PALE)
            for a in (-.18, .18):
                for b in (-.18, .18): k.box(x + a, y + b, .22, .035, .035, .44, WOOD)

def dryer(k):  # a rotary clothes line
    k.tube((0, 0, 0), (0, 0, 1.95), .022, STEEL, 10); A = [(math.cos(i * PI / 2), math.sin(i * PI / 2)) for i in range(4)]
    for c, s in A: k.tube((0, 0, 1.35), (c * 1.25, s * 1.25, 1.9), .013, STEEL, 6)
    for t in (.4, .6, .8, 1): q = [(c * 1.25 * t, s * 1.25 * t, 1.35 + .55 * t) for c, s in A]; k.line(q + q[:1], .0035, (.6, .62, .6), 4)

def trampoline(k):
    R = 1.35; ring = [(math.cos(i * PI / 12) * R, math.sin(i * PI / 12) * R) for i in range(25)]; k.line([(x, y, .62) for x, y in ring], .045, BLUE, 8); k.disc(0, 0, .6, R - .1, .015, RUBBER, 32)
    for i in range(0, 24, 4): x, y = ring[i]; k.tube((x, y, 0), (x, y, .62), .022, STEEL, 8); k.tube((x * 1.02, y * 1.02, .6), (x * 1.02, y * 1.02, 2.1), .018, DARK, 8)
    k.line([(x * 1.02, y * 1.02, 2.1) for x, y in ring], .012, DARK, 6)

def pump(k):  # a petrol pump on its island: a tall cabinet with a screen, hoses on both sides, posts against cars
    ISLAND, BODY, GLASS = (.36, .36, .35), (.70, .71, .72), (.03, .05, .07)
    k.box(0, 0, .08, 3.4, 1.1, .16, ISLAND, round_=.05); k.box(0, 0, .95, .95, .52, 1.58, BODY, round_=.03); k.box(0, 0, 1.82, 1.05, .6, .2, DARK, round_=.03); k.box(0, 0, .3, 1.0, .56, .3, DARK)
    for s in (-1, 1):
        k.box(0, s * .265, 1.42, .6, .02, .34, GLASS, round_=.004); k.box(0, s * .27, .98, .7, .03, .4, DARK, round_=.006)
        for i, c in enumerate((GREEN, DARK, DARK, GREEN)): x = -.27 + i * .18; k.box(x, s * .31, 1.0, .07, .07, .22, c); k.line([(x, s * .33, .92), (x + .05, s * .47, .55), (x + .12, s * .46, .4), (x + .1, s * .3, .5)], .012, RUBBER, 6)
    for s in (-1, 1): k.tube((s * 1.5, 0, .1), (s * 1.5, 0, 1.0), .06, YELLOW, 12); k.ball((s * 1.5, 0, 1.0), .06, YELLOW, 12, 6)

MAKE = {'pump': pump, 'multiplay': multiplay, 'swing': swing, 'basketswing': lambda k: swing(k, True), 'slide': slide, 'seesaw': seesaw, 'springer': springer, 'roundabout': roundabout, 'climber': climber, 'climbframe': frame, 'sandpit': sandpit, 'beams': beams, 'playhouse': house, 'shed': shed, 'gardenset': gardenset, 'dryer': dryer, 'trampoline': trampoline}

def weld(k):
    seen, P, N, C, I = {}, [], [], [], []
    for i in k.I:
        key = (*(round(c * 2000) for c in k.V[i]), *(round(c * 60) for c in k.N[i]), *k.C[i])
        if key not in seen: seen[key] = len(P); P.append(k.V[i]); N.append(k.N[i]); C.append(k.C[i])
        I.append(seen[key])
    return P, N, C, I
def run(out, picture=None):
    head, blob = [], bytearray(); sc = bpy.context.scene
    for o in list(sc.objects): bpy.data.objects.remove(o)
    for n, (name, make) in enumerate(MAKE.items()):
        k = Kit(); make(k); P, N, C, I = weld(k); assert len(P) < 65536; box = [[round(f(p[a] for p in P), 2) for a in range(3)] for f in (min, max)]; head.append({'name': name, 'at': len(blob), 'v': len(P), 'i': len(I), 'box': box}); print(name, 'triangles', len(I) // 3, 'box', box, flush=True)
        blob += b''.join(struct.pack('<3h', *(round(c * 8192) for c in (p.x, p.z, -p.y))) for p in P); blob += b'\0' * (-len(blob) % 4); blob += b''.join(struct.pack('<4b', *(round(c * 127) for c in (q.x, q.z, -q.y)), 0) for q in N); blob += b''.join(bytes([*(round(255 * c ** .5) for c in q), 255]) for q in C); blob += struct.pack(f'<{len(I)}H', *I); blob += b'\0' * (-len(blob) % 4)
        me = bpy.data.meshes.new(name); me.from_pydata(P, [], [I[i:i + 3] for i in range(0, len(I), 3)]); me.polygons.foreach_set('use_smooth', [True] * (len(I) // 3)); me.use_auto_smooth = True; me.normals_split_custom_set([N[l.vertex_index] for l in me.loops]); a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
        for i, q in enumerate(C): a.data[i].color = (*q, 1)
        M = bpy.data.materials.new(name); M.use_nodes = True; b = next(q for q in M.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); v = M.node_tree.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'c'; M.node_tree.links.new(v.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .5; me.materials.append(M); o = bpy.data.objects.new(name, me); o.location = (n % 4 * 6.4, -(n // 4) * 6.4, 0); sc.collection.objects.link(o)
    h = json.dumps({'models': head}).encode(); h += b' ' * (-len(h) % 4)
    with open(out, 'wb') as f: f.write(struct.pack('<I', len(h)) + h + blob)
    print('wrote', out, len(blob) + len(h) + 4)
    if picture:
        bpy.ops.mesh.primitive_plane_add(size=90, location=(9, -6, 0)); g = bpy.data.materials.new('g'); g.use_nodes = True; next(q for q in g.node_tree.nodes if q.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.2, .22, .2, 1); bpy.context.object.data.materials.append(g)
        s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.5; s.angle = .02; so = bpy.data.objects.new('s', s); so.rotation_euler = (.75, .2, .6); sc.collection.objects.link(so); w = bpy.data.worlds.new('w'); w.use_nodes = True; next(q for q in w.node_tree.nodes if q.type == 'BACKGROUND').inputs[0].default_value = (.55, .7, .95, 1); sc.world = w
        c = bpy.data.cameras.new('c'); c.lens = 34; co = bpy.data.objects.new('c', c); co.location = (9.5, -27, 13.5); co.rotation_euler = (math.radians(58), 0, 0); sc.collection.objects.link(co); sc.camera = co; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 12; sc.render.threads_mode = 'FIXED'; sc.render.threads = 4; sc.render.resolution_x, sc.render.resolution_y = 1500, 900; sc.render.image_settings.file_format = 'JPEG'; sc.render.filepath = picture; bpy.ops.render.render(write_still=True)
