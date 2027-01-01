"""Exporta el entrenador HD a GLB para el render en tiempo real. No escribe el .blend.

blender -b --factory-startup David_AO_HD.blend --python exportar.py -- salida.glb
"""
import sys
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from mathutils import Vector

salida = sys.argv[sys.argv.index("--") + 1]
s = bpy.context.scene
rig = bpy.data.objects["David"]
rig.animation_data_clear()
rig.data.pose_position = "REST"
bpy.context.view_layer.update()
visibles = [o for o in s.objects if o.visible_get() and not o.hide_render and o.type in ("MESH", "CURVES")]
print("visibles", [o.name for o in visibles])
cuerpo = bpy.data.objects["David   /   Anatomía"]
piel = np.empty(len(cuerpo.data.vertices) * 3, np.float32)
cuerpo.data.vertices.foreach_get("co", piel)
piel = piel.reshape(-1, 3)
arbol = BVHTree.FromPolygons([v.co for v in cuerpo.data.vertices], [p.vertices for p in cuerpo.data.polygons])
CRANEO = np.array([0, -.045, 1.705])
azar = np.random.default_rng(7)


def norma(a):
    return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)


def leer(o):
    pos = np.empty(len(o.data.points) * 3, np.float32)
    o.data.points.foreach_get("position", pos)
    m = np.array(o.matrix_world)
    pos = pos.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
    radio = np.array([a.value for a in o.data.attributes["radius"].data], np.float32)
    ini = np.array([c.first_point_index for c in o.data.curves])
    largo = np.array([c.points_length for c in o.data.curves])
    return pos, radio, ini, largo


def relleno(casco, fuentes, cuantos):
    """Mechones extra que nacen del casco y copian la caída del pelo más cercano: cierran los claros."""
    m = np.array(casco.matrix_world)
    co = np.array([v.co for v in casco.data.vertices]) @ m[:3, :3].T + m[:3, 3]
    tri = [(p.vertices[0], p.vertices[k], p.vertices[k + 1]) for p in casco.data.polygons for k in range(1, len(p.vertices) - 1)]
    tri = np.array(tri)
    a, b, c = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]
    nor = np.cross(b - a, c - a)
    area = np.linalg.norm(nor, axis=1)
    centro = (a + b + c) / 3
    area[((nor / (area[:, None] + 1e-12)) * norma(centro - CRANEO)).sum(1) < .15] = 0
    k = azar.choice(len(tri), cuantos, p=area / area.sum())
    u, v = azar.random((2, cuantos)); g = u + v > 1; u[g], v[g] = 1 - u[g], 1 - v[g]
    raiz = a[k] + (b[k] - a[k]) * u[:, None] + (c[k] - a[k]) * v[:, None]
    pos, ini, largo = [], [], []
    for o in fuentes:
        p, _, i, l = leer(o)
        i = i + sum(map(len, pos)); pos.append(p); ini.append(i); largo.append(l)
    pos, ini, largo = map(np.concatenate, (pos, ini, largo))
    kd = KDTree(len(ini))
    for j, i in enumerate(ini):
        kd.insert(pos[i], j)
    kd.balance()
    S, s0, L = [], [], []
    n = 0
    for q in raiz:
        cerca = kd.find_n(q.tolist(), 6)
        j = cerca[azar.integers(len(cerca))][1]
        f = pos[ini[j]: ini[j] + largo[j]]
        # Pelo tumbado sobre el casco: se quita lo que se hunde hacia dentro.
        d = (f - f[0]) * azar.uniform(.35, .7)
        fuera = norma(q - CRANEO)
        d = d - fuera * np.minimum(0, d @ fuera)[:, None] * .95 + fuera * .003
        S.append(q + d); s0.append(n); L.append(len(d)); n += len(d)
    S = np.concatenate(S)
    return S.astype(np.float32), np.full(len(S), .00011, np.float32), np.array(s0), np.array(L)


def mechones(o, conservar, ancho, puntos, volumen, claro, datos=None):
    """Cada pelo es una cinta que mira hacia fuera; la normal sigue el volumen del peinado y no el pelo suelto,
    para que la melena reciba la luz como una masa suave en lugar de como ruido."""
    pos, radio, ini, largo = datos or leer(o)
    n = len(ini)
    elegidos = azar.permutation(n)[: int(n * conservar)]
    V, N, C, F = [], [], [], []
    base = 0
    for k in elegidos:
        t = np.linspace(0, largo[k] - 1, min(puntos, largo[k]))
        i = np.minimum(t.astype(int), largo[k] - 2)
        f = (t - i)[:, None]
        p = pos[ini[k] + i] * (1 - f) + pos[ini[k] + i + 1] * f
        q = len(p)
        u = np.linspace(0, 1, q)
        r = np.maximum(radio[ini[k]: ini[k] + largo[k]].max(), .00003) * ancho * np.minimum(1, (1 - u) * 1.9 + .12)
        eje = norma(np.gradient(p, axis=0))
        if volumen:
            fuera = norma(p - CRANEO)
        else:
            _, nor, _, _ = arbol.find_nearest(p[0].tolist())
            fuera = np.repeat(np.array(nor)[None], q, 0)
        lado = norma(np.cross(eje, fuera))
        plano = norma(fuera - (fuera * eje).sum(1, keepdims=True) * eje)
        giro = azar.normal(0, .22)
        nor = norma(fuera * .55 + plano * .45 + lado * giro)
        tono = claro * np.exp(azar.normal(0, .28)) * (.42 + .75 * u)
        cal = 1 + azar.normal(0, .07)
        col = np.stack([tono * cal, tono, tono / cal, np.ones(q)], 1)
        for sg in (-1, 1):
            V.append(p + lado * (r * sg)[:, None]); N.append(norma(nor + lado * sg * .35)); C.append(col)
        for h in range(q - 1):
            F.append((base + h, base + q + h, base + q + h + 1, base + h + 1))
        base += 2 * q
    V, N, C = map(np.concatenate, (V, N, C))
    nombre = o.name.split("/")[0].strip() + " " + o.name.split("/")[-1].strip() + " mechones" + (" relleno" if datos else "")
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(V, [], F)
    me.materials.append(o.data.materials[0])
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices(N.tolist())
    a = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", C.astype(np.float32).ravel())
    me.color_attributes.active_color = a
    ob = bpy.data.objects.new(nombre, me)
    s.collection.objects.link(ob)
    ob.vertex_groups.new(name="mixamorig:Head").add(list(range(len(V))), 1, "REPLACE")
    ob.parent = rig
    ob.modifiers.new("Armature", "ARMATURE").object = rig
    print(o.name, n, "->", len(elegidos), "caras", len(F))
    return ob


def tono_piel():
    """El original multiplica la textura al 69 % por el color de vértice; aquí queda ya resuelto,
    con la sombra de la barba y del nacimiento del pelo pintada bajo los pelos."""
    c = cuerpo.data.color_attributes["Color"]
    a = np.empty(len(c.data) * 4, np.float32)
    c.data.foreach_get("color", a)
    a = a.reshape(-1, 4)
    a[:, :3] = .31 + .69 * a[:, :3]
    for nombre, cerca, tope, color in (("Barba   /   Microdetalle", .0062, 95, (.2, .135, .105)), ("Pelo   /   Laterales", .006, 45, (.12, .075, .055)), ("Pelo   /   Volumen", .006, 60, (.12, .075, .055))):
        pos, _, ini, _ = leer(bpy.data.objects[nombre])
        kd = KDTree(len(ini))
        for k, j in enumerate(ini):
            kd.insert(pos[j], k)
        kd.balance()
        for v in np.nonzero(piel[:, 2] > 1.5)[0]:
            d = min(1, len(kd.find_range(piel[v], cerca)) / tope)
            if d:
                a[v, :3] *= 1 - d * .8 + d * .8 * np.array(color) * 1.25
    cuerpo.data.color_attributes.remove(c)
    c = cuerpo.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    c.data.foreach_set("color", a.ravel())
    cuerpo.data.color_attributes.active_color = c


tono_piel()
exportar = [rig]
casco = bpy.data.objects["Pelo   /   Degradado"]
pelos = [bpy.data.objects["Pelo   /   Volumen"], bpy.data.objects["Pelo   /   Laterales"]]
exportar.append(mechones(pelos[0], 1, 2.4, 6, True, 1.0, relleno(casco, pelos, 15000)))
# El casco se hunde un poco para que solo se vea como fondo oscuro entre mechones.
for v in casco.data.vertices:
    v.co -= (v.co - Vector(CRANEO.tolist())).normalized() * .003
for o in visibles:
    if o.type == "CURVES":
        if "Barba" in o.name:
            m = (o, .8, 1.5, 3, False, 1)
        elif "Cejas" in o.name:
            m = (o, 1, 1.5, 4, False, .8)
        elif "Laterales" in o.name:
            m = (o, .9, 2.1, 4, True, .9)
        else:
            m = (o, .62, 2.6, 7, True, 1.15)
        exportar.append(mechones(*m))
        continue
    for mod in list(o.modifiers):
        if mod.type == "SUBSURF":
            if "Anatom" in o.name:
                o.modifiers.remove(mod)
            else:
                mod.levels = 1
    # La armadura debe ser el último modificador para exportar la malla en reposo.
    exportar.append(o)
bpy.ops.object.select_all(action="DESELECT")
for o in exportar:
    o.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(
    filepath=salida, use_selection=True, export_format="GLB", export_apply=True, export_animations=False,
    export_skins=True, export_yup=True, export_image_format="JPEG", export_jpeg_quality=92,
    export_vertex_color="ACTIVE", export_all_vertex_colors=True, export_rest_position_armature=True,
)
print("EXPORTADO", salida)
