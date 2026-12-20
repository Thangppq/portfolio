"""Render the weathered scene with the established camera path and fresh hit masks."""
import bpy,json
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
ROOT=Path(r'T:\Thangppq Github\my_app\Porfolio');OUT=ROOT/'assets/jungle-scene/weathered';OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets/jungle-scene/jungle-weathered.blend'))
s=bpy.context.scene;cam=s.camera;screen=bpy.data.objects['SCREEN_INTERACTIVE']
prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='OPTIX';prefs.get_devices()
for d in prefs.devices:d.use=d.type=='OPTIX'
s.cycles.device='GPU';s.cycles.use_denoising=True;s.render.use_persistent_data=True
start=Vector((1.4085,-2.6497,1.215));start_target=Vector((-.025,-.045,.30));center=Vector((0,-.198,.462))
corners=[Vector((-.181,-.198,.585)),Vector((.181,-.198,.585)),Vector((.181,-.198,.339)),Vector((-.181,-.198,.339))]
def pose(mode,t):
    lens,shift,fraction=(36,-.13,.47) if mode=='desktop' else (75,0,.56)
    end=Vector((0,-.198-.362*45/(36*fraction),.462));cam.location=start.lerp(end,t);target=start_target.lerp(center,t)
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=lens+(45-lens)*t;cam.data.sensor_fit='HORIZONTAL';cam.data.shift_x=shift*(1-t)
    cam.data.dof.focus_object.location=Vector((0,-.15,.33)).lerp(center,t);cam.data.dof.aperture_fstop=8+t*2;bpy.context.view_layer.update()
meta={};anchors={}
for mode in ['desktop','mobile']:
    frames=[]
    for i in range(17):
        pose(mode,i/16)
        full=(2304,1440) if mode=='desktop' else (1120,1792);small=(1440,900) if mode=='desktop' else (750,1200)
        s.render.resolution_x,s.render.resolution_y=full if i in (0,16) else small;s.render.resolution_percentage=100;bpy.context.view_layer.update()
        coords=[world_to_camera_view(s,cam,screen.matrix_world@v) for v in corners];frames.append([[v.x,1-v.y] for v in coords])
        if i==0:
            a=world_to_camera_view(s,cam,Vector((0,-.20,.46)));anchors[mode]={'width':full[0],'height':full[1],'anchor':[a.x,1-a.y],'near':.7,'far':6}
        s.cycles.samples=144 if i in (0,16) else 40;s.cycles.adaptive_threshold= .017 if i in (0,16) else .035
        s.render.filepath=str(OUT/(f'{mode}-dark.png' if i==0 else f'{mode}-{i:02d}.png'));bpy.ops.render.render(write_still=True);print('WEATHER_FRAME',mode,i,flush=True)
    meta[mode]={'aspect':full[0]/full[1],'frames':frames}
(OUT/'camera-metadata.json').write_text(json.dumps(meta));(OUT/'scene-metadata.json').write_text(json.dumps(anchors))
# Masks include occlusion from the added foreground ferns.
cam.data.dof.use_dof=False;s.cycles.samples=8;s.view_settings.view_transform='Raw';s.view_settings.look='None';s.view_settings.exposure=0
for ob in s.objects:
    if ob.name.startswith('Air |'):ob.hide_render=True
s.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=0
masks={}
for key,value in [('black',0),('white',1)]:
    m=bpy.data.materials.new('WEB mask '+key);m.use_nodes=True;n=m.node_tree.nodes;n.clear();e=n.new('ShaderNodeEmission');e.inputs['Color'].default_value=(value,value,value,1);o=n.new('ShaderNodeOutputMaterial');m.node_tree.links.new(e.outputs[0],o.inputs[0]);masks[key]=m
pc={'01_Monitor','02_Desktop','03_Keyboard','04_Mouse','05_Cables'}
for ob in s.objects:
    if ob.type not in {'MESH','FONT','CURVE'}:continue
    ispc=any(c.name in pc for c in ob.users_collection);ob.data.materials.clear();ob.data.materials.append(masks['white' if ispc else 'black'])
    if ob.type=='MESH':
        for p in ob.data.polygons:p.material_index=0
for mode in ['desktop','mobile']:
    pose(mode,0);s.render.resolution_x,s.render.resolution_y=(1920,1200) if mode=='desktop' else (1000,1600);s.render.resolution_percentage=60;s.render.filepath=str(OUT/f'{mode}-mask.png');bpy.ops.render.render(write_still=True)
print('WEATHER_ALL_COMPLETE',flush=True)
