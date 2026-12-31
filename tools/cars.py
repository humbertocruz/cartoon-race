"""Gera os carros do Endurance no Blender e exporta em glTF (.glb).
Rodar: python cars.py [carros] <pasta de saída>   (pacote bpy)  ou  blender -b -P cars.py -- <pasta>
No Blender o carro aponta para +Y; o glTF sai com a frente em -Z, origem no chão, em metros.
"""
import bpy, bmesh, math, sys, os
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = sys.argv[-1]
MATS = {}

def mat(name, color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, emit=None):
    if name not in MATS:
        m = bpy.data.materials.new(name); m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*color, 1)
        b.inputs['Roughness'].default_value = rough
        b.inputs['Metallic'].default_value = metal
        if emit:
            b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1
        MATS[name] = m
    return MATS[name]

def materials():
    MATS.clear()
    mat('paint', (0.55, 0.02, 0.02), 0.25, 0.5); mat('glass', (0.01, 0.015, 0.025), 0.05, 0.6)
    mat('trim', (0.012, 0.012, 0.014), 0.55); mat('tire', (0.006, 0.006, 0.007), 0.85)
    mat('rim', (0.55, 0.57, 0.62), 0.25, 1.0); mat('tail', (0.4, 0.005, 0.005), 0.3, 0, (1, 0.02, 0.01))
    mat('head', (0.8, 0.85, 1), 0.1, 0, (0.8, 0.85, 1)); mat('amber', (0.6, 0.2, 0.01), 0.3, 0, (1, 0.35, 0.02))
    mat('plate', (0.7, 0.68, 0.6), 0.5); mat('stripe', (0.9, 0.85, 0.7), 0.5)

def obj(name, bm, mats, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(MATS[m])
    if smooth: me.shade_smooth()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o

def apply(o, mod):
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=mod.name)

def loft(name, rings, mats, face_mat, crease, level=2):
    """rings: lista de anéis (mesmo número de pontos). face_mat(trecho, lado) -> índice do material."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(rings[0]); cl = bm.edges.layers.float.new('crease_edge')
    for i in range(len(rings) - 1):
        for j in range(n):
            f = bm.faces.new((vs[i][j], vs[i][(j + 1) % n], vs[i + 1][(j + 1) % n], vs[i + 1][j]))
            f.material_index = face_mat(i, j)
    for ring in (vs[0], vs[-1]):
        bm.faces.new(ring if ring is vs[0] else ring[::-1])
    bm.edges.ensure_lookup_table()
    for e in bm.edges:
        a, b = e.verts
        for i, r in enumerate(vs):
            for j in range(n):
                c = crease(i, j, a is r[j] and b is r[(j + 1) % n] or b is r[j] and a is r[(j + 1) % n],
                           i + 1 < len(vs) and (a is r[j] and b is vs[i + 1][j] or b is r[j] and a is vs[i + 1][j]))
                if c: e[cl] = max(e[cl], c)
    o = obj(name, bm, mats)
    s = o.modifiers.new('sub', 'SUBSURF'); s.levels = level; s.render_levels = level
    apply(o, s)
    return o

def mirror_ring(half, y):
    """half: pontos (x,z) do centro de baixo ao centro de cima, lado direito."""
    pts = [(x, y, z) for x, z in half]
    return pts + [(-x, y, z) for x, z in half[-2:0:-1]]

def body(st):
    rings = []
    for y, w, zb, belt, top in st:
        mid = zb + (belt - zb) * 0.55
        rings.append(mirror_ring([(0, zb), (w * .72, zb), (w * .95, zb + .09), (w, mid), (w * .97, belt - .06),
                                  (w * .86, belt + .015), (w * .48, top), (0, top + .012)], y))
    n = len(rings[0]); last = len(rings) - 1
    def crease(i, j, around, along):
        if around and i in (0, last): return 0.55
        if along and j in (5, n - 5): return 0.45   # vinco na linha de cintura
        if along and j in (2, n - 2): return 0.5
        return 0
    def fm(i, j): return 1 if j in (0, 1, n - 1, n - 2) else 0   # parte de baixo sem pintura
    return loft('body', rings, ['paint', 'trim'], fm, crease)

def cabin(st, pillars):
    rings = []
    for y, wb, wt, zb, zt in st:
        h = zt - zb
        rings.append(mirror_ring([(0, zb - .08), (wb, zb - .06), (wb * .985, zb + h * .08), (wt * 1.02, zt - h * .12),
                                  (wt * .86, zt), (0, zt + .025 * min(1, h * 3))], y))
    n = len(rings[0]); seg = len(rings) - 1
    def fm(i, j):
        side = j in (2, n - 3); pillar_edge = j in (3, n - 4); top = j in (4, n - 5)
        if i in pillars: return 0
        if i == 0 or i == seg - 1: return 1 if (side or top) else 0       # para-brisa e vidro traseiro
        return 1 if side else 0                                            # janelas laterais, teto pintado
    def crease(i, j, around, along):
        if along and j in (2, 3, n - 3, n - 4): return 0.35
        if around and i in (1, len(rings) - 2): return 0.3
        return 0
    return loft('cabin', rings, ['paint', 'glass'], fm, crease)

def cylinder(name, r, depth, loc, m, seg=40):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=depth)
    bmesh.ops.rotate(bm, verts=bm.verts, matrix=__import__('mathutils').Matrix.Rotation(math.pi / 2, 3, 'Y'))
    o = obj(name, bm, [m], smooth=False); o.location = loc; return o

def arches(o, axles, R, half):
    for y in axles:
        for s in (-1, 1):
            c = cylinder('cut', R + .065, .9, (s * (half - .34 + .45), y, R), 'trim')
            b = o.modifiers.new('arch', 'BOOLEAN'); b.operation = 'DIFFERENCE'; b.solver = 'EXACT'; b.object = c; b.material_mode = 'TRANSFER'
            apply(o, b); bpy.data.objects.remove(c)

def box(name, size, loc, m, bevel=0.015, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * .45), segments=2, affect='EDGES', profile=0.5)
    o = obj(name, bm, [m], smooth=False); o.location = loc; o.rotation_euler = rot; return o

def lathe(bm, profile, seg, x0=0.0):
    rings = [[bm.verts.new((x0 + x, r * math.cos(a), r * math.sin(a))) for x, r in profile]
             for a in (i / seg * math.tau for i in range(seg))]
    for i in range(seg):
        for j in range(len(profile) - 1):
            bm.faces.new((rings[i][j], rings[i][j + 1], rings[(i + 1) % seg][j + 1], rings[(i + 1) % seg][j]))

def wheel(name, R, width, side, loc):
    """Roda com pneu, aro de cinco raios e disco. A origem fica no eixo, para girar em X."""
    h = width / 2; rr = R * .68; s = side
    bm = bmesh.new()
    lathe(bm, [(-h, rr), (-h, R - .06), (-h + .04, R - .008), (-h + .09, R), (-.012, R), (-.006, R - .018), (.006, R - .018), (.012, R), (h - .09, R), (h - .04, R - .008), (h, R - .06), (h, rr)], 40)
    tire = obj(name, bm, ['tire', 'rim', 'trim'])
    parts = []
    bm = bmesh.new()
    lathe(bm, [(s * (h - .06), rr * .86), (s * (h + .004), rr * .9), (s * (h + .006), rr), (s * (h - .02), rr * 1.01)], 40)
    lathe(bm, [(s * (h - .012), 0.0001), (s * (h - .01), rr * .2), (s * (h - .05), rr * .24)], 20)
    for k in range(5):
        a = k / 5 * math.tau
        u = Vector((0, math.cos(a), math.sin(a))); v = Vector((0, -math.sin(a), math.cos(a)))
        pts = []
        for r, w, x in ((rr * .16, .036, h - .018), (rr * .9, .024, h - .034)):
            for wsign in (-1, 1):
                for dx in (0, -.022):
                    pts.append(bm.verts.new(u * r + v * w * wsign + Vector((s * (x + dx), 0, 0))))
        for q in ((0, 2, 6, 4), (1, 5, 7, 3), (0, 4, 5, 1), (2, 3, 7, 6), (4, 6, 7, 5), (0, 1, 3, 2)):
            bm.faces.new([pts[i] for i in q])
    parts.append(obj(name + '_rim', bm, ['rim'], smooth=False))
    bm = bmesh.new(); lathe(bm, [(s * (h - .09), 0.0001), (s * (h - .085), rr * .9), (s * (h - .12), rr * .98)], 32)
    parts.append(obj(name + '_disc', bm, ['trim']))
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts + [tire]: p.select_set(True)
    bpy.context.view_layer.objects.active = tire
    bpy.ops.object.join()
    tire.location = loc
    return tire

def tube(name, pts, r, m, seg=10):
    """cano reto entre cada par de pontos, com bolinha nas emendas"""
    M = __import__('mathutils').Matrix; bm = bmesh.new()
    for a, b in zip(pts, pts[1:]):
        a, b = Vector(a), Vector(b); d = b - a; n = len(bm.verts)
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length)
        bm.verts.ensure_lookup_table(); vs = bm.verts[n:]
        bmesh.ops.rotate(bm, verts=vs, matrix=d.to_track_quat('Z', 'Y').to_matrix()); bmesh.ops.translate(bm, verts=vs, vec=(a + b) / 2)
    for q in pts: bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=6, radius=r, matrix=M.Translation(q))
    return obj(name, bm, [m])

def ball(name, size, loc, m):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=.5); bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    o = obj(name, bm, [m]); o.location = loc; return o

def stripes(objs, bands, y0, y1):
    """faixas pintadas por cima da lataria e do teto; pulam os vidros"""
    trees = []
    for o in objs:
        bm = bmesh.new(); bm.from_mesh(o.data); trees.append((o, BVHTree.FromBMesh(bm))); bm.free()
    def top(x, y):
        best = None
        for o, t in trees:
            h = t.ray_cast(Vector((x, y, 4)), Vector((0, 0, -1)))
            if h[0] and (best is None or h[0].z > best[0]): best = (h[0].z, o.data.materials[o.data.polygons[h[2]].material_index].name)
        return best
    for x0, x1 in bands:
        bm = bmesh.new(); prev = None; n = int((y1 - y0) / .05)
        for i in range(n + 1):
            y = y0 + (y1 - y0) * i / n; a, m, c = top(x0, y), top((x0 + x1) / 2, y), top(x1, y)
            row = None
            if a and m and c and all(q[1] == 'paint' for q in (a, m, c)): row = [bm.verts.new((x, y, q[0] + .014)) for x, q in ((x0, a), ((x0 + x1) / 2, m), (x1, c))]
            if row and prev and abs(row[1].co.z - prev[1].co.z) < .12:
                for k in (0, 1): bm.faces.new((prev[k], prev[k + 1], row[k + 1], row[k]))
            prev = row
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        for f in bm.faces:
            if f.normal.z < 0: f.normal_flip()
        me = bpy.data.meshes.new('stripe'); bm.to_mesh(me); bm.free(); me.materials.append(MATS['stripe'])
        bpy.context.collection.objects.link(bpy.data.objects.new('stripe', me))

def export(kind):
    path = os.path.join(OUT, kind + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True)
    print(f'{kind}: {os.path.getsize(path) // 1024} KB')

def buggy():
    """gaiola aberta, motor atrás e piloto de capacete"""
    bpy.ops.wm.read_factory_settings(use_empty=True); materials()
    b = body([(-1.25, .50, .52, .78, .82), (-1.1, .62, .42, .88, .90), (-.4, .72, .34, .90, .92), (.4, .72, .34, .88, .90), (1.0, .62, .36, .84, .88), (1.55, .48, .42, .72, .76), (1.8, .36, .48, .62, .64)])
    box('cockpit', (1.0, 1.0, .06), (0, -.2, .925), 'trim', .02)
    for s in (-1, 1):
        for y, R, w, n in ((1.3, .40, .26, 'F'), (-1.28, .50, .40, 'R')):
            wheel(f"wheel_{n}{'LR'[s > 0]}", R, w, s, (s * .92, y, R)); tube('axle', [(s * .4, y, R + .06), (s * .82, y, R)], .05, 'trim')
        tube('cage', [(s * .56, .52, .86), (s * .50, .12, 1.52), (s * .50, -.62, 1.56), (s * .56, -1.2, .86)], .045, 'paint')
        tube('cage_low', [(s * .74, .75, .62), (s * .80, .1, .60), (s * .74, -.75, .62)], .05, 'paint')
        box('fender', (.36, .62, .05), (s * .92, 1.28, .92), 'paint', .025); box('fender_r', (.46, .72, .05), (s * .92, -1.3, 1.12), 'paint', .025)
        tube('stay', [(s * .5, 1.2, .78), (s * .85, 1.28, .90)], .03, 'trim'); tube('stay_r', [(s * .5, -1.1, .84), (s * .85, -1.3, 1.10)], .03, 'trim')
        ball('head', (.26, .14, .26), (s * .36, 1.66, .84), 'head'); ball('headcup', (.30, .2, .30), (s * .36, 1.60, .84), 'trim')
        ball('tail', (.2, .12, .2), (s * .92, -1.64, 1.0), 'tail'); box('tailstay', (.1, .1, .16), (s * .92, -1.6, 1.06), 'trim')
        tube('pipe', [(s * .22, -1.3, .72), (s * .30, -1.62, .74), (s * .34, -1.72, 1.12)], .065, 'rim', 14)
        box('seat', (.40, .14, .55), (s * .27, -.52, 1.12), 'trim', .05)
    tube('bar1', [(-.50, .12, 1.52), (.50, .12, 1.52)], .045, 'paint'); tube('bar2', [(-.50, -.62, 1.56), (.50, -.62, 1.56)], .045, 'paint')
    box('lamp_bar', (.7, .08, .08), (0, .14, 1.63), 'trim')
    box('engine', (.62, .42, .34), (0, -1.36, .74), 'trim', .05); box('fan', (.34, .12, .26), (0, -1.56, .94), 'rim', .05)
    for z in (.66, .76, .86): box('fin', (.5, .03, .035), (0, -1.585, z - .06), 'rim', .008)
    box('plate', (.46, .035, .14), (0, -1.78, .52), 'plate', .008); box('bumper', (.9, .08, .09), (0, -1.72, .52), 'trim', .03); tube('nerf', [(-.5, 1.75, .5), (.5, 1.75, .5)], .05, 'trim')
    # piloto do lado esquerdo
    ball('helmet', (.33, .36, .34), (-.27, -.30, 1.34), 'stripe'); box('visor', (.27, .06, .12), (-.27, -.13, 1.35), 'glass', .03); box('torso', (.38, .24, .34), (-.27, -.32, 1.06), 'tail', .08)
    stripes([b], [(-.14, .14)], .45, 1.7)
    export('buggy')

def car(kind, p):
    bpy.ops.wm.read_factory_settings(use_empty=True); materials()
    b = body(p['body']); cab = cabin(p['cabin'], p.get('pillars', ()))
    R, half = p['R'], p['half']
    bpy.context.view_layer.update()
    bm = bmesh.new(); bm.from_mesh(b.data); tree = BVHTree.FromBMesh(bm)
    def surf(x, z, back=True):   # ponto da lataria visto de trás (ou de frente)
        for dz in (0, -.04, -.08, -.14, .04, -.22):
            hit = tree.ray_cast(Vector((x, -6 if back else 6, z + dz)), Vector((0, 1 if back else -1, 0)))
            if hit[0]: return hit[0].y, z + dz
        raise SystemExit(f'{kind}: sem superfície em x={x} z={z}')
    arches(b, p['axles'], R, half)
    for i, y in enumerate(p['axles']):
        for s, n in ((-1, 'L'), (1, 'R')):
            wheel(f"wheel_{'FR'[i]}{n}", R, p.get('wide', .27) if i else .27, s, (s * (half - .15), y, R))
    tz, hz = p['tail_z'], p['head_z']
    for s in (-1, 1):
        w, h = p['tail']
        for tx in p.get('tail_x', (half * .62,)):
            y, z = surf(s * tx, tz)
            if 'ring' in p: box('ring', (w + .1, .07, h + .1), (s * tx, y - .015, z), p['ring'], p['tail_round'] + .04)
            box('tail', (w, .07, h), (s * tx, y - (.05 if 'panel' in p or 'ring' in p else 0), z), 'tail', p.get('tail_round', .015))
        if p.get('blink', True): y, z = surf(s * half * .62 - s * w * .1, tz - h); box('blink', (w * .6, .05, .035), (s * half * .6, y, z), 'amber', .008)
        y, z = surf(s * half * .6, hz, False); box('head', (.36, .07, .11), (s * half * .6, y, z), 'head')
        y, z = surf(s * .3, p['exhaust_z']); c = cylinder('exhaust', .062, .2, (0, 0, 0), 'rim', 20); c.rotation_euler = (0, 0, math.pi / 2); c.location = (s * p.get('exhaust_x', .45), y - .02, z)
        my, mz = p['mirror']
        box('mirror', (.2, .12, .12), (s * (half + .08), my, mz), 'paint', .04)
        box('stalk', (.18, .05, .035), (s * (half - .03), my, mz - .05), 'trim', .008)
        box('skirt', (.08, p['axles'][0] - p['axles'][1] - 2 * R - .2, .12), (s * (half - .06), (p['axles'][0] + p['axles'][1]) / 2, p['body'][3][2] + .05), 'trim', .03)
    if 'panel' in p:   # painel escuro de ponta a ponta atrás das lanternas
        for i in range(8):
            w = p['panel'] / 8; x = (i - 3.5) * w; y, z = surf(x, tz); box('panel', (w + .02, .07, h + .09), (x, y - .01, z), 'trim', 0)
    y, z = surf(0, tz - .02); box('garnish', (half * .78, .04, p['tail'][1] * .9), (0, y - .002, z), 'trim')
    y, z = surf(0, p['plate_z']); box('plate', (.46, .035, .14), (0, y - .012, z), 'plate', .008)
    y, z = surf(0, p['exhaust_z'] + .04); box('diffuser', (half * 1.5, .12, .14), (0, y + .02, z - .02), 'trim', .04)
    y, z = surf(0, hz - .12, False); box('grille', (half * 1.0, .06, .14), (0, y, z), 'trim', .03)
    for name, size, loc, *rot in p.get('extra', []):
        box(name, size, loc, 'paint' if name.startswith('p_') else 'trim', .025, *rot)
    if 'stripes' in p: stripes([b, cab], p['stripes'], p['body'][0][0] + .06, p['body'][-1][0] - .1)
    bm.free()
    export(kind)

# corpo: (y, meia-largura, z de baixo, z da cintura, z do capô/porta-malas), de trás para a frente
# cabine: (y, meia-largura na base, no teto, z da base, z do teto)
CARS = {
 'sport': dict(
   body=[(-2.22, .86, .42, .84, .88), (-2.05, .97, .30, .92, .95), (-1.4, 1.02, .22, .94, .96), (-.5, .97, .22, .84, .88), (.6, .96, .22, .80, .86), (1.4, 1.0, .22, .85, .87), (2.0, .93, .24, .68, .69), (2.25, .78, .30, .48, .49)],
   cabin=[(-1.55, .80, .72, .90, .93), (-.62, .84, .62, .86, 1.26), (-.15, .85, .63, .84, 1.30), (-.05, .85, .63, .84, 1.30), (.22, .84, .62, .83, 1.28), (1.05, .80, .72, .80, .83)],
   pillars=(2,), R=.37, half=1.02, axles=(1.42, -1.36), tail_z=.73, head_z=.55, plate_z=.52, exhaust_z=.38, tail=(.46, .11), mirror=(.68, .96),
   extra=[('p_wing', (1.95, .34, .06), (0, -2.02, 1.17)), ('wing_l', (.07, .2, .26), (-.66, -1.98, 1.02)), ('wing_r', (.07, .2, .26), (.66, -1.98, 1.02))]),
 'sedan': dict(
   body=[(-2.28, .80, .46, .98, 1.00), (-2.12, .90, .34, 1.03, 1.06), (-1.45, .93, .28, 1.02, 1.05), (-.6, .93, .28, .96, .98), (.6, .93, .28, .93, .96), (1.4, .93, .28, .88, .90), (2.05, .88, .30, .76, .76), (2.3, .76, .38, .62, .62)],
   cabin=[(-1.6, .80, .72, 1.00, 1.04), (-1.0, .83, .66, .98, 1.46), (-.2, .84, .68, .96, 1.52), (-.1, .84, .68, .96, 1.52), (.45, .83, .66, .95, 1.47), (1.3, .80, .72, .92, .95)],
   pillars=(2,), R=.36, half=.93, axles=(1.42, -1.38), tail_z=.86, head_z=.68, plate_z=.66, exhaust_z=.44, tail=(.40, .14), mirror=(.95, 1.08)),
 'hatch': dict(
   body=[(-1.9, .80, .48, 1.00, 1.04), (-1.78, .88, .34, 1.06, 1.09), (-1.2, .91, .29, 1.04, 1.07), (-.4, .90, .28, .97, 1.00), (.5, .90, .28, .93, .96), (1.15, .90, .28, .89, .90), (1.75, .85, .30, .76, .76), (2.0, .73, .38, .62, .62)],
   cabin=[(-1.86, .80, .66, 1.00, 1.08), (-1.6, .82, .64, 1.02, 1.55), (-.5, .83, .67, .98, 1.62), (-.4, .83, .67, .98, 1.62), (.25, .82, .65, .96, 1.56), (1.05, .78, .70, .93, .96)],
   pillars=(2,), R=.35, half=.91, axles=(1.24, -1.18), tail_z=.90, head_z=.68, plate_z=.66, exhaust_z=.45, tail=(.24, .24), mirror=(.72, 1.09),
   extra=[('p_spoiler', (1.3, .24, .06), (0, -1.62, 1.58))]),
 'pickup': dict(
   body=[(-2.5, .93, .55, 1.14, 1.16), (-2.4, .98, .46, 1.18, 1.20), (-1.6, 1.0, .40, 1.16, 1.18), (-.7, 1.0, .40, 1.12, 1.14), (.5, 1.0, .40, 1.09, 1.12), (1.4, 1.0, .40, 1.06, 1.10), (2.1, .96, .42, .94, .96), (2.35, .86, .50, .80, .80)],
   cabin=[(-.55, .88, .80, 1.12, 1.16), (-.42, .90, .76, 1.11, 1.86), (.25, .90, .76, 1.10, 1.92), (.35, .90, .76, 1.10, 1.92), (.8, .89, .74, 1.09, 1.86), (1.45, .86, .78, 1.07, 1.10)],
   pillars=(2,), R=.45, half=1.0, axles=(1.55, -1.55), tail_z=.96, head_z=.82, plate_z=.72, exhaust_z=.55, tail=(.18, .34), mirror=(1.15, 1.26),
   extra=[('rail_l', (.1, 1.75, .14), (-.92, -1.55, 1.24)), ('rail_r', (.1, 1.75, .14), (.92, -1.55, 1.24)), ('gate', (1.86, .1, .14), (0, -2.4, 1.24))]),
 # carros do jogador: desenhos próprios, sem marca
 'muscle': dict(   # capô comprido, traseira curta e ancas largas
   body=[(-2.25, .90, .46, .98, 1.00), (-2.1, 1.0, .34, 1.04, 1.06), (-1.4, 1.06, .26, 1.04, 1.07), (-.5, .96, .26, .93, .96), (.5, .95, .26, .90, .97), (1.45, 1.0, .26, .90, .98), (2.2, .96, .30, .82, .86), (2.42, .88, .38, .74, .75)],
   cabin=[(-1.95, .76, .66, 1.03, 1.06), (-.85, .82, .64, .98, 1.36), (-.45, .83, .65, .95, 1.41), (-.35, .83, .65, .95, 1.41), (-.1, .82, .64, .94, 1.38), (.62, .78, .70, .92, .96)],
   pillars=(2,), R=.40, wide=.38, half=1.05, axles=(1.55, -1.38), tail_z=.84, head_z=.66, plate_z=.60, exhaust_z=.44, exhaust_x=.62, tail=(.14, .20), tail_x=(.36, .56, .76), panel=1.84, blink=False, mirror=(.42, 1.08), stripes=((-.34, -.10), (.10, .34)),
   extra=[('p_lip', (1.8, .22, .07), (0, -2.12, 1.10), (.25, 0, 0)), ('p_scoop', (.62, .7, .15), (0, 1.05, 1.02)), ('scoop_in', (.5, .06, .09), (0, 1.40, 1.03))]),
 'drift': dict(    # cupê quadradão e baixo, asa alta e para-lamas alargados
   body=[(-2.2, .90, .40, .90, .92), (-2.08, .95, .28, .94, .96), (-1.4, .96, .20, .93, .95), (-.5, .95, .20, .87, .89), (.6, .95, .20, .84, .87), (1.4, .96, .20, .80, .83), (2.1, .93, .22, .68, .70), (2.3, .86, .26, .58, .59)],
   cabin=[(-1.5, .80, .72, .92, .95), (-.95, .83, .68, .90, 1.30), (-.3, .84, .69, .87, 1.34), (-.2, .84, .69, .87, 1.34), (.2, .83, .68, .86, 1.31), (.98, .79, .72, .84, .87)],
   pillars=(2,), R=.37, wide=.32, half=1.05, axles=(1.42, -1.36), tail_z=.76, head_z=.56, plate_z=.56, exhaust_z=.36, exhaust_x=.55, tail=(.56, .13), panel=1.80, blink=False, mirror=(.62, .98), stripes=((.30, .62),),
   extra=[('p_wing', (2.05, .36, .05), (0, -2.08, 1.50), (.12, 0, 0)), ('wing_l', (.06, .22, .56), (-.58, -2.0, 1.22)), ('wing_r', (.06, .22, .56), (.58, -2.0, 1.22)), ('plate_l', (.04, .44, .24), (-1.03, -2.08, 1.48)), ('plate_r', (.04, .44, .24), (1.03, -2.08, 1.48)),
          ('vent', (.7, .34, .03), (0, 1.25, .845)), ('lip', (1.8, .3, .05), (0, 2.18, .24))]
         + [(n, (.17, .98, .13), (s * 1.0, y, .80)) for s in (-1, 1) for n, y in (('p_flare_f', 1.42), ('p_flare_r', -1.36))]),
 'coupe': dict(    # motor atrás: teto em gota, tudo redondo
   body=[(-2.08, .74, .44, .72, .76), (-1.9, .92, .32, .88, .92), (-1.3, 1.06, .24, .98, 1.02), (-.5, .97, .24, .90, .94), (.5, .92, .24, .84, .90), (1.3, .96, .24, .84, .84), (1.9, .86, .26, .68, .70), (2.12, .66, .34, .54, .56)],
   cabin=[(-1.82, .60, .46, .88, .93), (-1.05, .76, .58, .94, 1.24), (-.2, .82, .62, .88, 1.42), (-.1, .82, .62, .88, 1.42), (.2, .81, .61, .87, 1.39), (.98, .76, .66, .84, .88)],
   pillars=(2,), R=.38, wide=.36, half=1.03, axles=(1.32, -1.26), tail_z=.72, head_z=.62, plate_z=.50, exhaust_z=.36, exhaust_x=.14, tail=(.30, .19), tail_round=.09, ring='rim', tail_x=(.66,), blink=False, mirror=(.62, 1.02), stripes=((-.10, .10),),
   extra=[('p_duck', (1.25, .30, .06), (0, -1.86, .99), (-.35, 0, 0))] + [('slat', (.8, .035, .03), (0, -1.50 - i * .09, 1.105 - i * .038)) for i in range(3)]),
}
os.makedirs(OUT, exist_ok=True)
ONLY = sys.argv[1:-1]   # python cars.py muscle drift <pasta>: só esses
for kind, params in CARS.items():
    if not ONLY or kind in ONLY: car(kind, params)
if not ONLY or 'buggy' in ONLY: buggy()
