"""Build separate FBX layers from the radio site's mapped Rochester data.
Run using Blender: blender -b -P Tools/build_city.py
"""
import json
import math
from pathlib import Path
import bpy

if not bpy.app.background:
    raise RuntimeError("Run this script in Blender background mode only.")

PROJECT = Path(__file__).resolve().parents[1]
REPO = PROJECT.parents[1]
CITY = json.loads((REPO / "downtown-map.json").read_text(encoding="utf-8"))
TERRAIN = json.loads((REPO / "downtown-terrain.json").read_text(encoding="utf-8"))
OUT = PROJECT / "Saved" / "DowntownImport"
OUT.mkdir(parents=True, exist_ok=True)
x0, x1, z0, z1 = TERRAIN["bounds"]
w, h, samples = TERRAIN["width"], TERRAIN["height"], TERRAIN["decimeters"]
assert w >= 2 and h >= 2 and len(samples) == w*h
assert CITY["bounds"] == TERRAIN["bounds"]

def ground(x, z):
    u = max(0, min(w-1, (x-x0)/(x1-x0)*(w-1)))
    v = max(0, min(h-1, (z-z0)/(z1-z0)*(h-1)))
    i, j = min(w-2, int(u)), min(h-2, int(v))
    s, t, k = u-i, v-j, j*w+i
    if s+t <= 1:
        return (samples[k]*(1-s-t)+samples[k+1]*s+samples[k+w]*t)/10
    return (samples[k+w+1]*(s+t-1)+samples[k+w]*(1-s)+samples[k+1]*(1-t))/10

def point(x, z, y):
    # Blender uses Z up. Local map coordinates are east and south, in metres.
    return (x, -z, y)

class Layer:
    def __init__(self, name, color):
        self.name, self.color, self.vertices, self.faces = name, color, [], []
    def face(self, points):
        start = len(self.vertices)
        self.vertices.extend(points)
        self.faces.append(tuple(range(start, start+len(points))))
    def save(self):
        if not self.faces:
            return
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        mat = bpy.data.materials.new(self.name)
        mat.diffuse_color = (*self.color, 1)
        mat.use_nodes = True
        mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (*self.color, 1)
        obj.data.materials.append(mat)
        # World-space planar UVs, tiled every four metres on the dominant plane.
        uv = mesh.uv_layers.new(name="WorldUV")
        for face in mesh.polygons:
            n = face.normal
            axis = max(range(3), key=lambda a: abs(n[a]))
            dims = ((1, 2), (0, 2), (0, 1))[axis]
            for loop_idx in face.loop_indices:
                co = mesh.vertices[mesh.loops[loop_idx].vertex_index].co
                uv.data[loop_idx].uv = (co[dims[0]]/4, co[dims[1]]/4)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.export_scene.fbx(filepath=str(OUT / (self.name+".fbx")),
            use_selection=True, object_types={"MESH"}, use_mesh_modifiers=True,
            use_triangles=True, add_leaf_bones=False, axis_forward="-Y", axis_up="Z")
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(mesh)
        bpy.data.materials.remove(mat)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
land = Layer("Terrain", (.19, .19, .16))
for j in range(h-1):
    for i in range(w-1):
        def grid(ii, jj):
            x = x0+(x1-x0)*ii/(w-1)
            z = z0+(z1-z0)*jj/(h-1)
            return point(x, z, samples[jj*w+ii]/10)
        a, b, c, d = grid(i,j), grid(i+1,j), grid(i,j+1), grid(i+1,j+1)
        land.face([a,c,b]); land.face([b,c,d])
land.save()
buildings = Layer("Buildings", (.38, .31, .25))
for poly, height, kind, name in CITY["buildings"]:
    if len(poly)<3 or height<=0: continue
    cx = sum(p[0] for p in poly)/len(poly)
    cz = sum(p[1] for p in poly)/len(poly)
    top = ground(cx,cz)+height
    roof = [point(x,z,top) for x,z in poly]
    base = [point(x,z,ground(x,z)-.2) for x,z in poly]
    # In Blender's XY plane roofs should have an upward normal.
    area = sum(roof[i][0]*roof[(i+1)%len(roof)][1]-roof[(i+1)%len(roof)][0]*roof[i][1] for i in range(len(roof)))
    if area < 0: roof.reverse(); base.reverse()
    buildings.face(roof)
    for i in range(len(poly)):
        j = (i+1)%len(poly)
        buildings.face([base[i], base[j], roof[j], roof[i]])
buildings.save()

roads = Layer("Roads", (.09, .10, .11))
walks = Layer("Walkways", (.40, .39, .36))
foot = {"footway","path","pedestrian","steps","cycleway"}
for kind, width, pts, bridge in CITY["roads"]:
    layer = walks if kind in foot else roads
    for a,b in zip(pts,pts[1:]):
        ax,az = a[:2]; bx,bz = b[:2]
        dx,dz = bx-ax,bz-az
        length = math.hypot(dx,dz)
        if length < .05 or length > 1000: continue
        nx,nz = -dz/length*width/2, dx/length*width/2
        count = max(1, math.ceil(length/4))
        for i in range(count):
            ring=[]
            for t,side in ((i/count,1),(i/count,-1),((i+1)/count,-1),((i+1)/count,1)):
                x,z = ax+dx*t+nx*side,az+dz*t+nz*side
                ring.append(point(x,z,ground(x,z)+(.20 if kind in foot else .14)))
            layer.face(list(reversed(ring)))
roads.save(); walks.save()

for kind, color, offset in (("green",(.16,.24,.10),.08),("parking",(.15,.15,.15),.09),("water",(.09,.23,.28),.10)):
    layer=Layer(kind.title(),color)
    for area,poly in CITY["areas"]:
        if area != kind or len(poly)<3: continue
        ring=[point(x,z,ground(x,z)+offset) for x,z in poly]
        area2=sum(ring[i][0]*ring[(i+1)%len(ring)][1]-ring[(i+1)%len(ring)][0]*ring[i][1] for i in range(len(ring)))
        if area2<0: ring.reverse()
        layer.face(ring)
    layer.save()
print("Downtown FBX layers written to", OUT)
