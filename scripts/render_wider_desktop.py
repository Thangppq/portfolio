"""Render a wider desktop composition and its matching camera/depth/mask assets."""
import bpy, json
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT=Path(r'T:\Thangppq Github\my_app\Porfolio')
OUT=ROOT/'assets/jungle-scene/wider-desktop'; OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets/jungle-scene/jungle-pc.blend'))
# Close the side of the distant understory exposed by the wider lens.
backdrop=bpy.data.objects['Forest | distant understory']
mesh=bpy.data.meshes.new('Forest side understory')
mesh.from_pydata([(-5,-8,-1),(-5,8,-1),(-5,8,25),(-5,-8,25)],[],[(0,1,2,3)])
side=bpy.data.objects.new('Forest | side understory',mesh);bpy.context.scene.collection.objects.link(side)
side.data.materials.append(backdrop.data.materials[0])
side.visible_shadow=False;side.visible_diffuse=False;side.visible_glossy=False;side.visible_transmission=False
s=bpy.context.scene; cam=s.camera; screen=bpy.data.objects['SCREEN_INTERACTIVE']
mat=bpy.data.materials.new('Unpowered CRT glass');mat.use_nodes=True
p=mat.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.008,.010,.012,1);p.inputs['Roughness'].default_value=.24;p.inputs['Metallic'].default_value=.25
screen.data.materials.clear();screen.data.materials.append(mat)
prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='OPTIX';prefs.get_devices()
for d in prefs.devices:d.use=d.type=='OPTIX'
s.cycles.device='GPU';s.cycles.use_denoising=True;s.render.use_persistent_data=True
s.render.image_settings.file_format='PNG';s.render.image_settings.color_depth='8'
start=Vector((1.15,-2.18,1.05));start_target=Vector((-.025,-.045,.30));center=Vector((0,-.198,.462))
end=Vector((0,-.198-.362*45/(36*.47),.462))
corners=[Vector((-.181,-.198,.585)),Vector((.181,-.198,.585)),Vector((.181,-.198,.339)),Vector((-.181,-.198,.339))]
def pose(t):
    cam.location=start.lerp(end,t);target=start_target.lerp(center,t)
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=36+(45-36)*t;cam.data.sensor_fit='HORIZONTAL';cam.data.shift_x=-.15*(1-t)
    cam.data.dof.focus_object.location=Vector((0,-.15,.33)).lerp(center,t);cam.data.dof.aperture_fstop=3.5+t*2.5
    bpy.context.view_layer.update()

frames=[]
for i in range(17):
    t=i/16;pose(t)
    s.render.resolution_x,s.render.resolution_y=(1920,1200) if i in (0,16) else (1200,750)
    s.render.resolution_percentage=100;bpy.context.view_layer.update()
    coords=[world_to_camera_view(s,cam,screen.matrix_world@v) for v in corners]
    frames.append([[v.x,1-v.y] for v in coords])
    s.cycles.samples=96 if i in (0,16) else 24;s.cycles.adaptive_threshold=.025 if i in (0,16) else .06
    s.render.filepath=str(OUT/('desktop-dark.png' if i==0 else f'desktop-{i:02d}.png'))
    bpy.ops.render.render(write_still=True);print('WIDER_FRAME',i,flush=True)
(OUT/'camera-metadata.json').write_text(json.dumps({'aspect':1.6,'frames':frames}))

pose(0);s.render.resolution_x,s.render.resolution_y=(1920,1200);s.render.resolution_percentage=60
anchor=world_to_camera_view(s,cam,Vector((0,-.20,.46)))
(OUT/'scene-metadata.json').write_text(json.dumps({'width':1920,'height':1200,'anchor':[anchor.x,1-anchor.y],'near':.7,'far':6.0}))
cam.data.dof.use_dof=False;s.cycles.samples=8;s.view_settings.view_transform='Raw';s.view_settings.look='None';s.view_settings.exposure=0
for ob in s.objects:
    if ob.name.startswith('Air |'):ob.hide_render=True
s.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(0,0,0,1)
s.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=0
mat=bpy.data.materials.new('WEB depth');mat.use_nodes=True;nodes=mat.node_tree.nodes;nodes.clear();links=mat.node_tree.links
output=nodes.new('ShaderNodeOutputMaterial');em=nodes.new('ShaderNodeEmission');em.inputs['Strength'].default_value=1
data=nodes.new('ShaderNodeCameraData');mapping=nodes.new('ShaderNodeMapRange')
mapping.inputs['From Min'].default_value=.7;mapping.inputs['From Max'].default_value=6;mapping.inputs['To Min'].default_value=1;mapping.inputs['To Max'].default_value=0;mapping.clamp=True
links.new(data.outputs['View Z Depth'],mapping.inputs['Value']);links.new(mapping.outputs['Result'],em.inputs['Color']);links.new(em.outputs[0],output.inputs[0])
s.view_layers[0].material_override=mat;s.render.filepath=str(OUT/'desktop-depth.png');bpy.ops.render.render(write_still=True)
s.view_layers[0].material_override=None
masks={}
for key,value in [('black',0),('white',1)]:
    m=bpy.data.materials.new('WEB mask '+key);m.use_nodes=True;n=m.node_tree.nodes;n.clear();e=n.new('ShaderNodeEmission');e.inputs['Color'].default_value=(value,value,value,1);output=n.new('ShaderNodeOutputMaterial');m.node_tree.links.new(e.outputs[0],output.inputs[0]);masks[key]=m
pc_collections={'01_Monitor','02_Desktop','03_Keyboard','04_Mouse','05_Cables'}
for ob in s.objects:
    if ob.type not in {'MESH','FONT','CURVE'}:continue
    ispc=any(c.name in pc_collections for c in ob.users_collection)
    ob.data.materials.clear();ob.data.materials.append(masks['white' if ispc else 'black'])
    if ob.type=='MESH':
        for p in ob.data.polygons:p.material_index=0
s.render.filepath=str(OUT/'desktop-mask.png');bpy.ops.render.render(write_still=True)
print('WIDER_DESKTOP_COMPLETE',flush=True)
