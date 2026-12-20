import bpy, json, math
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
ROOT=Path(r'T:\Thangppq Github\my_app\Porfolio')
OUT=ROOT/'assets/jungle-scene/camera-path';OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets/jungle-scene/jungle-pc.blend'))
s=bpy.context.scene;cam=s.camera;screen=bpy.data.objects['SCREEN_INTERACTIVE']
m=bpy.data.materials.new('Unpowered CRT glass');m.use_nodes=True
p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.008,.010,.012,1);p.inputs['Roughness'].default_value=.24;p.inputs['Metallic'].default_value=.25
screen.data.materials.clear();screen.data.materials.append(m)
prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='OPTIX';prefs.get_devices()
for d in prefs.devices:d.use=d.type=='OPTIX'
s.cycles.device='GPU';s.cycles.use_denoising=True;s.render.use_persistent_data=True
s.render.image_settings.file_format='PNG';s.render.image_settings.color_depth='8'
start=Vector((1.15,-2.18,1.05));start_target=Vector((-.025,-.045,.30));center=Vector((0,-.198,.462))
corners=[Vector((-.181,-.198,.585)),Vector((.181,-.198,.585)),Vector((.181,-.198,.339)),Vector((-.181,-.198,.339))]
meta={}
for mode,res,lens,shift,fraction in [('desktop',(1200,750),36,-.15,.47),('mobile',(650,1040),75,0,.56)]:
    frames=[];end=Vector((0,-.198-.362*45/(36*fraction),.462))
    for i in range(17):
        t=i/16
        cam.location=start.lerp(end,t);target=start_target.lerp(center,t)
        cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=lens+(45-lens)*t;cam.data.sensor_fit='HORIZONTAL';cam.data.shift_x=shift*(1-t)
        cam.data.dof.focus_object.location=Vector((0,-.15,.33)).lerp(center,t);cam.data.dof.aperture_fstop=3.5+t*2.5
        size=(1920,1200) if mode=='desktop' else (1000,1600)
        s.render.resolution_x,s.render.resolution_y=size if i==16 else res;s.render.resolution_percentage=100
        bpy.context.view_layer.update()
        coords=[world_to_camera_view(s,cam,screen.matrix_world@v) for v in corners]
        frames.append([[v.x,1-v.y] for v in coords])
        if i==0:continue
        s.cycles.samples=96 if i==16 else 24;s.cycles.adaptive_threshold=.025 if i==16 else .06
        s.render.filepath=str(OUT/f'{mode}-{i:02d}.png');bpy.ops.render.render(write_still=True)
        print('CAMERA_FRAME',mode,i,flush=True)
    meta[mode]={'aspect':res[0]/res[1],'frames':frames}
(OUT/'metadata.json').write_text(json.dumps(meta))
print('CAMERA_PATH_COMPLETE',flush=True)
