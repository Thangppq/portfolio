"""Model the near bough, fallen timber, and two receding bands of understory."""
import math
import random

import bpy
from mathutils import Vector

RIGHT = Vector((.876, .482, 0))
AWAY = Vector((-.482, .876, 0))
UP = Vector((0, 0, 1))


def clearing_point(side, depth, height):
    return RIGHT * side + AWAY * depth + UP * height


def surface(name, vertices, faces, materials, indices):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    for material in materials:
        mesh.materials.append(material)
    for polygon, index in zip(mesh.polygons, indices):
        polygon.material_index = index
        polygon.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def canopy_leaves(tips, palette, rng):
    vertices, faces, indices = [], [], []
    for tip, size in tips:
        for _ in range(7):
            heading = rng.uniform(0, math.tau)
            direction = Vector((math.cos(heading), math.sin(heading), rng.uniform(-.6, .45))).normalized()
            side = direction.cross(UP).normalized()
            length = size * rng.uniform(.55, 1.35)
            base = tip + direction * rng.uniform(0, size * .24)
            color = rng.randrange(len(palette))
            start = len(vertices)
            for row in range(6):
                t = row / 5
                center = base + direction * length * t - UP * (.24 * length * t * t)
                width = length * .23 * math.sin(math.pi * t)
                vertices.extend([center - side * width, center + UP * width * .18, center + side * width])
                if row:
                    i = start + (row - 1) * 3
                    faces.extend([(i, i+3, i+4, i+1), (i+1, i+4, i+5, i+2)])
                    indices.extend([color, color])
    surface('Understory | folded leaves at different distances', vertices, faces, palette, indices)


def fallen_timber(stem, rng):
    bark = bpy.data.materials['Bark | rainforest hardwood']
    endwood = bpy.data.materials.new('Timber | exposed heartwood')
    endwood.use_nodes = True
    wood = endwood.node_tree.nodes.get('Principled BSDF')
    wood.inputs['Base Color'].default_value = (.40,.23,.095,1)
    wood.inputs['Roughness'].default_value = .91
    bark = bark.copy()
    bark.name = 'Timber | lengthwise bark'
    start = clearing_point(-.80, -.65, .17)
    end = clearing_point(-1.86, 1.02, .24)
    axis = (end - start).normalized()
    lateral = axis.cross(UP).normalized()
    radial_up = lateral.cross(axis).normalized()
    # Use a local cross-section for the growth rings and orient the bark
    # fissures along the fallen trunk rather than the standing trees.
    for material in (endwood, bark):
        nodes = material.node_tree.nodes
        links = material.node_tree.links
        position = nodes.new('ShaderNodeNewGeometry').outputs['Position']
        offset = nodes.new('ShaderNodeVectorMath')
        offset.operation = 'SUBTRACT'
        links.new(position, offset.inputs[0])
        offset.inputs[1].default_value = start
        local = nodes.new('ShaderNodeCombineXYZ')
        for i, direction in enumerate((lateral, radial_up, axis)):
            dot = nodes.new('ShaderNodeVectorMath')
            dot.operation = 'DOT_PRODUCT'
            links.new(offset.outputs[0], dot.inputs[0])
            dot.inputs[1].default_value = direction
            links.new(dot.outputs['Value'], local.inputs[i])
        if material == bark:
            mapping = next(n for n in nodes if n.type == 'VECT_MATH' and n.operation == 'MULTIPLY')
            links.new(local.outputs[0], mapping.inputs[0])
            mapping.inputs[1].default_value = (8, 8, .7)
        else:
            wave = nodes.new('ShaderNodeTexWave')
            wave.wave_type = 'RINGS'
            wave.rings_direction = 'Z'
            wave.inputs['Scale'].default_value = 30
            wave.inputs['Distortion'].default_value = 5
            wave.inputs['Detail'].default_value = 4
            links.new(local.outputs[0], wave.inputs['Vector'])
            grain = nodes.new('ShaderNodeValToRGB')
            grain.color_ramp.elements[0].color = (.19, .083, .029, 1)
            grain.color_ramp.elements[1].color = (.34, .17, .069, 1)
            links.new(wave.outputs['Fac'], grain.inputs[0])
            links.new(grain.outputs['Color'], wood.inputs['Base Color'])
    vertices, faces, indices = [], [], []
    sides = 64
    profile = [1 + .04*math.sin(i*math.tau*3/sides) + .03*math.cos(i*math.tau*7/sides) + rng.uniform(-.016,.016) for i in range(sides)]
    for row in range(8):
        t = row / 7
        center = start.lerp(end, t) + UP * (.045 * math.sin(math.pi*t))
        radius = .14 * (1 - .37*t)
        for i in range(sides):
            angle = math.tau * i / sides
            rim = lateral * math.cos(angle) + radial_up * math.sin(angle)
            point = center + rim * radius * profile[i]
            if row == 0:
                # The exposed face fractures across a shallow plane. Keep the
                # longest splinters on one edge rather than around every ring.
                split = max(0, math.cos(angle-1.1))**18
                point -= axis * (.015 + .0018*math.sin(angle*3) + .010*split)
            vertices.append(point)
        if row:
            for i in range(sides):
                a = (row-1)*sides+i
                b = (row-1)*sides+(i+1)%sides
                faces.append((a,b,b+sides,a+sides))
                indices.append(0)
    # A continuous, rough fracture face carries the fine end-grain shader.
    inset = len(vertices)
    for i in range(sides):
        radial = lateral*math.cos(math.tau*i/sides) + radial_up*math.sin(math.tau*i/sides)
        vertices.append(start + radial*.124*profile[i] - axis*.015)
    for i in range(sides):
        j = (i+1) % sides
        faces.append((i,j,inset+j,inset+i))
        indices.append(0)
    center_index = len(vertices)
    vertices.append(start - axis * .015)
    for i in range(sides):
        faces.append((inset+i, inset+(i+1) % sides, center_index))
        indices.append(1)
    log = surface('Timber | broken mossy nurse log', vertices, faces, [bark,endwood], indices)
    for polygon in log.data.polygons:
        if polygon.material_index == 1:
            polygon.use_smooth = False
    for t, sign in [(.25,-1), (.42,1), (.73,-1)]:
        root = start.lerp(end,t)
        stem('Timber | snapped branch', [root,root+lateral*.12*sign+UP*.15,root+lateral*.23*sign+UP*.20], .027, bark)
    moss = bpy.data.materials['Moss | emerald cushions']
    # Tufts follow the bark curvature and overlap into irregular low mats.
    for _ in range(210):
        t = rng.choice([.18,.51,.80]) + rng.uniform(-.095,.095)
        angle = rng.uniform(-.85,.65)
        radial = radial_up*math.cos(angle) + lateral*math.sin(angle)
        radius = .14*(1-.37*t)
        center = start.lerp(end,t) + UP*(.045*math.sin(math.pi*t))
        point = center + radial*(radius*.985)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rng.uniform(.005,.022), location=point)
        patch = bpy.context.object
        patch.name = 'Timber | moss rooted in bark'
        patch.rotation_euler = radial.to_track_quat('Z','Y').to_euler()
        patch.scale = (1.4,1.1,.22)
        for vertex in patch.data.vertices:
            vertex.co *= rng.uniform(.78,1.15)
        for polygon in patch.data.polygons:
            polygon.use_smooth = True
        patch.data.materials.append(moss)
    # Shelf fungi form small fans on the visible side, with pale undersides.
    cream = bpy.data.materials['PBT | ivory keycaps']
    for t in [.12,.17,.22,.36,.39,.66]:
        base = start.lerp(end,t) + lateral*.108 + UP*rng.uniform(-.03,.05)
        radius = rng.uniform(.033,.064)
        verts=[base,base-UP*.008]
        for i in range(11):
            angle = math.pi*(i/10-.5)
            rim=base+radius*(lateral*math.cos(angle)+axis*math.sin(angle)) + UP*.009
            verts.extend([rim,rim-UP*.004])
        faces=[]; indices=[]
        for i in range(10):
            j=2+2*i
            faces.extend([(0,j,j+2),(1,j+3,j+1),(j,j+1,j+3,j+2)])
            indices.extend([0,1,1])
        surface('Timber | shelf fungus',verts,faces,[endwood,cream],indices)


def add_forest_layers(stem):
    rng=random.Random(617)
    bark=bpy.data.materials['Bark | rainforest hardwood']
    twigs=bpy.data.materials['Stems | olive']
    palette=[bpy.data.materials[f'Leaves | chlorophyll {i:02d}'] for i in (0,1,3,4)]
    # Open sight lines through the large leaves highlighted in the reference.
    for number, origin, scale in [(180,(-.95,.66,.02),.64),(182,(-1.2,-.34,.02),.67),(184,(-.72,1.36,.04),.73)]:
        plant=bpy.data.objects[f'Broadleaf | veined foliage {number}']
        plant.scale=(scale,)*3
        plant.location=Vector(origin)*(1-scale)
    fallen_timber(stem,rng)
    tips=[]
    bough=[clearing_point(-2.4,-.67,1.37),clearing_point(-1.48,-.74,1.18),clearing_point(-.68,-.65,1.08)]
    branch = stem('Foreground | overhanging bough',bough,.033,bark)
    branch.data.splines[0].bezier_points[-1].radius=.11
    for i in range(11):
        base=bough[1].lerp(bough[2],i/11)
        tip=base+AWAY*rng.uniform(-.20,.21)+UP*rng.uniform(-.20,.08)
        stem('Foreground | leafy twig',[base,tip],.005,twigs)
        tips.append((tip,.15))
    # Slender, branching silhouettes break up the uniform rear wall.
    for depth, count, span in [(1.75,8,3.6),(3.4,13,5.1),(4.7,18,5.4)]:
        for i in range(count):
            side=-span*.70+span*(i+rng.uniform(-.25,.25))/count
            base=clearing_point(side,depth+rng.uniform(-.38,.38),-.09)
            height=rng.uniform(.82,2.1)
            crown=base+RIGHT*rng.uniform(-.18,.18)+UP*height
            trunk = stem('Understory | young trunk',[base,base.lerp(crown,.5)+AWAY*.06,crown],rng.uniform(.018,.042),bark)
            trunk.data.splines[0].bezier_points[-1].radius = .08
            tips.append((crown,.085))
            for j in range(6):
                node=base.lerp(crown,rng.uniform(.27,.94))
                angle=j*2.4
                reach=rng.uniform(.19,.40)
                tip=node+(RIGHT*math.cos(angle)+AWAY*math.sin(angle))*reach+UP*rng.uniform(.08,.23)
                stem('Understory | lateral branch',[node,node.lerp(tip,.55)+UP*.025,tip],.009,twigs)
                tips.extend([(tip,.13),(node.lerp(tip,.72),.10)])
    canopy_leaves(tips,palette,rng)
    # Scatter understory over the exposed bank. Use linked fern meshes so the
    # repeated silhouettes rotate and scale without duplicating the geometry.
    for i in range(48):
        fern=bpy.data.objects[f'Fern | arching fronds {90+i%5}']
        corners=[Vector(corner) for corner in fern.bound_box]
        center=sum(corners,Vector()) / len(corners)
        foot=Vector((center.x,center.y,min(c.z for c in corners)))
        copy=fern.copy()
        bpy.context.scene.collection.objects.link(copy)
        copy.name='Bank | fern beneath saplings'
        copy.rotation_euler.z=rng.uniform(0,math.tau)
        scale=rng.uniform(.35,.96)
        copy.scale=(scale,)*3
        base=clearing_point(rng.uniform(-3.5,-1.18),rng.uniform(.8,4.2),.045)
        copy.location=base-copy.rotation_euler.to_matrix() @ (foot*scale)
    # Distant air has a subtly varied skylight behind the trunk silhouettes.
    backdrop=bpy.data.materials['Distant forest | deep shadow']
    nodes=backdrop.node_tree.nodes
    links=backdrop.node_tree.links
    noise=nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=.75
    noise.inputs['Detail'].default_value=3
    geometry=nodes.new('ShaderNodeNewGeometry')
    links.new(geometry.outputs['Position'],noise.inputs['Vector'])
    colors=nodes.new('ShaderNodeValToRGB')
    colors.color_ramp.elements[0].color=(.013,.035,.030,1)
    colors.color_ramp.elements[1].color=(.17,.27,.23,1)
    links.new(noise.outputs['Fac'],colors.inputs[0])
    bsdf=nodes.get('Principled BSDF')
    links.new(colors.outputs['Color'],bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value=.26
    # A cool opening beyond the log separates the second row of trees.
    data=bpy.data.lights.new('Sky | opening beyond fallen timber','AREA')
    light=bpy.data.objects.new(data.name,data)
    bpy.context.scene.collection.objects.link(light)
    light.location=clearing_point(-1.8,2.5,2.4)
    light.rotation_euler=(clearing_point(-1.2,1.7,.55)-light.location).to_track_quat('-Z','Y').to_euler()
    data.shape='DISK';data.size=2.3;data.energy=155;data.color=(.78,.89,.82)
