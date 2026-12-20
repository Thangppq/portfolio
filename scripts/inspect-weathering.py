import bpy,json
from pathlib import Path
bpy.ops.wm.open_mainfile(filepath=r'T:\Thangppq Github\my_app\Porfolio\assets\jungle-scene\jungle-pc.blend')
s=bpy.context.scene
report={'version':bpy.app.version_string,'materials':[m.name for m in bpy.data.materials], 'ferns':[(o.name,list(o.location),list(o.dimensions)) for o in s.objects if 'Fern' in o.name][:10], 'trees':[(o.name,list(o.location),list(o.dimensions)) for o in s.objects if 'trunk' in o.name][:6], 'camera':s.camera.name}
Path(r'T:\Thangppq Github\my_app\Porfolio\test-results\blender-inspect.json').write_text(json.dumps(report,indent=2))
print('INSPECT_COMPLETE',flush=True)
