import * as THREE from 'three'

const tau = Math.PI * 2
const { sin, cos, min, max } = Math

// Stable positions and textures when the scene is rebuilt. Never touch Math.random.
function sequence(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
}

// Paint a tapered twig (or leaf blade) into the texture. UV (0.5,0) is the stem.
function sprig(type) {
  const n = type === 'fir' ? 192 : 128
  const pixels = new Uint8Array(n * n * 4)
  const rand = sequence(n + 23)
  // Keep the transparent texels light so small leaves do not get black mip fringes.
  for (let i = 0; i < pixels.length; i += 4) pixels[i] = pixels[i+1] = pixels[i+2] = 205
  function stroke(x, y, u, v, width, tone) {
    const dx = u-x, dy = v-y, steps = Math.ceil(max(Math.abs(dx), Math.abs(dy))*n) || 1
    for (let j = 0; j <= steps; j++) {
      const t = j / steps, cx = (x+dx*t)*n, cy = (y+dy*t)*n
      const r = max(.55, width*n*(1-.78*t))
      const c = min(255, tone+24*t)
      for (let yy = max(0, Math.floor(cy-r)); yy <= min(n-1, cy+r); yy++) {
        for (let xx = max(0, Math.floor(cx-r)); xx <= min(n-1, cx+r); xx++) {
          if ((xx+.5-cx)**2 + (yy+.5-cy)**2 > r*r) continue
          const i = 4*(yy*n + xx)
          pixels[i] = c
          pixels[i+1] = c
          pixels[i+2] = c*.92
          pixels[i+3] = 255
        }
      }
    }
  }
  if (type === 'grass') {
    for (let i = 0; i < 68; i++) {
      const x = rand(), lean = (rand()-.5)*.29
      const h = (.32+.67*rand()) * (1-.5*Math.abs(x-.5))
      const c = 150+rand()*62
      stroke(x, 0, x+lean*.3, h*.63, .019, c)
      stroke(x+lean*.3, h*.63, x+lean, h, .009, c+28)
    }
  } else {
    const pine = type === 'fir'
    stroke(.5, 0, .5, .99, .048, 161)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 18; i++) {
        const y = (i+rand())/19, end = y + (.19+.13*rand())*(1-y)
        const span = (.76+.28*rand()) * min(.5, end*1.26, 1-end) * side
        const tone = 163 + rand()*48 + 18*y
        stroke(.5, y, .5+span, end, .025, tone)
        for (let j = 0; j < 13; j++) {
          const t = (j+rand())/13, x = .5+span*t, v = y+(end-y)*t
          const angle = (j%2 ? .9 : -.5) + rand()*.65
          const k = (.045+.063*rand()) * (1-.5*y)
          stroke(x, v, x+side*k*sin(angle), v+k*cos(angle), pine ? .011 : .024, tone+rand()*40-9)
        }
      }
    }
  }
  const map = new THREE.DataTexture(pixels, n, n)
  map.colorSpace = THREE.SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

function contactMap() {
  const size = 64, data = new Uint8Array(size*size*4).fill(255)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r2 = ((x-31.5)**2 + (y-31.5)**2) / 1024
      data[(x+y*size)*4+3] = 255 * max(0, 1-r2)**2.4
    }
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

function crown(type, seed) {
  const rand = sequence(seed)
  const xyz = [], colors = [], uv = [], indices = []
  const pine = type === 'fir'
  function vertex(x, y, z, u, v, light, warm = 1) {
    xyz.push(x, y, z)
    colors.push(light*warm, light, light*(1.16-.22*v))
    uv.push(u, v)
  }
  // A folded bough has a shaded stem, two drooping sides and a brighter tip.
  // The folds keep a substantial silhouette at grazing and overhead views.
  function bough(angle, y, radius, width, lift, sag, light) {
    const c = cos(angle), s = sin(angle), start = xyz.length/3
    const twist = (rand()-.5)*width*.58
    function at(length, height, side, u, v, tone, warm) {
      vertex(length*c+side*s, height, length*s-side*c, u, v, tone*light, warm)
    }
    at(0, y, 0, .5, 0, .29)
    at(radius*.49, y+.48*lift-sag, -width, 0, .46, .70)
    at(radius*.52, y+.52*lift-sag*.78, width, 1, .46, .81)
    at(radius, y+lift, twist, .5, 1, 1.25, 1.16)
    at(radius*.51, y+.53*lift+.012, twist*.35, .5, .46, 1.03)
    const a = start
    indices.push(a,a+1,a+4, a,a+4,a+2, a+4,a+1,a+3, a+4,a+3,a+2)
  }
  if (pine) {
    const broad = seed % 2 === 1
    // The bark samples the opaque base of the same texture as the foliage.
    for (let i = 0; i < 6; i++) {
      const a = tau*i/6
      vertex(.023*cos(a), 0, .023*sin(a), .5, .012, .15, 3.4)
      vertex(.005*cos(a), .94, .005*sin(a), .5, .012, .27, 3.2)
      const b = 2*i, next = (b+2)%12
      indices.push(b,b+1,next, next,b+1,next+1)
    }
    const tiers = broad ? 7 : 9
    for (let layer = 0; layer < tiers; layer++) {
      const t = layer/tiers, count = layer === tiers-1 ? 5 : 6
      const h = .23+t*.75
      const r = (broad ? .38 : .31) * (1-.87*t)**.73 * (.92+rand()*.14)
      for (let j = 0; j < count; j++) {
        const a = tau*j/count + layer*2.4 + rand()*.32
        const span = r*(.86+.25*rand())
        bough(a, h+rand()*.038, span, span*(.47+.15*rand()),
          .048-span*(.25+rand()*.28), span*(.12+rand()*.16)+.034*t, .81+t*.42+rand()*.22)
      }
    }
    for (let j = 0; j < 4; j++) bough(j*tau/4, .88, .042, .046, .12-rand()*.033, .017, 1.38)
  } else if (type === 'shrub') {
    for (let j = 0; j < 11; j++) {
      const spread = j < 7 ? .65+rand()*.35 : .18+rand()*.34
      bough(j*2.4, .04, spread, .49, 1-spread*.54+rand()*.12, .145, .9+rand()*.47)
    }
  } else {
    // Small clumps of blades leaning out in three different directions.
    for (let j = 0; j < 3; j++) {
      const a = j*tau/3, c = cos(a), s = sin(a), b = xyz.length/3
      for (const v of [0,1]) {
        for (const u of [0,1]) {
          const w = (u-.5)*1.42, d = v*.47
          vertex(c*d+s*w, v, s*d-c*w, u, v, v ? 1.49 : .47)
        }
      }
      indices.push(b,b+2,b+1, b+1,b+2,b+3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// Four straights and four quarter circles follow the rounded lip of the plinth.
const corner = 7*tau/4, length = 4*corner + 2*(86+58)
function alongRim(distance, inset) {
  let d = distance % length
  for (let i = 0; i < 4; i++) {
    const side = i%2 ? 58 : 86, halfDepth = i%2 ? 43 : 29
    if (d <= side+corner) {
      const a = i*tau/4
      const turn = max(0, d-side)/7
      const radius = 7 - min(inset, 3.05-.92*sin(turn*2))
      const x = min(d,side) - side/2 + radius*sin(turn)
      const z = -halfDepth - radius*cos(turn)
      return [x*cos(a)-z*sin(a), x*sin(a)+z*cos(a)]
    }
    d -= side+corner
  }
}

export function forest({ scene }) {
  const rand = sequence(3849)
  const firs = [[],[],[]], shrubs = [[],[]], grass = [], shadows = []
  const pineColors = [0x538343,0x4d753d,0x46734c,0x4e874d,0x62883e,0x708e3a]
  const bushColors = [0x66932f,0x789f37,0x598536,0x89a832,0x9aae32,0x4f813d]
  const pick = list => list[Math.floor(rand()*list.length)]
  function place(batch, x, z, h, r, palette) {
    batch.push([x,z,h,r,rand()*tau,pick(palette)])
  }
  function tree(x, z, h) {
    const radius = h*(.83+rand()*.27)
    place(pick(firs),x,z,h,radius,pineColors)
    shadows.push([x,z,1,radius*1.17,0])
  }
  function bush(x, z, h) {
    const radius = h*(.87+.55*rand())
    place(pick(shrubs),x,z,h,radius,bushColors)
    shadows.push([x,z,1,radius*2.9,0])
  }
  // Low, intermittent groups on the viewing side leave the road and doors clear.
  for (let s = .4; s < length; s += 1.43+rand()*1.18) {
    const [x,z] = alongRim(s, 1.34+rand()*1.08)
    const rear = z < -31 || x < -45
    const entry = x > 7 && z > 6
    const density = .13*sin(s*.29) + .07*cos(s*.77)
    if (rand() > (rear ? .93 : entry ? .27 : .60) + density) continue
    const h = 1.3 + (rear ? 4.3 : entry ? .94 : 1.86) * (.17+.83*rand())
    tree(x,z,h)
    if (rand() < (rear ? .33 : .12)) tree(...alongRim(s+.9, 2.85), 1.3+rand()*.83)
  }
  for (let s = 0; s < length; s += .44+rand()*.65) {
    const lush = sin(.42*s) + sin(.13*s+.3)
    const h = .34 + rand()*.55 + lush*.095
    bush(...alongRim(s, .75+rand()*2.12),h)
    if (lush > .64) bush(...alongRim(s+.39,.57+rand()*.8), h*.64)
  }
  for (let s = 0; s < length; s += .16+rand()*.28) {
    place(grass,...alongRim(s,.38+rand()*2.62), .28+.42*rand(), .61+rand()*.63, bushColors)
  }
  // Landscaping is confined to the main building's planting beds.
  for (const [x,z,h] of [[15.4,10,3.28],[17.2,9.45,2.35],[15.65,22.9,2.78],
    [17.1,24.3,1.94],[28.1,8.45,2.18],[36.8,8.47,2.89],[38.4,8.9,1.94]]) tree(x,z,h)
  for (const [x,z,dx,dz,n] of [[14.5,9.75,.86,0,5],[15.7,12,0,.84,5],[16.3,20.2,0,.88,7],
    [21.3,8.9,.93,0,7],[32,8.62,.86,0,9],[40.3,12.4,0,.86,3],[40.3,21.6,0,.86,4],
    [18.5,26,.84,0,5],[35.1,26,.87,0,5]]) {
    for (let i = 0; i < n; i++) bush(x+dx*i+rand()*.26, z+dz*i+rand()*.27, .45+rand()*.36)
  }

  const root = new THREE.Group()
  root.name = '周界林带与楼前绿化'
  const dummy = new THREE.Object3D()
  function instances(kind, geometry, material, items) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length)
    mesh.name = kind
    mesh.castShadow = kind === 'fir' || kind === 'shrub'
    mesh.receiveShadow = kind !== 'contact'
    items.forEach(([x,z,h,w,yaw,color],i) => {
      dummy.position.set(x, kind === 'contact' ? .019 : 0, z)
      dummy.rotation.y = yaw
      dummy.scale.set(w,h,w)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      if (color) mesh.setColorAt(i,new THREE.Color(color))
    })
    root.add(mesh)
  }
  for (const [kind, variants] of [['fir',firs], ['shrub',shrubs], ['grass',[grass]]]) {
    const material = new THREE.MeshLambertMaterial({
      map:sprig(kind), vertexColors:true, side:THREE.DoubleSide, alphaTest:.39,
    })
    variants.forEach((items,i) => instances(kind,crown(kind,312+i*37),material,items))
  }
  instances('contact', new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({
      map: contactMap(), color:0x031609, transparent:true, opacity:.72,
      depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
    }), shadows)
  scene.add(root)
  return root
}
