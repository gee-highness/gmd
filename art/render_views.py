"""blender -b art/cyborg_chassis_v2.blend --python art/render_views.py -- <out dir>   renders review pictures of the chassis"""
import bpy, math, sys
from mathutils import Vector
out = sys.argv[sys.argv.index('--') + 1]
sc = bpy.context.scene
for n in ('Cube',):
    o = bpy.data.objects.get(n)
    if o: o.hide_render = True
engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in engines else 'BLENDER_EEVEE_NEXT'
sc.render.resolution_x, sc.render.resolution_y = 800, 1000
w = sc.world or bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.32, 0.36, 0.42, 1); bg.inputs['Strength'].default_value = 1.3
if not bpy.data.objects.get('KeyL'):
    l = bpy.data.lights.new('KeyL', 'SUN'); l.energy = 4; o = bpy.data.objects.new('KeyL', l); sc.collection.objects.link(o); o.rotation_euler = (math.radians(55), 0, math.radians(35))
cam = bpy.data.objects['Camera']; cam.hide_render = False; sc.camera = cam; cam.data.type = 'ORTHO'
def shot(name, loc, rot_deg, scale):
    cam.location = loc; cam.rotation_euler = [math.radians(a) for a in rot_deg]; cam.data.ortho_scale = scale
    sc.render.filepath = out + '/' + name + '.png'; bpy.ops.render.render(write_still=True)
# the file is in centimetres under a 0.01-scaled armature; the camera is in metres
shot('front', (0, -4, 0.76), (90, 0, 0), 1.75)
shot('side', (4, 0, 0.76), (90, 0, 90), 1.75)
shot('knee', (0.1, -4, 0.5), (90, 0, 0), 0.3)
shot('kneeside', (4, 0, 0.5), (90, 0, 90), 0.3)
shot('elbow', (0.46, -4, 1.28), (90, 0, 0), 0.3)
shot('shoulder', (0.2, -4, 1.35), (90, 0, 0), 0.45)
shot('waist', (0, -4, 1.18), (90, 0, 0), 0.6)
