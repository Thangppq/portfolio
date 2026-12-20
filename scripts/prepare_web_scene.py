"""Render the saved Blender scene, matching depth and interaction masks for the web."""
import bpy, json, math
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
ROOT=Path(r'T:\Thangppq Github\my_app\Porfolio')
OUT=ROOT/'public'/'scene'; OUT.mkdir(parents=True,exist_ok=True)
SOURCE=ROOT/'assets'/'jungle-scene'/'jungle-pc.blend'
meta={}
for mode,res,lens,shift in [('desktop',(1920,1200),36,-.15),('mobile',(1000,1600),75,0)]:
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE)); s=bpy.context.scene; cam=s.camera
    cam.data.lens=lens; cam.data.sensor_fit='HORIZONTAL'; cam.data.shift_x=shift
    s.render.resolution_x,s.render.resolution_y=res; s.render.resolution_percentage=100
    s.cycles.samples=96; s.cycles.adaptive_threshold=.025
    prefs=bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type='OPTIX'; prefs.get_devices()
    for d in prefs.devices: d.use=d.type=='OPTIX'
    s.cycles.device='GPU'; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_depth='8'
    s.render.filepath=str(OUT/(mode+'-color.png')); bpy.ops.render.render(write_still=True)
    coords=world_to_camera_view(s,cam,Vector((0,-.20,.46)))
    meta[mode]={'width':res[0],'height':res[1],'anchor':[coords.x,1-coords.y],'near':.7,'far':6.0}
    # Color, depth and hit masks share exactly the same camera and framing.
    cam.data.dof.use_dof=False; s.cycles.samples=8
    s.view_settings.view_transform='Raw'; s.view_settings.look='None'; s.view_settings.exposure=0
    for o in s.objects:
        if o.name.startswith('Air |'): o.hide_render=True
    s.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(0,0,0,1)
    s.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=0
    mat=bpy.data.materials.new('WEB depth'); mat.use_nodes=True; nodes=mat.node_tree.nodes; nodes.clear(); links=mat.node_tree.links
    out=nodes.new('ShaderNodeOutputMaterial'); em=nodes.new('ShaderNodeEmission'); em.inputs['Strength'].default_value=1
    data=nodes.new('ShaderNodeCameraData'); mapping=nodes.new('ShaderNodeMapRange')
    mapping.inputs['From Min'].default_value=.7; mapping.inputs['From Max'].default_value=6; mapping.inputs['To Min'].default_value=1; mapping.inputs['To Max'].default_value=0; mapping.clamp=True
    links.new(data.outputs['View Z Depth'],mapping.inputs['Value']); links.new(mapping.outputs['Result'],em.inputs['Color']); links.new(em.outputs[0],out.inputs[0])
    s.view_layers[0].material_override=mat
    s.render.resolution_percentage=60; s.render.filepath=str(OUT/(mode+'-depth.png')); bpy.ops.render.render(write_still=True)
    s.view_layers[0].material_override=None
    masks={}
    for key,value in [('black',0),('white',1)]:
        m=bpy.data.materials.new('WEB mask '+key); m.use_nodes=True; n=m.node_tree.nodes; n.clear(); e=n.new('ShaderNodeEmission'); e.inputs['Color'].default_value=(value,value,value,1); output=n.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(e.outputs[0],output.inputs[0]); masks[key]=m
    pc_collections={'01_Monitor','02_Desktop','03_Keyboard','04_Mouse','05_Cables'}
    for ob in s.objects:
        if ob.type not in {'MESH','FONT','CURVE'}: continue
        ispc=any(c.name in pc_collections for c in ob.users_collection)
        # Preserve occlusion by plants and damage geometry in front of the computer.
        ob.data.materials.clear(); ob.data.materials.append(masks['white' if ispc else 'black'])
        if ob.type=='MESH':
            for p in ob.data.polygons: p.material_index=0
    s.render.filepath=str(OUT/(mode+'-mask.png')); bpy.ops.render.render(write_still=True)
    print('WEB_SCENE_READY',mode,flush=True)
(OUT/'metadata.json').write_text(json.dumps(meta,indent=2))
