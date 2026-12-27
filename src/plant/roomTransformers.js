import * as THREE from 'three'

const navy = 0x132335, shadow = 0x283e53, iron = 0x526d85, zinc = 0x91abc4
const silver = 0xc4d6e6, rim = 0xe2effd, brass = 0xd08a40, gold = 0xffb310
const sides = [-1, 1], tau = Math.PI * 2
const cube = new THREE.BoxGeometry()
const cylinder = new THREE.CylinderGeometry(1,1,1,16)
const disc = new THREE.CylinderGeometry(1,1,1,36)
const nut = new THREE.CylinderGeometry(1,1,1,6)
const alongZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), Math.PI/2)
const alongX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1), Math.PI/2)

// Stamp indexed primitives into a single vertex-coloured mesh per finish.
// Only positions, smooth normals and colours are needed on the metalwork.
function batch() {
  const pos = [], normals = [], rgb = [], index = []
  const v = new THREE.Vector3(), c = new THREE.Color()
  function add(shape,x,y,z,w,h,d,tint,q) {
    const {position, normal} = shape.attributes
    const base = pos.length / 3
    c.set(tint)
    for (let i = 0; i < position.count; i++) {
      v.set(position.getX(i)*w,position.getY(i)*h,position.getZ(i)*d)
      if (q) v.applyQuaternion(q)
      pos.push(v.x+x,v.y+y,v.z+z)
      v.set(normal.getX(i)/w,normal.getY(i)/h,normal.getZ(i)/d).normalize()
      if (q) v.applyQuaternion(q)
      normals.push(v.x,v.y,v.z)
      rgb.push(c.r,c.g,c.b)
    }
    for (const i of shape.index.array) index.push(base+i)
  }
  function box(x,y,z,w,h,d,tint,q) {
    add(cube,x,y,z,w,h,d,tint,q)
  }
  function drum(x,y,z,r,h,tint,q,shape=cylinder) {
    add(shape,x,y,z,r,h,r,tint,q)
  }
  function pipe(path,r,tint) {
    const curve = new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p)))
    add(new THREE.TubeGeometry(curve,4*path.length,r,8),0,0,0,1,1,1,tint)
  }
  function mesh(name,options) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3))
    geometry.setIndex(index)
    const m = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,...options}))
    m.receiveShadow = m.castShadow = true
    m.name = name
    return m
  }
  return {add,box,drum,pipe,mesh}
}

// A seamless wire pattern with a light and a dark edge on each strand.
// Mipmaps keep the thin wires stable while orbiting and at dashboard scale.
function wireMesh() {
  const n = 64, pixels = new Uint8Array(n*n*4)
  const phase = i=>((i+n*2+n/2)%n)-n/2
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const a = phase(i+j), b = phase(i-j)
    const d = Math.abs(a)<Math.abs(b) ? a : b
    const l = d < 0 ? 48 : d === 0 ? 210 : 119
    pixels.set([l,l+18,l+35,Math.abs(d)<=2 ? 194 : 0],4*(j*n+i))
  }
  const map = new THREE.DataTexture(pixels,n,n)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 4
  map.colorSpace = THREE.SRGBColorSpace
  map.needsUpdate = true
  const p=[],uv=[],ix=[]
  for(const s of sides) {
    for(const [x,z,a,b] of [[-8.14*s,6.27*s,8.14*s,6.27*s],[8.14*s,6.27*s,8.14*s,-6.27*s]]) {
      const base=p.length/3, w=Math.hypot(a-x,b-z)/.61
      p.push(x,.68,z,a,.68,b,a,6.44,b,x,6.44,z)
      uv.push(0,0,w,0,w,9.5,0,9.5)
      ix.push(base,base+1,base+2,base,base+2,base+3)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geo.setIndex(ix)
  const mat = new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:THREE.DoubleSide})
  mat.forceSinglePass = true
  const mesh = new THREE.Mesh(geo,mat)
  // Treat the whole protective enclosure as part of the transformer. A
  // click between two turns of wire should not pass through to the ground.
  mesh.userData.pickSurface = true
  mesh.name = 'Woven steel safety screen'
  return mesh
}

function contactShadows() {
  const pos=[],col=[],ix=[]
  function patch(x,y,z,w,d,fade) {
    for (const [r,alpha] of [[0,.83],[fade*.4,.39],[fade,0]]) {
      const base=pos.length/3
      for (const [dx,dz] of [[-1,-1],[-1,1],[1,1],[1,-1]]) {
        pos.push(x+dx*(w/2+r),y,z+dz*(d/2+r))
        col.push(.003,.009,.02,alpha)
      }
      if (!r) ix.push(base,base+1,base+2,base,base+2,base+3)
      else for(let i=0;i<4;i++) {
        const a=base+i,b=base+(i+1)%4
        ix.push(a-4,a,b,a-4,b,b-4)
      }
    }
  }
  patch(0,.023,0,16.76,13.06,.27)
  patch(0,.41,0,11.7,6.35,1.8)
  for(const s of sides) {
    patch(s*2.34,.418,0,1.25,6.8,.58)
    patch(s*5.3,.418,0,1.4,5.75,.6)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(col,4))
  geometry.setIndex(ix)
  const mesh = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false
  }))
  mesh.name='Contact shadows'
  mesh.raycast=()=>{}
  return mesh
}

function enclosure(m,p) {
  m.box(0,.105,0,16.95,.21,13.26,shadow)
  m.box(0,.26,0,17.3,.16,13.6,gold)
  m.box(0,.354,0,16.1,.048,12.42,shadow)
  for(let i=-18;i<=18;i++) m.box(i*.426,.389,0,.38,.022,12.2,iron)
  function post(x,z) {
    m.box(x,.44,z,.52,.18,.52,iron)
    p.box(x,.54,z,.41,.05,.41,rim)
    p.box(x,3.53,z,.156,5.98,.156,silver)
    p.drum(x,6.55,z,.159,.127,rim)
    for(const y of [.68,6.43]) m.box(x,y,z,.234,.22,.234,zinc)
  }
  for(const s of sides) {
    const x=8.14*s, z=6.27*s
    for(const y of [.67,6.43]) {
      p.box(0,y,z,16.28,.135,.14,silver)
      p.box(x,y,0,.14,.135,12.54,silver)
    }
    for(const a of [-8.14,-4.65,4.65,8.14]) post(a,z)
    post(x,0)
    // Gate jambs, hinge lugs, latch and steel threshold.
    for(const t of sides) {
      p.box(t*4.39,3.55,z,.094,5.51,.094,silver)
      for (const y of [1.4,5.73]) {
        m.box(t*4.55,y,z+.095*s,.44,.19,.095,iron)
        p.drum(t*4.55,y,z+.17*s,.072,.34,silver)
      }
    }
    for(const y of [.84,6.27]) p.box(0,y,z,8.8,.088,.092,zinc)
    p.box(0,.47,z,9.12,.14,.63,zinc)
    m.box(4.34,3.46,z+.12*s,.36,.52,.1,shadow)
    p.box(4.34,3.56,z+.21*s,.73,.108,.1,silver)
  }
}

// The conductor is a continuous pitched tube. Its silhouette, reflections
// and the gaps between turns remain three-dimensional even from above.
class Winding extends THREE.Curve {
  getPoint(t,v=new THREE.Vector3()) {
    const theta=t*tau*26
    return v.set(Math.sin(theta)*1.38,4.32*t,-Math.cos(theta)*1.38)
  }
}

function windings(m,p,copper) {
  const curve = new Winding()
  curve.arcLengthDivisions=26*40
  const coil = new THREE.TubeGeometry(curve,26*36,.079,7)
  for (const s of sides) {
    const x=s*1.72
    m.drum(x,4.7,0,1.303,4.55,0x712811,null,disc)
    copper.add(coil,x,2.54,0,1,1,1,0xf38038)
    for(const t of sides) {
      const y=4.7+t*2.29
      m.drum(x,y,0,1.46,.13,0x8d441e,null,disc)
      p.drum(x,y+t*.074,0,1.49,.061,brass,null,disc)
      m.drum(x,y+t*.158,0,1.37,.105,navy,null,disc)
      p.drum(x,y+t*.307,0,.82,.23,silver)
      m.drum(x,y+t*.465,0,.65,.22,iron)
      for(let i=0;i<8;i++) {
        const a=i*tau/8
        p.drum(x+Math.sin(a)*1.12,y+t*.249,Math.cos(a)*1.12,.085,.096,zinc,null,nut)
      }
      copper.pipe([[x,y, -1.38],[x+.54*s,y,-1.38],[x+.83*s,y+t*.13,-1.38],
        [x+.84*s,y+t*.54,-1.38]],.087,0xcd6524)
    }
  }
}

function chassis(m,p) {
  for (const s of sides) {
    const x=s*2.34
    m.box(x,.495,0,1.32,.19,6.92,iron)
    p.box(x,.64,0,1.19,.1,6.74,silver)
    m.box(x,.987,0,.83,.69,5.94,zinc)
    for(const t of sides) {
      const z=t*3.12
      m.box(x,.97,z,1.04,.61,.14,iron)
      p.box(x,.99,z+.08*t,.73,.36,.035,shadow)
      for(const dx of [-.44,.44]) p.drum(x+dx,.76,z+t*.1,.11,.18,silver,null,nut)
    }
    // Vertical tie bars and bolted yokes visible on both sides.
    for(const t of sides) {
      const px=3.57*s, z=t*1.92
      p.box(px,4.73,z,.42,6.42,.46,zinc)
      m.box(px,4.73,z+.236*t,.24,5.68,.07,shadow)
      p.drum(px,4.79,z+.29*t,.068,6.85,rim)
      for(const y of [1.53,7.91]) p.drum(px,y,z+.29*t,.152,.23,iron,null,nut)
    }
  }
  for(const y of [1.59,7.83]) {
    m.box(0,y,0,8.49,.51,4.53,shadow)
    for(const t of sides) {
      p.box(0,y+t*.275,0,8.77,.12,4.95,silver)
      p.box(0,y,t*2.292,8.48,.37,.069,iron)
      for(const x of [-3.77,-2.73,-1.36,0,1.36,2.73,3.77]) {
        p.box(x,y,t*2.364,.092,.48,.2,zinc)
        p.drum(x,y,2.482*t,.085,.067,rim,alongZ,nut)
      }
    }
  }
  m.box(0,8.19,0,8.94,.1,5.06,zinc)
  p.box(0,8.269,0,9.04,.075,5.15,silver)
  for(const sign of sides) for (const x of [-4.1,-2.94,-1.49,0,1.49,2.94,4.1]) {
    m.drum(x,8.333,2.24*sign,.137,.074,iron)
    p.drum(x,8.404,2.24*sign,.091,.114,rim,null,nut)
  }
}

function porcelain(m,p,red) {
  const profile=[new THREE.Vector2(.393,0)]
  for(let i=0;i<10;i++) {
    const r=.69-i*.009, y=i*.336
    for(const [a,b] of [[.401,.027],[r-.07,.035],[r,.081],[r-.011,.139],
                        [.432,.238],[.397,.276],[.397,.33]]) {
      profile.push(new THREE.Vector2(a,y+b))
    }
  }
  const bushing=new THREE.LatheGeometry(profile,28)
  for(const x of [-3,0,3]) {
    m.drum(x,8.401,0,.981,.184,iron)
    p.drum(x,8.541,0,.87,.11,silver)
    m.drum(x,8.708,0,.562,.257,shadow)
    p.drum(x,8.84,0,.61,.111,rim)
    for(let i=0;i<8;i++) {
      const a=tau*i/8
      p.drum(x+.739*Math.cos(a),8.67,.739*Math.sin(a),.083,.142,zinc,null,nut)
    }
    red.add(bushing,x,8.89,0,1,1,1,0xae211a)
    m.drum(x,12.23,0,.421,.115,0x702027)
    p.drum(x,12.34,0,.443,.12,silver)
    p.drum(x,12.51,0,.28,.25,brass,null,nut)
    p.drum(x,12.68,0,.328,.122,rim)
    m.drum(x,12.844,0,.193,.312,zinc)
    p.drum(x,12.886,0,.225,.103,rim,null,nut)
    // Secondary terminals on the near edge of the cover.
    m.drum(x,8.42,1.73,.39,.22,iron)
    p.drum(x,8.77,1.73,.258,.58,silver)
    p.drum(x,9.11,1.73,.319,.121,rim)
    p.drum(x,9.286,1.73,.133,.25,brass,null,nut)
  }
}

function cooling(m,p) {
  for (const s of sides) {
    const x=s*5.51
    for(const y of [2.09,7.02]) {
      m.box(x,y,0,2.14,.217,6.04,iron)
      p.box(x,y+(y<3?-.12:.12),0,2.29,.084,6.21,silver)
      p.drum(x,y+(y<3?-.34:.34),0,.176,5.63,zinc,alongZ)
      for(const t of sides) {
        p.drum(s*4.61,y+(y<3?-.34:.34),t*2.66,.155,1.96,zinc,alongX)
        p.drum(s*4.27,y+(y<3?-.34:.34),t*2.66,.252,.147,rim,alongX)
        p.drum(s*3.91,y+(y<3?-.34:.34),t*2.38,.161,.79,iron,alongZ)
      }
    }
    m.box(x,4.552,0,2.053,4.831,5.107,navy)
    for(let j=-4;j<=4;j++) {
      const a=x+j*.251
      m.box(a,4.535,0,.121,4.811,5.903,iron)
      for (const t of sides) p.box(a,4.535,2.97*t,.083,4.8,.058,silver)
    }
    for(let j=-9;j<=9;j++) {
      const z=j*.29
      m.box(x+s*1.103,4.54,z,.237,4.794,.104,iron)
      p.box(x+s*1.24,4.54,z,.047,4.777,.089,zinc)
    }
    for(const y of [2.49,6.58]) {
      m.box(x+s*1.29,y,0,.11,.158,5.71,zinc)
      for(const z of [-2.57,0,2.57]) p.drum(x+s*1.39,y,z,.091,.11,rim,alongX,nut)
    }
    for(const z of [-2.35,2.35]) {
      m.box(x,.519,z,1.23,.227,.95,iron)
      m.box(x,1.279,z,.68,1.311,.5,zinc)
      p.box(x,1.803,z,1.114,.176,.78,silver)
    }
    p.pipe([[s*3.78,7.8,-1.77],[s*4.16,7.8,-2.67],[s*4.34,7.65,-3.37],
      [s*4.34,7.36,-3.52],[s*4.34,1.99,-3.52],[s*4.34,1.69,-3.33],
      [s*4.34,1.69,-2.63]],.098,silver)
    for(const y of [2.18,4.54,7.08]) m.drum(s*4.34,y,-3.52,.154,.213,iron,null,nut)
  }
}

// Horizontal oil conservator with saddles, inspection covers, breather
// and a mechanical level indicator.
function conservator(m,p) {
  const x=5.81,y=9.57
  p.drum(x,y,0,1.277,5.76,silver,alongZ,disc)
  for(const s of sides) {
    const z=s*1.79
    m.box(x,7.53,z,2.12,.156,.604,zinc)
    for(const t of sides) {
      m.box(x+.753*t,8.074,z,.289,.99,.319,iron)
      p.drum(x+.918*t,7.661,z,.079,.092,rim,null,nut)
    }
    m.drum(x,y,z,1.319,.229,iron,alongZ,disc)
    p.drum(x,y,z,1.334,.112,rim,alongZ,disc)
    m.drum(x,y,2.846*s,1.366,.185,iron,alongZ,disc)
    p.drum(x,y,2.954*s,1.362,.082,rim,alongZ,disc)
    m.drum(x,y,3.011*s,1.154,.08,shadow,alongZ,disc)
    p.drum(x,y,3.079*s,1.105,.096,silver,alongZ,disc)
    for(let i=0;i<14;i++) {
      const a=i*tau/14
      m.drum(x+1.234*Math.sin(a),y+1.234*Math.cos(a),3.046*s,.077,.119,iron,alongZ,nut)
    }
  }
  p.drum(x,10.953,-1,.272,.32,iron)
  p.drum(x,11.122,-1,.339,.13,rim,null,nut)
  p.drum(x,y,-3.253,.44,.31,zinc,alongZ)
  p.pipe([[x,y,-3.328],[x,y,-3.773],[5.51,y,-4.062],[4.97,9.33,-4.11],
    [4.57,8.56,-4.11],[4.15,8.23,-4.11],[2.62,8.23,-4.1],
    [2.27,8.23,-3.77],[2.27,8.23,-2.17]],.155,silver)
  for(const a of [3.09,3.92]) p.drum(a,8.23,-4.11,.259,.123,iron,alongX)
  m.drum(3.5,8.23,-4.11,.303,.49,zinc,alongX)
  m.drum(x,y,3.176,.503,.139,shadow,alongZ,disc)
  p.drum(x,y,3.254,.421,.061,0xf9ecd5,alongZ,disc)
  const axis = new THREE.Vector3(0,0,1)
  for(let i=-4;i<=4;i++) {
    const a=i*Math.PI/6
    m.box(x+.326*Math.sin(a),y+.326*Math.cos(a),3.296,.038,.091,.015,
      i===4 ? 0xca2211 : navy,new THREE.Quaternion().setFromAxisAngle(axis,-a))
  }
  m.box(x+.078,y+.098,3.325,.053,.302,.02,0xc32613,new THREE.Quaternion().setFromAxisAngle(axis,-.68))
  m.drum(x,y,3.341,.071,.044,navy,alongZ)
}

function prototype() {
  const frame=batch(),steel=batch(),red=batch(),copper=batch()
  enclosure(frame,steel)
  chassis(frame,steel)
  windings(frame,steel,copper)
  cooling(frame,steel)
  conservator(frame,steel)
  porcelain(frame,steel,red)
  return [
    frame.mesh('Enclosure and chassis',{metalness:.36,roughness:.48}),
    steel.mesh('Galvanized fittings',{metalness:.61,roughness:.256}),
    copper.mesh('Copper windings',{metalness:.79,roughness:.235,emissive:0xfa4705,emissiveIntensity:.088}),
    red.mesh('Ceramic bushings',{metalness:.09,roughness:.21}),
    contactShadows(),
    wireMesh()
  ]
}

export function roomTransformers({scene,devices,register,glow,slots}) {
  let parts
  for (const device of devices) {
    if (device.type !== '变压器' || !slots.has(device.id)) continue
    const {x,z,scale} = slots.get(device.id)
    const group = new THREE.Group()
    group.name = device.name || device.id
    group.position.set(x,0,z)
    group.scale.setScalar(scale)
    parts ??= prototype()
    for (const part of parts) {
      const mesh=part.clone()
      mesh.raycast=part.raycast
      group.add(mesh)
    }
    scene.add(group)
    register(device.id,group,[x,12.9*scale,z])
    for (const s of sides) glow(x+s*1.72*scale,4.7*scale,z+1.53*scale,4.13*scale,0xff740b,.17)
  }
}
