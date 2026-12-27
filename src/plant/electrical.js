import * as THREE from 'three'

// All equipment is built in metres around its foundation. Each type has one
// shared pair of indexed geometries (painted metal and lit lenses), so a bank
// of cabinets remains individually pickable without one draw per louvre.
const steel = 0x93abc1, bright = 0xdceafa, frame = 0x526b86, seam = 0x30455b
const ink = 0x12283a, white = 0xe4edf4, gray = 0xc4d4e3, concrete = 0x909ca7
const porcelain = 0x6989a4, brass = 0xc98948, yellow = 0xffbd43
const ice = 0x74f5ff, amber = 0xffc161
const up = new THREE.Vector3(0, 1, 0)
const cube = new THREE.BoxGeometry()
const disc = new THREE.CylinderGeometry(1, 1, 1, 10)
const rod = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true)
const colors = new Map()

function batch() {
  const vertices = [], normals = [], rgb = [], indices = []
  const vector = new THREE.Vector3(), position = new THREE.Vector3(), size = new THREE.Vector3()
  const rotation = new THREE.Quaternion(), matrix = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3()

  function stamp(primitive, color) {
    if (!colors.has(color)) colors.set(color, new THREE.Color(color))
    const {r, g, b} = colors.get(color)
    const base = vertices.length / 3
    const {position: pos, normal} = primitive.attributes
    matrix.compose(position, rotation, size)
    normalMatrix.getNormalMatrix(matrix)
    for (let i = 0; i < pos.count; i++) {
      vector.fromBufferAttribute(pos, i).applyMatrix4(matrix)
      vertices.push(vector.x, vector.y, vector.z)
      vector.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix)
      normals.push(vector.x, vector.y, vector.z)
      rgb.push(r, g, b)
    }
    for (const i of primitive.index.array) indices.push(base + i)
  }
  function box(x, y, z, w, h, d, color) {
    position.set(x, y, z)
    size.set(w, h, d)
    rotation.identity()
    stamp(cube, color)
  }
  function cylinder(x, y, z, r, h, color) {
    position.set(x, y, z)
    size.set(r, h, r)
    rotation.identity()
    stamp(disc, color)
  }
  function line(a, b, r, color, shape = rod) {
    const [x,y,z] = a
    vector.set(b[0] - x, b[1] - y, b[2] - z)
    const length = vector.length()
    if (length < 1e-5) return
    position.set(x, y, z).addScaledVector(vector, .5)
    rotation.setFromUnitVectors(up, vector.normalize())
    size.set(r, length, r)
    stamp(shape, color)
  }
  function pipe(path, r, color) {
    for (let i = 1; i < path.length; i++) line(path[i - 1], path[i], r, color)
  }
  function finish() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
    geometry.setIndex(indices)
    geometry.computeBoundingSphere()
    return geometry
  }
  return { box, cylinder, line, pipe, finish }
}

// Feathered contact shadows share a single transparent mesh. They also work
// on devices where real-time directional shadows have been switched off.
function contacts() {
  const pos = [], colors = [], indices = []
  function footprint(x, z, w, d, spread) {
    for (const [extra, opacity] of [[0,.74], [spread*.35,.32], [spread,0]]) {
      const base = pos.length / 3
      for (const [i,j] of [[-1,-1],[-1,1],[1,1],[1,-1]]) {
        pos.push(x+i*(w/2+extra), .043, z+j*(d/2+extra))
        colors.push(.005, .012, .024, opacity)
      }
      if (!extra) indices.push(base,base+1,base+2, base,base+2,base+3)
      else for (let i = 0; i < 4; i++) {
        const a = base + i, b = base + (i+1)%4
        indices.push(a-4,a,b, a-4,b,b-4)
      }
    }
  }
  function install(scene) {
    if (!indices.length) return
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
    geometry.setIndex(indices)
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors:true, transparent:true, depthWrite:false, toneMapped:false,
    }))
    mesh.name = 'Switchyard · contact shadows'
    mesh.raycast = () => {}
    scene.add(mesh)
  }
  return { footprint, install }
}

function base(m, w, d, height) {
  m.box(0, height*.43, 0, w, height*.86, d, concrete)
  m.box(0, height*.90, 0, w+.04, height*.20, d+.04, gray)
  m.box(0, height+.065, 0, w-.45, .13, d-.35, seam)
}

function vent(m, x, y, z, width, height, count, end = false) {
  const sign = Math.sign(end ? x : z)
  const panel = (dy, w, h, offset, color) => end
    ? m.box(x+sign*offset, y+dy, z, .045, h, w, color)
    : m.box(x, y+dy, z+sign*offset, w, h, .045, color)
  panel(0, width+.08, height+.08, 0, frame)
  panel(0, width, height, .028, ink)
  for (let i = 0; i < count; i++) {
    panel((i+.5)*height/count-height/2, width, height/count*.45, .06, steel)
  }
}

function warning(m, x, y, z, s) {
  m.box(x,y,z,.29*s,.30*s,.027,ink)
  m.box(x,y,z+.019,.25*s,.26*s,.022,yellow)
  m.line([x+.03*s,y+.1*s,z+.04],[x-.04*s,y,z+.04],.022*s,ink)
  m.line([x+.04*s,y,z+.04],[x-.025*s,y-.1*s,z+.04],.022*s,ink)
}

function inverter(m, light, depth) {
  const front = depth/2
  base(m,10.55,depth+.56,.32)
  m.box(0,2.13,0,9.96,3.40,depth-.10,frame)
  m.box(0,3.90,0,10.14,.20,depth+.14,white)
  m.box(0,4.02,0,9.9,.05,depth-.1,gray)
  for (const sign of [-1,1]) {
    m.box(0,4.04,sign*front,10.2,.14,.08,bright)
    m.box(0,.54,sign*front,10.08,.18,.14,steel)
    for (let i = 0; i < 6; i++) {
      const x = (i-2.5)*1.64, face = sign*front
      m.box(x,2.19,face,1.60,3.07,.13,i===3 ? gray : white)
      if (i === 0 || i === 5) vent(m,x,2.16,face+sign*.067,1.22,2.46,12)
      else {
        m.box(x+.54,2.09,face+sign*.09,.066,.38,.065,seam)
        for (const y of [1,3.36]) m.box(x-.69,y,face+sign*.09,.05,.17,.05,steel)
        if (i === 1 || i === 4) vent(m,x,1.13,face+sign*.06,1.03,.51,4)
        if (i === 2) {
          m.box(x,2.67,face+sign*.08,.99,.68,.09,seam)
          m.box(x,2.73,face+sign*.135,.85,.39,.04,ink)
          light.box(x-.08,2.72,face+sign*.17,.45,.16,.03,ice)
          light.box(x+.30,2.43,face+sign*.17,.09,.075,.025,amber)
        }
      }
    }
    m.box(4.98*sign,2.16,0,.15,3.12,depth,white)
    for (const i of [-1,1]) {
      vent(m,5.06*sign,2.1,i*depth*.225,depth*.39,2.58,12,true)
      m.box(4.99*sign,2.16,front*i,.18,3.37,.18,gray)
    }
    light.box(sign*4.55,3.74,front+.09,.54,.07,.055,amber)
  }
  warning(m,.82,2.66,front+.09,1.4)
  for (let i = -5; i <= 5; i++) m.box(i*.84,4.063,0,.045,.045,depth-.22,white)
  // External air handling units and two roof access covers.
  for (const x of [-3.15,3.15]) {
    m.box(x,4.12,-.18,1.85,.14,depth*.57,steel)
    m.box(x,4.24,-.18,1.78,.16,depth*.53,white)
    for (const dx of [-.42,.42]) {
      m.cylinder(x+dx,4.33,-.18,.35,.05,seam)
      m.cylinder(x+dx,4.365,-.18,.12,.05,gray)
      for (let j = -2; j <= 2; j++) m.box(x+dx,4.39,j*.11-.18,.59,.02,.025,steel)
    }
  }
}

function combiner(m, light) {
  base(m,2.18,1.52,.18)
  for (const x of [-.73,.73]) m.box(x,.43,0,.16,.5,.75,frame)
  for (let i = -3; i <= 3; i++) m.cylinder(i*.18,.47,.13,.055,.49,ink)
  m.box(0,1.50,0,1.99,1.8,1.18,gray)
  m.box(0,1.50,.60,1.88,1.72,.07,seam)
  for (const x of [-.46,.46]) {
    m.box(x,1.5,.65,.88,1.65,.065,white)
    m.box(x*.38,1.38,.715,.06,.26,.065,seam)
    for (const y of [1.1,1.9]) m.box(x, y,-.60,.7,.035,.045,steel)
  }
  m.box(-.47,1.97,.70,.59,.34,.06,seam)
  light.box(-.49,1.98,.74,.37,.12,.055,ice)
  warning(m,.46,1.93,.70,1.05)
  vent(m,1,1.45,0,.77,.88,5,true)
  m.box(0,2.45,0,2.18,.13,1.41,bright)
}

function switchgear(m, light, width) {
  const depth = Math.min(4.38, 2.5+width*.19), front = depth/2
  const bays = Math.max(1, Math.round((width-.34)/1.65)), step = (width-.32)/bays
  base(m,width,depth+.45,.26)
  m.box(0,1.98,0,width-.28,3.21,depth-.1,frame)
  m.box(0,3.64,0,width-.07,.16,depth+.08,white)
  for (let i = 0; i < bays; i++) {
    const x = (i-(bays-1)/2)*step
    m.box(x,2,0,step-.05,3.10,depth,gray)
    m.box(x,3.75,0,step-.10,.10,depth-.10,bright)
    m.box(x,1.31,front+.04,step-.13,1.56,.08,white)
    vent(m,x,.95,front+.09,step*.62,.45,4)
    m.box(x,2.49,front+.05,step-.13,.70,.09,white)
    m.box(x,3.14,front+.04,step-.14,.44,.08,seam)
    light.box(x-.19,3.14,front+.10,.52,.17,.03,ice)
    light.box(x+.32,3.14,front+.10,.10,.11,.03,amber)
    m.box(x+step*.30,2.44,front+.12,.064,.28,.07,ink)
    m.box(x,1.89,-front-.02,step-.12,2.66,.065,white)
    warning(m,x-.12,2.51,front+.10,1.05)
  }
  for (const sign of [-1,1]) {
    m.box(sign*(width/2-.105),1.99,0,.10,3.2,depth,gray)
    vent(m,sign*(width/2-.06),1.72,0,depth*.67,1.70,9,true)
  }
}

function bushing(m, x, y, z, h, r, ribs) {
  m.cylinder(x,y+.12,z,r*1.33,.24,frame)
  m.cylinder(x,y+h*.47,z,r*.58,h*.85,porcelain)
  for (let i = 0; i < ribs; i++) {
    m.cylinder(x,y+.25+(h-.59)*i/(ribs-1),z,r*(1-.16*i/ribs),.096, i%3 ? gray : bright)
  }
  m.cylinder(x,y+h-.18,z,r*.52,.32,brass)
  m.cylinder(x,y+h,z,r*.68,.10,bright)
}

function transformer(m, light) {
  base(m,14.05,13.55,.26)
  // Oil containment pit, rails, skid, main tank and cover.
  m.box(0,.40,.4,12.82,.17,9.21,frame)
  for (const s of [-1,1]) {
    m.box(0,.51,.4+s*4.52,12.93,.25,.22,bright)
    m.box(6.38*s,.51,.4,.2,.25,8.99,bright)
    m.box(0,.61,.4+s*1.85,10.92,.22,.32,seam)
  }
  m.box(0,.86,.4,8.02,.37,5.20,steel)
  m.box(0,3.16,.4,7.43,4.31,4.63,0x7897ae)
  m.box(0,5.37,.4,7.98,.22,5.01,bright)
  for (const sign of [-1,1]) {
    // Two radiator banks on each long wall, with independent oil headers.
    for (const side of [-1,1]) {
      const x = side*2.1, z = .4+sign*2.96
      m.box(x,3.1,z,2.82,3.19,.57,seam)
      for (let i=-6; i<=6; i++) m.box(x+i*.229,3.1,z+sign*.21,.118,3.44,1,gray)
      for (const y of [1.27,4.91]) {
        m.line([x-1.56,y,z],[x+1.56,y,z],.15,steel,disc)
        m.line([x,y,.4+sign*2.22],[x,y,z],.16,steel)
      }
    }
    const x = sign*4.62
    m.box(x,3.09,.42,1.14,3.64,5.76,frame)
    for (let i = -10; i <= 10; i++) m.box(x+sign*.23,3.10,.42+i*.28,1.84,3.7,.129,gray)
    for (const y of [1.24,4.98]) {
      m.line([x,y,-2.76],[x,y,3.60],.18,steel,disc)
      for (const z of [-1.41,2.29]) {
        m.line([3.63*sign,y,z],[x,y,z],.15,gray)
        m.line([4.00*sign,y,z],[4.12*sign,y,z],.26,bright,disc)
      }
    }
    for (const z of [-2.95,3.75]) {
      m.pipe([[x,4.98,z*.86],[x,4.98,z],[x,4.67,z+.12],[x,1.24,z+.12],[x,1.24,z*.86]],.108,bright)
    }
    // Bund wall marker lamps and low oil-drain bollards.
    for (const z of [-4.1,5.06]) {
      m.box(sign*6.36,.79,z,.29,.73,.29,seam)
      light.cylinder(sign*6.36,1.21,z,.18,.21,amber)
    }
  }
  m.box(0,2.74,3.24,1.03,2.49,.91,bright)
  m.box(0,3.52,3.71,.77,.46,.09,frame)
  light.box(-.05,3.54,3.78,.39,.15,.04,ice)
  warning(m,0,2.63,3.73,1.48)
  for (const x of [-.26,.26]) m.cylinder(x,1.13,3.39,.085,.83,seam)
  // Cylindrical conservator, saddles and the pipe back into the tank.
  m.line([-3.7,6.28,-2.61],[3.7,6.28,-2.61],.58,gray,disc)
  for (const s of [-1,1]) {
    m.box(2.78*s,5.58,-2.32,.22,1.5,1.1,frame)
    m.line([2.7*s,6.28,-2.61],[2.9*s,6.28,-2.61],.65,steel,disc)
    m.line([3.7*s,6.28,-2.61],[3.82*s,6.28,-2.61],.32,frame,disc)
  }
  m.pipe([[3.77,6.28,-2.61],[4.19,6.28,-2.61],[4.19,5.71,-2.05],[3.38,5.71,-1.72],[3.38,5.36,-1.72]],.13,bright)

  // Rear portal, disconnects and three physically separate conductor paths.
  for (const x of [-5.8,5.8]) {
    for (const dx of [-.39,.39]) m.box(x+dx,5.34,-5.47,.19,9.95,.20,steel)
    for (let i=0;i<6;i++) {
      const h = .54+i*1.6
      m.line([x-.39,h,-5.47],[x+.39,h+1.6,-5.47],.06,gray)
      m.line([x+.39,h,-5.47],[x-.39,h+1.6,-5.47],.06,gray)
    }
    m.box(x,.71,-5.47,1.41,.66,1.22,gray)
  }
  for (const y of [9.94,10.66]) m.box(0,y,-5.47,12.8,.17,.23,bright)
  for (let i=-6; i<6; i++) {
    m.line([i,10.3+.36*(-1)**i,-5.47],[i+1,10.3-.36*(-1)**i,-5.47],.066,steel)
  }
  for (const phase of [-1,0,1]) {
    const x = phase*2.63
    bushing(m,x,5.49,-.61,3.82,.41,12)
    bushing(m,x,5.49,1.61,1.96,.31,6)
    bushing(m,x,9.97,-5.47,1.81,.23,6)
    m.pipe([[x,9.32,-.61],[x,9.47,-1.21],[x,9.68,-3.28],[x,11.79,-5.47]],.059,brass)
    m.pipe([[x,7.50,1.61],[x,7.48,2.52],[x,6.82,3.18],[x,6.77,4.87]],.057,steel)
    m.box(x,3.02,4.89,.22,5.21,.22,steel)
    bushing(m,x,5.56,4.89,1.19,.21,4)
  }
  m.box(0,5.54,4.89,6.95,.18,.31,gray)
}

function tower(m, light, x, z, sideX, sideZ, height) {
  const tiers = [[.27,2.07],[3.78,1.62],[7.17,1.15],[10.06,.74],[12.72,.52],[15.73,.41],[18.25,.18]]
  const corners = [[-1,-1],[1,-1],[1,1],[-1,1]]
  const point = (u,h,v=0) => [x+u*sideX-v*sideZ,h*height/18.25,z+u*sideZ+v*sideX]
  // The feet are aligned with the rectangular service easement. Only the
  // crossarms rotate to face the conductors, keeping all feet off the road.
  const layer = ([y,r]) => corners.map(([a,b])=>[x+a*r*.52,y*height/18.25,z+b*r*.83])
  for (const [px,,pz] of layer(tiers[0])) {
    m.box(px,.22,pz,.62,.45,.70,concrete)
    m.box(px,.54,pz,.51,.18,.57,frame)
  }
  for (let i = 1; i < tiers.length; i++) {
    const lower = layer(tiers[i-1]), upper = layer(tiers[i])
    for (let j = 0; j < 4; j++) {
      const next = (j+1)%4
      m.line(lower[j],upper[j],.102,bright)
      m.line(upper[j],upper[next],.077,steel)
      m.line(lower[j],upper[next],.056,gray)
      m.line(lower[next],upper[j],.056,gray)
    }
  }
  const attachments = []
  for (const [level, span] of [[12.52,4.58],[15.66,3.48]]) {
    for (const sign of [-1,1]) {
      const u = sign*span
      for (const v of [-.24,.24]) {
        const tip = point(u,level,v)
        m.line(point(0,level,v),tip,.091,bright)
        m.line(point(.47*sign,level+1.46,v),tip,.076,steel)
        for (let i=1;i<5;i++) {
          const arm = u*i/5, y = level+1.46*(1-i/5)
          m.line(point(arm,y,v),point(arm,level,v),.04,gray)
          m.line(point(arm,y,v),point(arm-u/5,level,v),.04,gray)
        }
      }
      m.line(point(u,level,-.30),point(u,level,.30),.082,bright)
      const [px,py,pz] = point(u,level)
      m.cylinder(px,py-.71,pz,.076,1.44,seam)
      for (let j=0;j<8;j++) m.cylinder(px,py-.22-.142*j,pz,.161,.082,0x83b9c5)
      m.box(px,py-1.39,pz,.24,.18,.24,brass)
      attachments.push([px,py-1.41,pz])
    }
  }
  const tip = point(0,18.25)
  m.cylinder(x,height+.09,z,.08,.42,steel)
  light.cylinder(x,height+.31,z,.117,.18,0xff8265)
  attachments.push(tip)
  return attachments
}

// Use a catenary, with the end-height difference accounted for in its
// horizontal offset. The earth wire has less sag than the phase wires.
function conductor(m, a, b, tension, radius) {
  const span = Math.hypot(b[0]-a[0],b[2]-a[2])
  const center = span*.5 - tension*Math.asinh((b[1]-a[1])/(2*tension*Math.sinh(span/(2*tension))))
  const offset = a[1] - tension*Math.cosh(center/tension)
  const path = Array.from({length:21}, (_,i) => {
    const t = i/20
    return [a[0]+t*(b[0]-a[0]), offset+tension*Math.cosh((span*t-center)/tension), a[2]+t*(b[2]-a[2])]
  })
  m.pipe(path,radius,0x425465)
}

function transmission(m, light, shadows) {
  const ax=24.5, az=-25.4, bx=40.3, bz=-16.4
  const length=Math.hypot(bx-ax,bz-az)
  const sx=-(bz-az)/length, sz=(bx-ax)/length
  const A = tower(m,light,ax,az,sx,sz,18.32)
  const B = tower(m,light,bx,bz,sx,sz,17.37)
  for (let i=0;i<A.length;i++) conductor(m,A[i],B[i],i===4 ? 61 : 36,i===4 ? .033 : .049)
  for (const [x,z] of [[ax,az],[bx,bz]]) {
    for (const s of [-1,1]) for (const t of [-1,1]) shadows.footprint(x+s*1.08,z+t*1.72,.62,.70,.45)
  }
}

export function electrical({ scene, devices, register, glow }) {
  const shadows = contacts()
  const paint = new THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.41, metalness:.34, envMapIntensity:.88,
  })
  const lenses = new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  function model(build) {
    const solid = batch(), lamps = batch()
    build(solid,lamps)
    const body = solid.finish(), light = lamps.finish()
    return group => {
      const metal = new THREE.Mesh(body,paint)
      metal.castShadow = metal.receiveShadow = true
      const emitters = new THREE.Mesh(light,lenses)
      group.add(metal,emitters)
    }
  }
  function equipment(device, draw, x, z, height, w, d, scale=1, append) {
    const group = new THREE.Group()
    group.name = device.name
    group.position.set(x,0,z)
    group.scale.setScalar(scale)
    draw(group)
    if (append) append(group)
    scene.add(group)
    shadows.footprint(x,z,w*scale,d*scale,.75*scale)
    register(device.id,group,[x,height*scale,z])
  }
  const units = type => devices.filter(device => device.type === type)
  const pcs = units('逆变器'), boxes = units('汇流箱')
  const transformers = units('升压变压器'), grid = units('并网柜')
  if (pcs.length) {
    const step = 29/pcs.length, scale = Math.min(1,6/pcs.length)
    const depth = Math.min(4.35,step/scale-.94)
    const draw = model((m,l)=>inverter(m,l,depth))
    pcs.forEach((device,i) => {
      const z = -26+(i+.5)*step
      equipment(device,draw,17.5,z,4.41,10.55,depth+.56,scale)
      if (i<4) glow(17.5+4.55*scale,3.74*scale,z+(depth/2+.13)*scale,1.32*scale,amber,.58)
    })
  }
  if (boxes.length) {
    const draw = model(combiner)
    boxes.forEach((device,i) => {
      const z = -24+(i+.5)*48/boxes.length
      equipment(device,draw,6.8,z,2.52,2.18,1.52,Math.min(1,24/boxes.length))
    })
  }
  if (transformers.length) {
    const draw = model(transformer)
    const cols = Math.ceil(Math.sqrt(transformers.length))
    const rows = Math.ceil(transformers.length/cols), scale = .89/cols
    transformers.forEach((device,i) => {
      const row = Math.floor(i/cols)
      const count = Math.min(cols,transformers.length-row*cols)
      const x = 32.55 + (i%cols-(count-1)/2)*14.46*scale
      const z = -15.5 + (row-(rows-1)/2)*15*scale
      equipment(device,draw,x,z,11.86,14.05,13.55,scale)
      if (i < 3) for (const s of [-1,1]) {
        glow(x+s*6.36*scale,1.25*scale,z+5.06*scale,2.35*scale,amber,.88)
      }
    })
  }
  if (grid.length) {
    const step = 12/grid.length, scale = Math.min(1,6/grid.length)
    const width = step/scale-.19, depth = Math.min(4.38,2.5+width*.19)
    const draw = model((m,l)=>switchgear(m,l,width))
    // Pylons are part of the outgoing feeder. They share its selection ID,
    // but the label stays over the switchgear rather than over the span.
    const pylons = model((m,l)=>transmission(m,l,shadows))
    grid.forEach((device,i) => {
      const x = 28 + (i+.5)*step
      equipment(device,draw,x,-3,3.81,width,depth+.45,scale,group=>{
        if (i !== 0) return
        const assembly = new THREE.Group()
        assembly.name = 'Outgoing line'
        assembly.position.set(-x/scale,0,3/scale)
        assembly.scale.setScalar(1/scale)
        pylons(assembly)
        group.add(assembly)
      })
    })
  }
  shadows.install(scene)
}
