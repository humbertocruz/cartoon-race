"""Modela o cenário do CarToon Racing no Blender e exporta um só glTF.
Rodar: python scenery.py <arquivo .glb>   (pacote bpy)  ou  blender -b -P scenery.py -- <arquivo>
As medidas são as do jogo: x para o lado, y para cima, z na direção da câmera, em metros.
O nome do material diz a cor ao jogo: "ff8800" cor fixa, "tint" sorteada por casa, "glow_4aa8e0" acende à noite.
Cada modelo sai em duas malhas: "casa" (com linha de desenho) e "casa_fino" (detalhes sem linha).
"""
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix

MATS, BUCKETS = {}, {}
B = lambda p: Vector((p[0], -p[2], p[1]))          # jogo -> Blender

def mat(name):
    if name not in MATS:
        m = bpy.data.materials.new(name); m.use_nodes = True
        hexa = 'ffe2a8' if name == 'tint' else '1f9e46' if name.startswith('leaf') else name.split('_')[-1]
        rgb = [(int(hexa[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)]
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*rgb, 1)
        MATS[name] = m
    return MATS[name]

def add(color, verts, faces, line=True, bevel=0):
    bm = bmesh.new(); vs = [bm.verts.new(B(v)) for v in verts]
    for f in faces: bm.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES', profile=0.5)
    verts_, faces_, names = BUCKETS.setdefault(line, ([], [], []))
    bm.verts.index_update(); base = len(verts_)
    verts_.extend(v.co.copy() for v in bm.verts)
    for f in bm.faces: faces_.append([base + v.index for v in f.verts]); names.append(color)
    bm.free()

BOXF = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
def box(color, w, h, d, x, y, z, rx=0, ry=0, rz=0, line=True, bevel=0):
    R = Matrix.Rotation(ry, 3, 'Y') @ Matrix.Rotation(rx, 3, 'X') @ Matrix.Rotation(rz, 3, 'Z')
    v = [R @ Vector((sx * w / 2, sy * h / 2, sz * d / 2)) + Vector((x, y, z)) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    add(color, v, BOXF, line, bevel)

def beam(color, a, b, t, t2=None, line=True):
    a, b = Vector(a), Vector(b); d = b - a; q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    v = [q @ Vector((sx * t / 2, sy * (t2 or t) / 2, sz * d.length / 2)) + (a + b) / 2 for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    add(color, v, BOXF, line)

def cyl(color, r0, r1, h, x, y, z, axis='y', n=12, line=True, turn=0, sx=1, sz=1):
    """r0 na base, r1 no topo, ao longo do eixo pedido."""
    pts = []
    for r, k in ((r0, -h / 2), (r1, h / 2)):
        for i in range(n):
            a = i / n * math.tau + turn; u, v = math.cos(a) * r * sx, math.sin(a) * r * sz
            pts.append({'y': (x + u, y + k, z + v), 'x': (x + k, y + u, z + v), 'z': (x + u, y + v, z + k)}[axis])
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    if r0 > 0: faces.append(tuple(range(n))[::-1])
    faces.append(tuple(range(n, 2 * n)))
    add(color, pts, faces, line)

def prism(color, pts, depth, axis='z', at=(0, 0, 0), line=True):
    """Contorno 2D esticado. axis 'z': pontos (x, y); axis 'x': pontos (z, y)."""
    n = len(pts); v = []
    for k in (-depth / 2, depth / 2):
        for u, h in pts:
            v.append((u + at[0], h + at[1], k + at[2]) if axis == 'z' else (k + at[0], h + at[1], u + at[2]))
    add(color, v, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))], line)

def window(x, y, z, face, w=1.1, h=1.25, shutter=None, flowers=False):
    """face: 'f' frente, 'r' lado direito, 'l' lado esquerdo, 'b' fundos."""
    ry = {'f': 0, 'r': math.pi / 2, 'b': math.pi, 'l': -math.pi / 2}[face]
    R = Matrix.Rotation(ry, 3, 'Y'); O = Vector((x, y, z))
    def b(color, W, H, D, u, v, out, line=False):
        p = O + R @ Vector((u, v, out)); box(color, W, H, D, *p, ry=ry, line=line)
    b('fff6d0', w + .26, h + .26, .1, 0, 0, .02, True)
    b('glow_4aa8e0', w, h, .08, 0, 0, .08)
    b('fff6d0', .08, h, .05, 0, 0, .13); b('fff6d0', w, .08, .05, 0, 0, .13)
    b('fff6d0', w + .46, .14, .3, 0, -h / 2 - .17, .12, True)
    if shutter:
        for s in (-1, 1):
            u = s * (w / 2 + .38)
            b(shutter, .44, h + .14, .09, u, 0, .08, True)
            for k in range(4): b('fff6d0', .34, .05, .04, u, -h / 2 + .2 + k * h / 4, .14)
    if flowers:
        b('8a4a2a', w + .2, .26, .3, 0, -h / 2 - .36, .22, True)
        for i, c in enumerate(['ff4fa8', 'ffd21f', 'ff3347', 'ffffff', 'ff4fa8']):
            u = (i - 2) * w / 4.6
            b('2faa4a', .26, .16, .26, u, -h / 2 - .19, .24); b(c, .14, .14, .14, u, -h / 2 - .08, .27)

def tiles(color, color2, half, eave, ridge, width, rows=7):
    """Telhado de duas águas em fileiras de telha sobrepostas."""
    slope = math.atan2(ridge - eave, half); run = math.hypot(half, ridge - eave) / rows
    for s in (-1, 1):
        for i in range(rows):
            k = (i + .5) / rows
            box(color if i % 2 else color2, width, .14, run + .12, 0, eave + (ridge - eave) * k + .1, s * half * (1 - k), rx=s * slope + s * .05, line=i == 0)
        beam(color2, (-width / 2, eave + .06, s * half), (-width / 2, ridge + .14, 0), .2)
        beam(color2, (width / 2, eave + .06, s * half), (width / 2, ridge + .14, 0), .2)
        box('fff6d0', width + .1, .16, .16, 0, eave - .02, s * (half + .02), line=False)
    cyl(color2, .2, .2, width + .25, 0, ridge + .2, 0, 'x', 8)

def casa():
    box('8f8a99', 7.2, .5, 6.2, 0, .25, 0, bevel=.08)
    box('tint', 7, 2.95, 6, 0, 1.95, 0)
    prism('tint', [(-3, 0), (3, 0), (0, 2.25)], 6.98, 'x', (0, 3.4, 0), line=False)
    for x in (-3.5, 3.5):
        for z in (-3, 3): box('fff6d0', .22, 2.95, .22, x, 1.95, z, line=False)
        box('fff6d0', .14, .16, 6.1, x * 1.005, 3.42, 0, line=False)
    tiles('d8452f', 'b93424', 3.55, 3.35, 5.75, 7.7)
    for x in (-3.52, 3.52):
        cyl('fff6d0', .48, .48, .08, x, 4.25, 0, 'x', 14); cyl('glow_4aa8e0', .36, .36, .12, x * 1.004, 4.25, 0, 'x', 14, False)
    box('a8584a', .8, 2.2, .8, -2.1, 5.4, -1.3); box('8a3f36', 1.0, .2, 1.0, -2.1, 6.55, -1.3)
    for dx in (-.2, .2): cyl('3a3f55', .12, .1, .35, -2.1 + dx, 6.8, -1.3, n=8)
    for i in range(4): box('8a3f36', .3, .12, .03, -2.3 + (i % 2) * .4, 4.9 + i * .3, -.89, line=False)
    # porta com alpendre
    box('fff6d0', 1.5, 2.35, .12, 0, 1.65, 3.04); box('7a3b22', 1.2, 2.15, .12, 0, 1.56, 3.11, line=False)
    for y in (1.0, 1.9): box('96512f', .85, .65, .05, 0, y, 3.19, line=False)
    cyl('ffd21f', .08, .08, .1, .4, 1.5, 3.22, 'z', 8, False)
    box('8f8a99', 2.8, .22, 1.3, 0, .38, 3.65, bevel=.05); box('8f8a99', 2.0, .2, .5, 0, .14, 4.45, bevel=.04)
    for x in (-1.2, 1.2):
        cyl('fff6d0', .11, .11, 2.4, x, 1.65, 4.1, n=8); box('fff6d0', .34, .12, .34, x, 2.88, 4.1, line=False)
    box('d8452f', 3.0, .16, 1.6, 0, 3.08, 3.72, rx=.26); box('fff6d0', 2.9, .14, .12, 0, 2.86, 4.42, line=False)
    box('glow_fff0b0', .22, .28, .14, -.98, 2.2, 3.1, line=False)
    for x in (-2.3, 2.3): window(x, 1.95, 3.02, 'f', shutter='2f8f6a', flowers=True)
    for s, f in ((1, 'r'), (-1, 'l')):
        for z in (-1.4, 1.4): window(s * 3.52, 1.95, z, f, shutter='2f8f6a')
    for x in (-3.0, -1.9, 1.9, 3.0):
        cyl('2faa4a', .34, .2, .5, x, .55, 3.45, n=7, line=False)

def sobrado():
    box('8f8a99', 5.6, .4, 5.6, 0, .2, 0, bevel=.07)
    box('tint', 5.4, 5.9, 5.4, 0, 3.3, 0)
    for y in (3.2, 6.25):
        box('fff6d0', 5.75, .28, 5.75, 0, y, 0, bevel=.05)
    for x in (-2.7, 2.7):
        for z in (-2.7, 2.7):
            for i in range(10): box('fff6d0', .34 if i % 2 else .5, .42, .34 if i % 2 else .5, x, .65 + i * .58, z, line=False)
    for i in range(7):                                   # telhado de quatro águas em degraus
        r = 4.5 * (1 - i / 8)
        cyl('3f5f9a' if i % 2 else '34508a', r, r - .5, .36, 0, 6.55 + i * .34, 0, n=4, turn=math.pi / 4, line=i == 0)
    cyl('ffd21f', .12, 0, .6, 0, 9.1, 0, n=8)
    box('tint', 1.4, 1.1, 1.2, 0, 7.25, 2.2); prism('34508a', [(-.95, 0), (.95, 0), (0, .7)], 1.5, 'z', (0, 7.8, 2.2))
    window(0, 7.25, 2.82, 'f', .7, .65)
    box('fff6d0', 3.4, .18, 1.1, 0, 3.55, 3.2)                       # sacada
    box('3a3f55', 3.4, .1, .1, 0, 4.55, 3.7)
    for i in range(12): box('3a3f55', .07, .9, .07, -1.65 + i * .3, 4.08, 3.7, line=False)
    for x in (-1.65, 1.65):
        box('3a3f55', .08, .1, 1.0, x, 4.55, 3.2, line=False); beam('fff6d0', (x * .9, 2.9, 2.75), (x * .9, 3.45, 3.45), .14, line=False)
    window(0, 4.55, 2.72, 'f', 1.3, 1.9)
    for x in (-1.95, 1.95): window(x, 4.8, 2.72, 'f', .85, 1.25, flowers=True)
    box('fff6d0', 1.4, 2.3, .12, 1.45, 1.55, 2.74); box('7a3b22', 1.1, 2.1, .12, 1.45, 1.45, 2.8, line=False)
    cyl('ffd21f', .07, .07, .1, 1.05, 1.4, 2.9, 'z', 8, False)
    window(-1.0, 1.65, 2.72, 'f', 2.2, 1.55)
    for i in range(8):                                   # toldo listrado
        box('e8413a' if i % 2 else 'fff6d0', .36, .1, 1.2, -2.26 + i * .36, 2.78, 3.22, rx=.36, line=False)
        box('e8413a' if i % 2 else 'fff6d0', .36, .22, .06, -2.26 + i * .36, 2.5, 3.8, line=False)
    for s, f in ((1, 'r'), (-1, 'l')):
        for y in (1.75, 4.8):
            for z in (-1.35, 1.35): window(s * 2.72, y, z, f, .9, 1.2, shutter='34508a')

def celeiro():
    prof = [(-4, 0), (4, 0), (4, 4.4), (2.85, 6.35), (0, 7.4), (-2.85, 6.35), (-4, 4.4)]
    prism('c8322c', prof, 10, 'z')
    roof = [(-4.45, 4.15), (-2.95, 6.5), (0, 7.6), (2.95, 6.5), (4.45, 4.15)]
    for i in range(4):
        (x0, y0), (x1, y1) = roof[i], roof[i + 1]; a = math.atan2(y1 - y0, x1 - x0); n = math.hypot(x1 - x0, y1 - y0)
        box('5a4a5e', n + .1, .22, 10.9, (x0 + x1) / 2, (y0 + y1) / 2, 0, rz=a)
        for k in range(9): box('473a4d', n, .08, .12, (x0 + x1) / 2 - math.sin(a) * .15, (y0 + y1) / 2 + math.cos(a) * .15, -5.2 + k * 1.3, rz=a, line=False)
        for z in (-5.42, 5.42): beam('fff6d0', (x0, y0, z), (x1, y1, z), .22)
    for x in (-4.02, 4.02):
        for k in range(11): box('a82822', .06, 4.3, .1, x, 2.2, -4.8 + k * .96, line=False)
        for z in (-5, 5): box('fff6d0', .26, 4.4, .26, x, 2.2, z)
    for s in (-1, 1):
        z = s * 5.04
        for k in range(9): box('a82822', .08, 4.2, .05, -3.6 + k * .9, 2.15, s * 5.01, line=False)
        box('fff6d0', 3.7, 3.5, .1, 0, 1.75, z); box('a02420', 3.3, 3.2, .14, 0, 1.62, z, line=False)
        box('fff6d0', .14, 3.2, .18, 0, 1.62, z, line=False)
        for x in (-.83, .83):
            for a in (-1, 1): beam('fff6d0', (x - .75, 1.62 - 1.5 * a, z + s * .1), (x + .75, 1.62 + 1.5 * a, z + s * .1), .16, .08, False)
        box('fff6d0', 1.5, 1.5, .1, 0, 5.3, z); box('glow_4aa8e0', 1.2, 1.2, .14, 0, 5.3, z, line=False)
        box('fff6d0', .1, 1.2, .18, 0, 5.3, z, line=False); box('5a4a5e', .3, .2, 1.0, 0, 6.5, z + s * .4)
    cyl('3a3f55', .05, .05, 1.2, 0, 8.2, 3, n=6, line=False); box('2a2238', 1.3, .08, .08, 0, 8.75, 3, line=False)
    prism('2a2238', [(0, 0), (.55, .2), (0, .45)], .06, 'z', (.35, 8.55, 3), line=False)
    cyl('cfd3e0', 1.7, 1.7, 7.4, 6.3, 3.7, -2, n=16)
    for y in (.3, 1.7, 3.1, 4.5, 5.9, 7.3): cyl('8d94ad', 1.78, 1.78, .16, 6.3, y, -2, n=16, line=False)
    for i in range(4):
        r = 1.78 * math.cos(i / 4 * 1.45)
        cyl('8d94ad', r, 1.78 * math.cos((i + 1) / 4 * 1.45), .32, 6.3, 7.56 + i * .32, -2, n=16, line=i == 0)
    for x in (6.0, 6.6): box('3a3f55', .08, 7.2, .08, x, 3.7, -.22, line=False)
    for k in range(14): box('3a3f55', .6, .07, .07, 6.3, .5 + k * .5, -.22, line=False)

def ponte():
    L = 30
    top = lambda k: 1.35 + 4.75 * (1 - (2 * k - 1) ** 2)
    for s in (-1, 1):
        x = s * 8.1
        box('d9d2c4', .55, .55, L, x, .2, 0, bevel=.07); box('e8413a', .3, .26, L, x, 1.35, 0)
        for i in range(12):
            a, b = i / 12, (i + 1) / 12; z0, z1 = (a - .5) * L, (b - .5) * L
            beam('e8413a', (x, top(a), z0), (x, top(b), z1), .46, .36)
            if i:
                beam('e8413a', (x, 1.35, z0), (x, top(a), z0), .2)
                for dz in (0, ):
                    box('b5302b', .1, .5, .7, x + s * .2, top(a), z0 + dz, line=False)
                    for u in (-.2, .2):
                        for v in (-.12, .12): box('fff6d0', .06, .08, .08, x + s * .27, top(a) + v, z0 + u, line=False)
            if 0 < i < 11: beam('c93a34', (x, 1.35, z0 if i < 6 else z1), (x, top(b if i < 6 else a), z1 if i < 6 else z0), .14, line=False)
        for k in range(19): box('fff6d0', .09, .9, .09, x - s * .35, .9, -13.5 + k * 1.5, line=False)
        box('fff6d0', .1, .1, 27, x - s * .35, 1.36, 0, line=False)
        for e in (-1, 1):
            z = e * (L / 2 + .3)
            for k in range(4):
                for j in (-1, 1): box('b9b2a6' if (k + j) % 4 else 'a49d92', 1.5, .56, .74, x, .28 + k * .58, z + j * .38, bevel=.06, line=False)
            box('d9d2c4', 1.8, .3, 1.8, x, 2.45, z, bevel=.08); box('3a3f55', .16, 1.3, .16, x, 3.2, z)
            box('glow_fff0b0', .5, .55, .5, x, 4.0, z); cyl('3a3f55', .5, 0, .35, x, 4.45, z, n=4, turn=math.pi / 4)
    for k in (4, 6, 8):
        z = (k / 12 - .5) * L; y = top(k / 12)
        beam('c93a34', (-8.1, y, z), (8.1, y, z), .22)
    for k in (4, 6): beam('c93a34', (-8.1, top(k / 12), (k / 12 - .5) * L), (8.1, top((k + 2) / 12), ((k + 2) / 12 - .5) * L), .1, line=False)

def viaduto():
    stone, light, dark = 'b8967a', 'e0c4a4', '9c7d66'
    DECK = 9.45
    def span(x0, x1, spring, rise, n):
        cx, rx = (x0 + x1) / 2, (x1 - x0) / 2
        arch = [(cx - rx * math.cos(math.pi * i / n), spring + rise * math.sin(math.pi * i / n)) for i in range(n + 1)]
        prism('c9a98a', arch + [(x1, DECK), (x0, DECK)], 4.4, 'z', line=False)
        for z in (-2.25, 2.25):
            for i in range(n):
                a, b = arch[i], arch[i + 1]
                beam(light if i % 2 else dark, (a[0], a[1], z), (b[0], b[1], z), .2, .7, False)
        box(light, .7, 1.0, 4.7, cx, spring + rise + .15, 0)
    span(-9.1, 9.1, 4.6, 4.3, 18)
    for s in (-1, 1):
        for i in range(12):
            x = s * (10.2 + i * 9.6)
            box(stone, 2.2, 9.45, 4.4, x, 4.72, 0)
            box(dark, 2.8, .9, 5.0, x, .45, 0, bevel=.12); box(light, 2.6, .45, 4.8, x, 4.7 if i == 0 else 5.2, 0)
            for k in range(6): box(dark, .9, .34, .08, x + (.45 if k % 2 else -.45), 1.4 + k * 1.3, 2.22, line=False)
            if i < 11:
                a, b = x + s * 1.1, x + s * 8.5
                span(min(a, b), max(a, b), 5.2, 3.7, 10)
    box('c9a98a', 240, 1.1, 5.0, 0, 10.0, 0); box(light, 240, .3, 5.6, 0, 9.55, 0); box(dark, 240, .35, 3.4, 0, 10.72, 0, line=False)
    for z in (-2.55, 2.55):
        box(light, 240, .18, .34, 0, 11.45, z)
        for k in range(100): box(light, .28, .9, .28, -118.8 + k * 2.4, 10.95, z, line=False)

def wheel(x, y, z, r, color='2a2238'):
    cyl(color, r, r, .26, x, y, z, 'z', 14)
    cyl('cfd3e0', r * .66, r * .66, .3, x, y, z, 'z', 14, False); cyl(color, r * .5, r * .5, .32, x, y, z, 'z', 14, False)
    for i in range(6):
        a = i / 6 * math.tau
        beam('cfd3e0', (x, y, z + .17 * (1 if z > 0 else -1)), (x + math.cos(a) * r * .6, y + math.sin(a) * r * .6, z + .17 * (1 if z > 0 else -1)), .08, line=False)
    cyl('ffd21f', r * .18, r * .18, .42, x, y, z, 'z', 8, False)

def trem():
    # locomotiva, com a frente para -x
    box('2a2238', 6.4, .4, 2.1, 0, 1.05, 0, bevel=.06)
    cyl('ff5a1f', 1.0, 1.0, 3.3, -1.0, 2.25, 0, 'x', 18)
    cyl('2a2238', 1.08, 1.08, .65, -2.85, 2.25, 0, 'x', 18); cyl('ffd21f', .55, .55, .12, -3.2, 2.25, 0, 'x', 14)
    for x in (-2.45, -1.35, -.25, .6): cyl('ffd21f', 1.05, 1.05, .13, x, 2.25, 0, 'x', 18, False)
    cyl('2a2238', .28, .4, 1.0, -2.2, 3.6, 0); cyl('2a2238', .55, .42, .35, -2.2, 4.25, 0); cyl('ffd21f', .57, .57, .09, -2.2, 4.45, 0, line=False)
    cyl('ffd21f', .48, .4, .5, -.7, 3.35, 0); cyl('ffd21f', .4, .12, .22, -.7, 3.71, 0)
    cyl('cfd3e0', .1, .16, .4, .3, 3.4, 0, n=8)
    box('glow_fff0b0', .2, .4, .4, -3.25, 3.0, 0); box('2a2238', .35, .55, .55, -3.05, 3.0, 0)
    box('ff5a1f', 2.3, 2.5, 2.4, 1.85, 2.5, 0, bevel=.1)
    cyl('2a2238', 1.34, 1.34, 2.7, 1.9, 3.75, 0, 'x', 20, sx=.36, sz=.98)
    for z in (-1.22, 1.22):
        box('fff6d0', 1.4, 1.2, .08, 1.9, 3.0, z, line=False); box('glow_4aa8e0', 1.15, .95, .12, 1.9, 3.0, z, line=False)
        box('ffd21f', 2.3, .14, .1, 1.85, 2.1, z, line=False)
    prism('e8413a', [(-4.1, .2), (-2.9, .2), (-2.9, 1.2), (-3.4, 1.2)], 2.0, 'z')
    for i in range(5): beam('fff6d0', (-4.05, .24, -.85 + i * .42), (-3.38, 1.2, -.85 + i * .42), .09, line=False)
    for z in (-1.15, 1.15):
        for x, r in ((-2.4, .5), (-.8, .75), (.95, .75), (2.45, .5)): wheel(x, r + .05, z, r)
        beam('cfd3e0', (-.8, .8, z * 1.22), (.95, .8, z * 1.22), .14)
    # vagão de carvão
    box('2a2238', 3.3, .35, 2.1, 5.0, 1.05, 0); box('ff5a1f', 3.0, 1.4, 2.3, 5.0, 1.9, 0, bevel=.1); box('ffd21f', 3.1, .14, 2.4, 5.0, 2.62, 0, line=False)
    for i in range(14):
        box('3a3f55' if i % 3 else '1c1826', .6, .42, .6, 3.95 + (i % 7) * .35, 2.75 + (i % 2) * .2, -.5 + (i // 7) * .8 + (i % 3) * .1, rx=i * .7, ry=i * 1.3, line=False)
    for x in (4.1, 5.9):
        for z in (-1.15, 1.15): wheel(x, .55, z, .5)
    for i, c in enumerate(['1479ff', 'ffd21f', '18c27a']):
        x = 10.2 + i * 7.5
        box('2a2238', 6.8, .35, 2.1, x, 1.05, 0)
        box(c, 6.8, 2.3, 2.5, x, 2.3, 0, bevel=.14)
        cyl('fff6d0', 1.45, 1.45, 7.0, x, 3.4, 0, 'x', 20, sx=.38, sz=.92)
        box('cfd3e0', 4.5, .22, .9, x, 3.98, 0)
        for z in (-1.27, 1.27):
            box('fff6d0', 6.4, 1.2, .06, x, 2.65, z, line=False)
            for k in range(5): box('glow_4aa8e0', .85, .9, .1, x - 2.4 + k * 1.2, 2.66, z, line=False)
            box('fff6d0', 6.8, .1, .08, x, 1.55, z, line=False)
        for d in (-2.6, -1.6, 1.6, 2.6):
            for z in (-1.1, 1.1): wheel(x + d, .5, z, .45)
        box('3a3f55', .8, .18, .3, x - 3.7, 1.05, 0, line=False)

# ---------- Árvores, moita e cercas ----------
# "leaf_95" é folhagem: o jogo pinta com o verde da hora do dia, clareado ou escurecido pelo número.
def blob(color, x, y, z, rx, ry, rz, seed, sub=2, rough=.16, line=True):
    """Tufo de folhas: icosfera amassada."""
    rnd = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    bm.verts.index_update(); v = []
    for p in bm.verts:
        k = 1 + rnd.uniform(-rough, rough)
        v.append((x + p.co.x * rx * k, y + p.co.z * ry * k, z + p.co.y * rz * k))
    f = [[p.index for p in face.verts] for face in bm.faces]; bm.free()
    add(color, v, f, line)

def leaves(x, y, z, r, seed, n, color):
    """Folhas soltas na borda da copa, para o contorno não ficar liso."""
    rnd = random.Random(seed)
    for i in range(n):
        a, b = rnd.uniform(0, math.tau), rnd.uniform(-.5, 1.1)
        u = Vector((math.cos(a) * math.cos(b), math.sin(b), math.sin(a) * math.cos(b)))
        c = Vector((x, y, z)) + u * r; t = u.orthogonal().normalized() * .2; w = u.cross(t).normalized() * .12
        add(color, [c + t, c + w, c - t, c - w, c + u * .24], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], False)

def limb(a, b, r0, r1, color='8a4a2a', n=7, line=True):
    a, b = Vector(a), Vector(b); q = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
    pts = [c + q @ Vector((math.cos(i / n * math.tau) * r, math.sin(i / n * math.tau) * r, 0)) for c, r in ((a, r0), (b, r1)) for i in range(n)]
    add(color, pts, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))], line)

def carvalho():
    limb((0, 0, 0), (.05, 1.5, 0), .44, .3); limb((.05, 1.5, 0), (-.05, 3.0, 0), .3, .2)
    for a in range(5):
        u = (math.cos(a * 1.26), math.sin(a * 1.26))
        limb((u[0] * .7, .02, u[1] * .7), (u[0] * .16, .6, u[1] * .16), .1, .17, n=5, line=False)
    limb((.05, 1.9, 0), (1.15, 3.2, .2), .18, .09); limb((0, 2.2, 0), (-1.1, 3.35, .15), .16, .08); limb((0, 2.5, 0), (.15, 3.3, .9), .12, .07, line=False)
    for k in (-.12, .1): box('6e3820', .05, .9, .05, k, .95, .37, rz=k, line=False)
    for i, (x, y, z, r, c) in enumerate([(0, 3.9, 0, 1.35, 95), (1.25, 3.45, .25, .95, 80), (-1.25, 3.55, .15, .95, 80), (.15, 3.2, 1.0, .85, 72), (0, 3.35, -1.0, .9, 72),
                                         (.6, 4.6, .2, .9, 115), (-.65, 4.55, -.1, .85, 115), (.05, 5.05, 0, .7, 130), (.9, 3.95, -.55, .8, 95), (-.85, 4.0, .7, .7, 100)]):
        blob(f'leaf_{c}', x, y, z, r, r * .86, r, i + 3)
        if i in (0, 1, 2, 5, 6, 7): leaves(x, y, z, r, i + 40, 6, f'leaf_{c + 12}')

def pinheiro():
    limb((0, 0, 0), (0, 1.9, 0), .34, .2, '7a4428')
    for i, (r, h, y) in enumerate([(1.85, 1.7, 1.25), (1.6, 1.55, 2.2), (1.33, 1.45, 3.1), (1.04, 1.35, 3.95), (.72, 1.3, 4.75)]):
        n = 18; v = []
        for k in range(n):
            a = k / n * math.tau + i * .7; tip = k % 2 == 0; rr = r * (1.1 if tip else .74)
            v.append((math.cos(a) * rr, y - (.22 if tip else 0), math.sin(a) * rr))
        v += [(0, y + h, 0), (0, y + .35, 0)]
        c = 70 + i * 13
        add(f'leaf_{c}', v, [(k, (k + 1) % n, n) for k in range(n)])
        add(f'leaf_{c - 18}', v, [((k + 1) % n, k, n + 1) for k in range(n)], False)

def alamo():
    limb((0, 0, 0), (0, 2.0, 0), .24, .15, 'e8dcc8')
    for y, x in ((.5, .1), (.95, -.12), (1.45, .08)): box('6e6a70', .22, .07, .05, x * .4, y, .2 - y * .04, line=False)
    for i, (x, y, r, h, c) in enumerate([(0, 2.6, 1.0, 1.25, 78), (.12, 3.65, 1.06, 1.35, 95), (-.1, 4.7, .9, 1.25, 110), (.04, 5.65, .62, 1.05, 126)]):
        blob(f'leaf_{c}', x, y, 0, r, h, r, i + 11, rough=.12)
        leaves(x, y, 0, r, i + 60, 5, f'leaf_{c + 12}')

def moita():
    for i, (x, y, z, r, c) in enumerate([(0, .5, 0, .72, 100), (.72, .32, .15, .52, 80), (-.66, .3, .1, .5, 80), (.15, .72, -.1, .48, 120), (-.25, .25, .5, .42, 72)]):
        blob(f'leaf_{c}', x, y, z, r, r * .8, r, i + 21)
        leaves(x, y, z, r, i + 80, 5, f'leaf_{c + 14}')
    for x, y, z in [(.1, 1.12, .25), (-.45, .72, .42), (.66, .66, .52), (-.85, .55, .36), (.28, .6, .72), (-.1, .45, .86), (.95, .5, .2)]:
        for k in range(5):
            a = k / 5 * math.tau
            box('tint', .11, .11, .05, x + math.cos(a) * .09, y + math.sin(a) * .09, z, rz=a, line=False)
        box('ffd21f', .08, .08, .08, x, y, z + .03, line=False)

def cerca():
    rnd = random.Random(5)
    for z in (-5, -2.5, 0, 2.5):
        lean = rnd.uniform(-.04, .04)
        box('tint', .24, 1.25, .24, 0, .62, z, rz=lean, bevel=.03); cyl('tint', .19, 0, .2, -lean * .66, 1.34, z, n=4, turn=math.pi / 4)
        for y in (.45, .95): box('3a3f55', .05, .07, .07, .17, y, z + .08, line=False)
    for y in (.45, .95):
        for i in range(4):
            a, b = rnd.uniform(-.05, .05), rnd.uniform(-.05, .05)
            beam('tint', (.09, y + a, -5 + i * 2.5), (.09, y + b, -2.5 + i * 2.5), .09, .17)

def ripas():
    for z in (-5, 0):
        box('tint', .24, 1.35, .24, 0, .68, z, bevel=.03); blob('tint', 0, 1.45, z, .15, .15, .15, 1, sub=1, rough=0, line=False)
    for y in (.38, .92): box('tint', .08, .13, 10, -.02, y, 0)
    for i in range(22):
        z = -5 + (i + .5) * 10 / 22
        prism('tint', [(z - .11, .1), (z + .11, .1), (z + .11, 1.0), (z, 1.18), (z - .11, 1.0)], .06, 'x', (.07, 0, 0), line=False)

MODELS = dict(carvalho=carvalho, pinheiro=pinheiro, alamo=alamo, moita=moita, cerca=cerca, ripas=ripas, casa=casa, sobrado=sobrado, celeiro=celeiro, ponte=ponte, viaduto=viaduto, trem=trem)

bpy.ops.wm.read_factory_settings(use_empty=True)
for name, make in MODELS.items():
    BUCKETS.clear(); make(); total = 0
    for line, (verts, faces, names) in BUCKETS.items():
        me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
        slots = sorted(set(names))
        for s in slots: me.materials.append(mat(s))
        for p, n in zip(me.polygons, names): p.material_index = slots.index(n)
        o = bpy.data.objects.new(name if line else name + '_fino', me); bpy.context.collection.objects.link(o)
        total += sum(len(f) - 2 for f in faces)
    print(f'{name}: {total} triângulos')
bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format='GLB', export_yup=True, export_texcoords=False, export_normals=False)
