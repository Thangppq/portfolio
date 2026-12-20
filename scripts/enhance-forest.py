"""Original Blender material/depth pass; preserve the existing camera geometry."""
import bpy, math, random
from pathlib import Path
from mathutils import Vector
ROOT=Path(r'T:\Thangppq Github\my_app\Porfolio')
OUT=ROOT/'assets/jungle-scene/weathered'; OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets/jungle-scene/jungle-pc.blend'))
s=bpy.context.scene
# Close the side opening revealed by the established wider desktop camera.
back=bpy.data.objects['Forest | distant understory']
me=bpy.data.meshes.new('Forest side understory');me.from_pydata([(-5,-8,-1),(-5,8,-1),(-5,8,25),(-5,-8,25)],[],[(0,1,2,3)])
ob=bpy.data.objects.new('Forest | side understory',me);s.collection.objects.link(ob);me.materials.append(back.data.materials[0])
for prop in ['visible_shadow','visible_diffuse','visible_glossy','visible_transmission']:setattr(ob,prop,False)
for name in ['ABS | warm limestone','ABS | lower shell','PBT | ivory keycaps','PBT | graphite keys']:
    m=bpy.data.materials[name];n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF')
    old=p.inputs['Base Color'].links[0].from_socket if p.inputs['Base Color'].is_linked else None
    coord=n.new('ShaderNodeTexCoord')
    coarse=n.new('ShaderNodeTexNoise');coarse.inputs['Scale'].default_value=26;coarse.inputs['Detail'].default_value=5;coarse.inputs['Roughness'].default_value=.78;l.new(coord.outputs['Object'],coarse.inputs['Vector'])
    ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.40;ramp.color_ramp.elements[0].color=(0,0,0,1);ramp.color_ramp.elements[1].position=.65
    amount=.82 if name.startswith('ABS') else .45;ramp.color_ramp.elements[1].color=(amount,amount,amount,1);l.new(coarse.outputs['Fac'],ramp.inputs[0])
    stain=n.new('ShaderNodeMixRGB');stain.blend_type='MIX';stain.label='Water stains and embedded soil';stain.inputs[2].default_value=(.045,.031,.012,1)
    if old:l.new(old,stain.inputs[1])
    else:stain.inputs[1].default_value=p.inputs['Base Color'].default_value
    # World-space pockets accumulate at different places across the whole PC,
    # rather than resetting the same noise coverage on every plastic part.
    geo=n.new('ShaderNodeNewGeometry')
    pockets=[]
    for center,radius in [((.20,-.10,.53),(.20,.36,.28)),((-.22,-.23,.055),(.17,.18,.09)),((.26,.02,.27),(.11,.30,.16))]:
        delta=n.new('ShaderNodeVectorMath');delta.operation='SUBTRACT';l.new(geo.outputs['Position'],delta.inputs[0]);delta.inputs[1].default_value=center
        scale=n.new('ShaderNodeVectorMath');scale.operation='MULTIPLY';l.new(delta.outputs['Vector'],scale.inputs[0]);scale.inputs[1].default_value=tuple(1/r for r in radius)
        length=n.new('ShaderNodeVectorMath');length.operation='LENGTH';l.new(scale.outputs['Vector'],length.inputs[0])
        falloff=n.new('ShaderNodeMapRange');falloff.interpolation_type='SMOOTHERSTEP';falloff.inputs['From Min'].default_value=.15;falloff.inputs['From Max'].default_value=1.4;falloff.inputs['To Min'].default_value=1;falloff.inputs['To Max'].default_value=0;l.new(length.outputs['Value'],falloff.inputs['Value']);pockets.append(falloff.outputs['Result'])
    field=pockets[0]
    for pocket in pockets[1:]:
        maximum=n.new('ShaderNodeMath');maximum.operation='MAXIMUM';l.new(field,maximum.inputs[0]);l.new(pocket,maximum.inputs[1]);field=maximum.outputs[0]
    coverage=n.new('ShaderNodeMath');coverage.operation='MULTIPLY_ADD';l.new(field,coverage.inputs[0]);coverage.inputs[1].default_value=.78;coverage.inputs[2].default_value=.24
    patch=n.new('ShaderNodeMath');patch.operation='MULTIPLY';l.new(coverage.outputs[0],patch.inputs[0]);l.new(ramp.outputs[0],patch.inputs[1])
    # Rain runoff streaks are narrow horizontally and long vertically.
    stretch=n.new('ShaderNodeVectorMath');stretch.operation='MULTIPLY';stretch.inputs[1].default_value=(65,65,3);l.new(geo.outputs['Position'],stretch.inputs[0])
    runoff=n.new('ShaderNodeTexNoise');runoff.inputs['Scale'].default_value=1;runoff.inputs['Detail'].default_value=2;l.new(stretch.outputs[0],runoff.inputs['Vector'])
    streak=n.new('ShaderNodeMath');streak.operation='MULTIPLY';l.new(runoff.outputs['Fac'],streak.inputs[0]);l.new(pockets[0],streak.inputs[1])
    blend=n.new('ShaderNodeMath');blend.operation='MULTIPLY_ADD';l.new(streak.outputs[0],blend.inputs[0]);blend.inputs[1].default_value=.28;l.new(patch.outputs[0],blend.inputs[2]);l.new(blend.outputs[0],stain.inputs[0])
    fine=n.new('ShaderNodeTexNoise');fine.inputs['Scale'].default_value=340;fine.inputs['Detail'].default_value=3;l.new(coord.outputs['Object'],fine.inputs['Vector'])
    pits=n.new('ShaderNodeBump');pits.inputs['Strength'].default_value=.24;pits.inputs['Distance'].default_value=.00075;l.new(fine.outputs['Fac'],pits.inputs['Height']);l.new(pits.outputs['Normal'],p.inputs['Normal'])
    p.inputs['Roughness'].default_value=.84
    # Restrict lichen to mottled upward-facing surfaces; keep the glass untouched.
    geo=n.new('ShaderNodeNewGeometry');xyz=n.new('ShaderNodeSeparateXYZ');l.new(geo.outputs['Normal'],xyz.inputs[0])
    top=n.new('ShaderNodeMath');top.operation='MAXIMUM';top.inputs[1].default_value=0;l.new(xyz.outputs['Z'],top.inputs[0])
    growth=n.new('ShaderNodeMath');growth.operation='MULTIPLY';l.new(top.outputs[0],growth.inputs[0]);l.new(patch.outputs[0],growth.inputs[1])
    moss=n.new('ShaderNodeMixRGB');moss.inputs[2].default_value=(.055,.095,.016,1);l.new(growth.outputs[0],moss.inputs[0]);l.new(stain.outputs[0],moss.inputs[1]);l.new(moss.outputs[0],p.inputs['Base Color'])
# A thick runner climbs the wet right side, hooks over the top, and branches.
random.seed(314)
def tendril(name,points,radius,mat):
    curve=bpy.data.curves.new(name,'CURVE');curve.dimensions='3D';curve.resolution_u=10;curve.bevel_depth=radius;curve.bevel_resolution=3
    spline=curve.splines.new('BEZIER');spline.bezier_points.add(len(points)-1)
    for i,(bp,point) in enumerate(zip(spline.bezier_points,points)):
        bp.co=point;bp.handle_left_type='AUTO';bp.handle_right_type='AUTO';bp.radius=1-.40*i/max(1,len(points)-1)
    ob=bpy.data.objects.new(name,curve);s.collection.objects.link(ob);curve.materials.append(mat);return ob
stem=bpy.data.materials['Stems | olive'];leafmats=[bpy.data.materials[f'Leaves | chlorophyll {i:02d}'] for i in [0,2,4]]
runner=[(.42,-.05,.02),(.33,-.17,.07),(.29,-.22,.15),(.245,-.16,.24),(.248,-.19,.34),(.244,-.16,.46),(.225,-.14,.57),(.20,-.13,.636),(.10,-.09,.641),(-.015,-.06,.638),(-.10,.015,.62)]
tendril('Vine | dominant right-side runner',runner,.0045,stem)
branch=[(.246,-.17,.39),(.264,-.09,.43),(.247,.02,.49),(.218,.08,.57),(.16,.09,.617)]
tendril('Vine | side curl',branch,.0024,stem)
# Broad leaves fan outward on the right, leaving the interactive glass exposed.
def leaf(name,base,direction,length,material):
    base=Vector(base);d=Vector(direction).normalized();side=d.cross(Vector((0,1,0))).normalized()
    if side.length<.1:side=Vector((1,0,0))
    normal=side.cross(d).normalized();verts=[];faces=[]
    for j in range(9):
        t=j/8;center=base+d*length*t+normal*math.sin(t*math.pi)*length*.12
        width=length*.32*math.sin(math.pi*t)**.8
        verts.extend([center-side*width,center+normal*length*.035*math.sin(math.pi*t),center+side*width])
    for j in range(8):
        k=j*3;faces.extend([(k,k+3,k+4,k+1),(k+1,k+4,k+5,k+2)])
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.materials.append(material);ob=bpy.data.objects.new(name,mesh);s.collection.objects.link(ob)
    for poly in mesh.polygons:poly.use_smooth=True
    tendril(name+' vein',[base,base+d*length*.5+normal*length*.13,base+d*length],.00028,stem)
for i,point in enumerate(runner[2:-1]):
    direction=(.7,-.22,.55) if i<5 else (-.25,-.25,.85)
    leaf(f'Ivy | runner leaf {i}',point,direction,random.uniform(.035,.065),leafmats[i%3])
    if i in (1,3,6):leaf(f'Ivy | small paired leaf {i}',point,(.45,-.6,-.1),.032,leafmats[(i+1)%3])
for i,point in enumerate(branch[1:]):leaf(f'Ivy | side leaf {i}',point,(.5,-.18,.7),.042,leafmats[i%3])
# Debris collects in the lower-left seam and a few upper-right creases.
soil=bpy.data.materials['Earth | moist humus'];mossmat=bpy.data.materials['Moss | emerald cushions']
for i in range(35):
    x=random.uniform(-.29,-.12);y=random.uniform(-.25,-.222);z=random.uniform(.018,.037)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=random.uniform(.003,.009),location=(x,y,z))
    ob=bpy.context.object;ob.name=f'Debris | lower-left soil {i}';ob.scale=(1.5,.8,.55);ob.data.materials.append(soil)
for i in range(24):
    x=random.uniform(.14,.22);y=random.uniform(-.13,.08);z=.629-max(0,y+.142)*.112
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=random.uniform(.0015,.004),location=(x,y,z))
    ob=bpy.context.object;ob.name=f'Lichen | upper-right crease {i}';ob.scale=(1.3,1,.35);ob.data.materials.append(mossmat)
leaf('Debris | dry leaf on drive casing',(-.23,-.10,.179),(.85,.3,.05),.064,bpy.data.materials['Litter | ochre'])
leaf('Debris | small leaf caught in runner',(.29,-.17,.18),(-.2,.7,.1),.038,bpy.data.materials['Litter | umber'])

# Oxidation stays on actual metal, not the plastic shell.
m=bpy.data.materials['Zinc steel'];p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Roughness'].default_value=.69
# Use the existing layered plants with near-camera fern silhouettes for depth.
source=bpy.data.objects['Fern | arching fronds 90']
center=sum((Vector(c) for c in source.bound_box),Vector())/8
for i,(dest,scale) in enumerate([((-.95,-1.15,.13),1.15),((1.28,-.70,.11),.95)]):
    fern=source.copy();fern.data=source.data;s.collection.objects.link(fern);fern.name=f'Foreground | soft fern frame {i}'
    fern.scale=(scale,scale,scale);fern.location=Vector(dest)-center*scale
import sys
sys.path.insert(0, str(ROOT/'scripts'))
from forest_layers import add_forest_layers
add_forest_layers(tendril)
# Break up the flat leaf color with pigment variation in world-space meters.
for index in range(6):
    mat=bpy.data.materials[f'Leaves | chlorophyll {index:02d}']
    nodes=mat.node_tree.nodes
    links=mat.node_tree.links
    shader=nodes.get('Principled BSDF')
    base=tuple(shader.inputs['Base Color'].default_value)
    noise=nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=83
    noise.inputs['Detail'].default_value=3
    links.new(nodes.new('ShaderNodeNewGeometry').outputs['Position'],noise.inputs['Vector'])
    pigment=nodes.new('ShaderNodeValToRGB')
    pigment.color_ramp.elements[0].position=.27
    pigment.color_ramp.elements[0].color=tuple(c*.68 for c in base[:3])+(1,)
    pigment.color_ramp.elements[1].position=.72
    pigment.color_ramp.elements[1].color=tuple(c*1.14 for c in base[:3])+(1,)
    links.new(noise.outputs['Fac'],pigment.inputs[0])
    links.new(pigment.outputs['Color'],shader.inputs['Base Color'])

# Increase separation of distant trunks with cooler haze and a soft clearing light.
fog=bpy.data.materials.new('Air | distant blue-green haze');fog.use_nodes=True;n=fog.node_tree.nodes;n.clear();v=n.new('ShaderNodeVolumePrincipled');v.inputs['Density'].default_value=.026;v.inputs['Color'].default_value=(.48,.64,.62,1);v.inputs['Anisotropy'].default_value=.35;o=n.new('ShaderNodeOutputMaterial');fog.node_tree.links.new(v.outputs['Volume'],o.inputs['Volume'])
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,3.5,2));mist=bpy.context.object;mist.name='Air | depth behind the clearing';mist.dimensions=(8,4,4);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);mist.data.materials.append(fog)
ld=bpy.data.lights.new('SKY | distant clearing','AREA');light=bpy.data.objects.new(ld.name,ld);s.collection.objects.link(light);light.location=(-1.5,3,3);light.rotation_euler=(Vector((0,1,.8))-light.location).to_track_quat('-Z','Y').to_euler();ld.energy=120;ld.shape='DISK';ld.size=3;ld.color=(.60,.79,.85)
# Keep the CRT dark; its name and interactive desktop are live HTML layers.
m=bpy.data.materials.new('Unpowered CRT glass');m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.008,.010,.012,1);p.inputs['Roughness'].default_value=.24;p.inputs['Metallic'].default_value=.25
screen=bpy.data.objects['SCREEN_INTERACTIVE'];screen.data.materials.clear();screen.data.materials.append(m)
prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='OPTIX';prefs.get_devices()
for d in prefs.devices:d.use=d.type=='OPTIX'
s.cycles.device='GPU';s.cycles.use_denoising=True;s.render.use_persistent_data=True
cam=s.camera;cam.location=(1.4085,-2.6497,1.215);cam.rotation_euler=(Vector((-.025,-.045,.30))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=36;cam.data.sensor_fit='HORIZONTAL';cam.data.shift_x=-.13;cam.data.dof.aperture_fstop=8
s.render.image_settings.file_format='PNG';s.render.image_settings.color_depth='8';s.render.resolution_x=1200;s.render.resolution_y=750;s.render.resolution_percentage=100;s.cycles.samples=32;s.cycles.adaptive_threshold=.045
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets/jungle-scene/jungle-weathered.blend'))
s.render.filepath=str(OUT/'preview.png');bpy.ops.render.render(write_still=True)
print('WEATHER_PREVIEW_COMPLETE',flush=True)
