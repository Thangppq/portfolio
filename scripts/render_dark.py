import bpy
from pathlib import Path
ROOT=Path(r'T:\Thangppq Github\my_app\Porfolio')
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets/jungle-scene/jungle-pc.blend'))
s=bpy.context.scene
screen=bpy.data.objects['SCREEN_INTERACTIVE']
m=bpy.data.materials.new('Unpowered CRT glass'); m.use_nodes=True
p=m.node_tree.nodes.get('Principled BSDF')
p.inputs['Base Color'].default_value=(.008,.010,.012,1)
p.inputs['Roughness'].default_value=.24
p.inputs['Metallic'].default_value=.25
screen.data.materials.clear(); screen.data.materials.append(m)
prefs=bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='OPTIX'; prefs.get_devices()
for d in prefs.devices: d.use=d.type=='OPTIX'
s.cycles.device='GPU'; s.cycles.samples=96; s.cycles.adaptive_threshold=.025
for mode,res,lens,shift in [('desktop',(1920,1200),36,-.15),('mobile',(1000,1600),75,0)]:
    s.camera.data.lens=lens; s.camera.data.sensor_fit='HORIZONTAL'; s.camera.data.shift_x=shift
    s.render.resolution_x,s.render.resolution_y=res; s.render.resolution_percentage=100
    s.render.image_settings.file_format='PNG'; s.render.image_settings.color_depth='8'
    s.render.filepath=str(ROOT/'assets/jungle-scene/web-source'/f'{mode}-dark.png')
    bpy.ops.render.render(write_still=True)
print('DARK_SCREEN_RENDERS_COMPLETE',flush=True)
