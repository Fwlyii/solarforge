import * as THREE from 'three'

// Coordinates on the property plan are X/Z in metres, with finished grade at Y = 0.
const TAU = Math.PI * 2
const { sin, cos, floor, hypot } = Math
function randomStream(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function bitmap(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d', { alpha: false })
}

function texture(ctx, repeat = false) {
  const map = new THREE.CanvasTexture(ctx.canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  if (repeat) map.wrapS = THREE.RepeatWrapping
  return map
}

// Walk clockwise as seen from above. Normal vectors point out over the cut face.
function perimeter(x, z, radius, spacing) {
  const path = []
  function put(px, pz, nx, nz) {
    const prev = path.at(-1)
    path.push({ x:px, z:pz, nx, nz,
      d:prev ? prev.d + hypot(px - prev.x, pz - prev.z) : 0 })
  }
  for (let side = 0; side < 4; side++) {
    const a = (side - 1) * Math.PI / 2
    const nx = cos(a), nz = sin(a)
    const straight = 2 * ((side % 2 ? z : x) - radius)
    const cx = nx * (x - radius), cz = nz * (z - radius)
    const cuts = Math.ceil(straight / spacing)
    for (let j = 0; j < cuts; j++) {
      const s = straight * (j / cuts - .5)
      put(cx + nx * radius - nz * s, cz + nz * radius + nx * s, nx, nz)
    }
    const steps = Math.ceil(radius * Math.PI / (2 * spacing))
    for (let j = 0; j < steps; j++) {
      const turn = a + j * Math.PI / (2 * steps)
      put(cx - nz * straight / 2 + radius * cos(turn),
          cz + nx * straight / 2 + radius * sin(turn), cos(turn), sin(turn))
    }
  }
  const first = path[0]
  put(first.x, first.z, first.nx, first.nz)
  return path
}

function lampPositions() {
  const lamps = []
  for (const x of [-34, -17, 1, 17, 36]) {
    lamps.push([x, 27.52, 0, 1], [x, -27.52, 0, -1])
  }
  for (const z of [-16, 0, 17]) {
    lamps.push([-41.56, z, -1, 0], [46.04, z, -1, 0])
  }
  lamps.push([8.17, -14, 1, 0], [8.17, 12.4, 1, 0])
  return lamps
}

// Diffuse light pools are baked into a separate emission map. This keeps all
// the roadside fixtures affordable without 18 additional real-time lights.
function siteMaps(lamps) {
  const rand = randomStream(8823)
  const lawn = bitmap(2048, 1472)
  const light = bitmap(1024, 736)
  for (const c of [lawn, light]) {
    c.translate(c.canvas.width / 2, c.canvas.height / 2)
    c.scale(c.canvas.width / 100, c.canvas.height / 72)
  }
  const gradient = lawn.createLinearGradient(-42, -28, 41, 34)
  gradient.addColorStop(0, '#4a652d')
  gradient.addColorStop(.68, '#6a7f38')
  gradient.addColorStop(1, '#4d6e39')
  lawn.fillStyle = gradient
  lawn.fillRect(-50, -36, 100, 72)
  for (let i = 0; i < 1200; i++) {
    const x = rand()*100 - 50, z = rand()*72 - 36
    lawn.fillStyle = rand() < .5 ? '#d2c7651c' : '#193d2a26'
    lawn.beginPath()
    lawn.ellipse(x,z,.3 + rand()*3.8,.2 + rand()*1.8,rand()*TAU,0,TAU)
    lawn.fill()
  }
  lawn.fillStyle = '#d5df9021'
  for (let x = -41; x < 7; x += 4.8) lawn.fillRect(x, -27, 2.4, 54)
  // Raised concrete apron with expansion joints and contact shadow at the control building.
  lawn.fillStyle = '#596462'
  lawn.fillRect(16, 8.8, 25.8, 19.4)
  for (let i = 0; i < 13; i++) {
    for (let j = 0; j < 10; j++) {
      const b = 124 + floor(rand() * 11)
      lawn.fillStyle = 'rgb('+b+','+(b+7)+','+(b+10)+')'
      lawn.fillRect(16 + i*1.98, 8.8 + j*1.94, 1.95, 1.91)
    }
  }
  // Raised planters beneath the planting beds in forest.js.
  for (const [x,z,w,d] of [[15.4,8.4,3.7,2.6],[15.4,19.5,2.4,6.8],[20.5,8.2,7.2,1.45],
    [31,8.2,9.1,1.45],[39.5,11.5,1.55,3.35],[39.5,20.8,1.55,4.15],
    [17.9,25.3,4.9,1.57],[34.5,25.3,4.9,1.57]]) {
    lawn.fillStyle = '#bbc2b8'
    lawn.fillRect(x-.12,z-.12,w+.24,d+.24)
    lawn.fillStyle = '#3e602d'
    lawn.fillRect(x,z,w,d)
  }
  lawn.save()
  lawn.shadowBlur = 26
  lawn.shadowOffsetX = -6
  lawn.shadowOffsetY = 9
  lawn.shadowColor = 'rgba(0,15,30,.86)'
  lawn.fillStyle = '#203038'
  lawn.fillRect(19.7, 11.9, 18.6, 12.3)
  lawn.restore()
  // Three roads share each paving pass, keeping the junctions free of spurious curbs.
  function roads(extra, color) {
    lawn.strokeStyle = color
    lawn.lineWidth = 4 + extra
    lawn.beginPath()
    lawn.roundRect(-44,-30,88,60,5.8)
    lawn.stroke()
    lawn.lineWidth = 3 + extra
    lawn.beginPath()
    lawn.moveTo(10,-30); lawn.lineTo(10,30)
    lawn.stroke()
    lawn.lineWidth = 2.8 + extra
    lawn.beginPath()
    lawn.moveTo(10,4); lawn.lineTo(44,4)
    lawn.stroke()
  }
  roads(.85,'#26382faa')
  roads(.4,'#b8c4bf')
  roads(.12,'#64716c')
  roads(0,'#3e4853')
  roads(-.34,'#d3d4bd')
  roads(-.52,'#4a525e')
  lawn.strokeStyle = '#dacca499'
  lawn.lineWidth = .092
  lawn.setLineDash([1.5, 1.5])
  lawn.beginPath()
  lawn.roundRect(-44,-30,88,60,5.8)
  lawn.moveTo(10,-27.7); lawn.lineTo(10,2.1)
  lawn.moveTo(10,5.9); lawn.lineTo(10,27.7)
  lawn.moveTo(11.8,4); lawn.lineTo(41.9,4)
  lawn.stroke()
  lawn.setLineDash([])
  lawn.fillStyle = '#dedecdcf'
  for (let i=0; i<6; i++) {
    lawn.fillRect(27.6+i*.5,28.52,.26,2.96)
    lawn.fillRect(8.95,7.2+i*.48,2.1,.23)
  }
  for (const x of [-45.71,45.71]) for (let z=-22; z<24; z+=8) {
    lawn.fillStyle = '#202f3c'
    lawn.fillRect(x-.11,z,.22,.66)
  }
  // A single pixel pass adds fine aggregate to the asphalt and coarse noise to the turf.
  const pixels = lawn.getImageData(0,0,lawn.canvas.width,lawn.canvas.height)
  const rgb = pixels.data
  for (let i=0; i<rgb.length; i+=4) {
    const change = (rand()-.5) * (rgb[i+1] > rgb[i+2] + 24 ? 61 : 17)
    rgb[i] += change; rgb[i+1] += change; rgb[i+2] += change
  }
  lawn.putImageData(pixels,0,0)
  function pool(x,z,r,hot) {
    const g = light.createRadialGradient(x,z,0,x,z,r)
    g.addColorStop(0,hot)
    g.addColorStop(.33,'#9c591e')
    g.addColorStop(.72,'#3a1b0a')
    g.addColorStop(1,'#00000000')
    light.fillStyle=g
    light.fillRect(x-r,z-r,2*r,2*r)
  }
  light.globalCompositeOperation='lighter'
  for (const [x,z,dx,dz] of lamps) pool(x+dx*1.34,z+dz*1.34,4.65,'#edac5f')
  for (const x of [22.1,26,29.6,33,36]) pool(x,24,3.85,'#eeb174')
  for (const z of [14,17,20,22]) pool(38.2,z,3.3,'#bd803d')
  return { map:texture(lawn), emissiveMap:texture(light) }
}

function groundGeometry(rim) {
  const v = [0,0,0], uv = [.5,.5], index = []
  rim.forEach(({x,z},i) => {
    v.push(x,0,z)
    uv.push(.5+x/100,.5-z/72)
    if (i) index.push(0,i+1,i)
  })
  return surface(v,uv,index)
}

function surface(v,uv,index,colors) {
  const mesh = new THREE.BufferGeometry()
  mesh.setAttribute('position',new THREE.Float32BufferAttribute(v,3))
  mesh.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  if (colors) mesh.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  mesh.setIndex(index)
  mesh.computeVertexNormals()
  return mesh
}

// A textured, inset glass section between the turf and the fractured rock.
function bandTexture() {
  const c = bitmap(1536,128)
  const grad = c.createLinearGradient(0,0,0,128)
  const stops = [
    [0,'#273f2b'], [.073,'#506e39'], [.13,'#122531'], [.17,'#0b466e'],
    [.22,'#19a7bf'], [.25,'#064f84'], [.53,'#022850'], [.69,'#075ba6'],
    [.84,'#009feb'], [.93,'#41efff'], [.964,'#c0ffff'], [1,'#1bd9f9'],
  ]
  for (const [y,tint] of stops) grad.addColorStop(y,tint)
  c.fillStyle = grad
  c.fillRect(0,0,1536,128)
  const rand = randomStream(319)
  c.globalCompositeOperation = 'lighter'
  for (let i=0; i<450; i++) {
    c.fillStyle = rand()<.5 ? '#19aaff0f' : '#5beafb08'
    c.fillRect(rand()*1536,22,rand()*14,100)
  }
  for (let x=0; x<1536; x+=64) {
    c.fillStyle = '#20a4f865'
    c.fillRect(x,23,1.6,101)
    if (x%256 === 0) {
      const g = c.createLinearGradient(x-47,0,x+47,0)
      g.addColorStop(0,'#00000000')
      g.addColorStop(.5,'#20baff7c')
      g.addColorStop(1,'#00000000')
      c.fillStyle = g
      c.fillRect(x-47,22,94,104)
      c.fillStyle = '#55e4ff88'
      c.fillRect(x-2,25,4,102)
    }
  }
  for (const y of [47,72,97]) {
    c.fillStyle = '#1497df3f'
    c.fillRect(0,y,1536,1)
  }
  return texture(c,true)
}

// Tileable, multi-scale rock grain. The same signal supplies bump relief.
function rockTexture() {
  const c = bitmap(768,160), rand = randomStream(754)
  const image = c.createImageData(768,160)
  const layers = []
  for (let scale=3; scale<=96; scale*=2) {
    const w = 768/scale, h = Math.ceil(160/scale)+1
    const table = Float32Array.from({length:w*h},()=>rand()-.5)
    layers.push((x,z) => {
      const sx = x/scale, sz = z/scale
      const ix = floor(sx), iz = floor(sz)
      const a = iz*w+ix, b = iz*w+(ix+1)%w
      const f = sx-ix, g = sz-iz
      return (table[a]*(1-f)+table[b]*f)*(1-g)+(table[a+w]*(1-f)+table[b+w]*f)*g
    })
  }
  for (let y=0; y<160; y++) for (let x=0; x<768; x++) {
    const i = (x+y*768)*4
    let n = (rand()-.5)*52
    for (const layer of layers) n += 67 * layer(x,y)
    const crack = 1-Math.min(1,Math.abs(layers[3](x,y)*17+layers[1](x,y)*2))
    const value = 167+n-crack*88
    image.data[i] = value*.88
    image.data[i+1] = value*.95
    image.data[i+2] = value
    image.data[i+3] = 255
  }
  c.putImageData(image,0,0)
  return texture(c,true)
}

function sideGeometry(rim, rock) {
  const rand = randomStream(234)
  const v = [], uv = [], indices = [], tint = []
  const n = rim.length
  const heights = rock ? [-2.02,-2.4,-2.85,-3.48,-4.22,-4.93,-5.68,-6.49,-6.87] : [0,-.35,-.55,-1.94,-2.08]
  const erosion = rock ? [.06,.13,.24,.31,.6,.8,1.38,2.1,2.86] : [0,.01,-.05,-.04,.055]
  const colors = ['#57ffff','#16d5ff','#469bd4','#6486ac','#60809c','#5e7891','#4f617a','#2e445e','#233048']
    .map(s=>new THREE.Color(s))
  for (let j=0; j<heights.length; j++) {
    const depth = heights[j]
    // Duplicate seam vertices share exact positions, but independent U coordinates.
    for (let i=0; i<n; i++) {
      const p = rim[i]
      const u = p.d/rim.at(-1).d
      const rough = rock && j > 0
      const amp = Math.min(1,j*.32)
      const f = p.d*.47
      const strata = sin(f)*.5 + .32*sin(f*2.61) + .18*cos(f*4.7)
      const recess = erosion[j] + (rough ? amp*(strata + (rand()-.5)*1.36) : 0)
      const slip = rough ? (rand()-.5)*.46 : 0
      const y = depth + (rough ? amp*(.35*sin(f*.43) + .65*(rand()-.5)) : 0)
      if (i === n-1) {
        v.push(v[3*j*n],v[3*j*n+1],v[3*j*n+2])
      } else {
        v.push(p.x - p.nx*recess - p.nz*slip, y, p.z - p.nz*recess + p.nx*slip)
      }
      uv.push(u * (rock?15:6), rock ? 1-j/(heights.length-1) : 1+depth/2.08)
      if (rock) {
        const k = .7 + rand()*.74
        const color = colors[j]
        tint.push(k*color.r,k*color.g,k*color.b)
      }
      if (i && j) {
        const a = j*n+i, b = a-n
        if (rough && rand()>.5) indices.push(b-1,b,a-1, a-1,b,a)
        else indices.push(b-1,b,a, b-1,a,a-1)
      }
    }
  }
  if (rock) {
    const bottom = v.length/3
    v.push(0,-6.2,0); uv.push(0,0); tint.push(.01,.02,.03)
    for (let i=bottom-n; i<bottom-1; i++) indices.push(bottom,i,i+1)
  }
  return surface(v,uv,indices,rock ? tint : null)
}

// One box instance buffer per finish. Every rail, mullion, sunshade and street
// light shares one of these batches instead of adding another draw call.
function boxBatch() {
  const entries = []
  const matrix = new THREE.Matrix4()
  function box(x,y,z,w,h,d,color,angle=0) {
    matrix.makeRotationY(angle)
    matrix.scale(new THREE.Vector3(w,h,d))
    matrix.setPosition(x,y,z)
    entries.push([matrix.clone(),color])
  }
  box.finish = (parent, name, material, cast = true) => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(),material,entries.length)
    mesh.name = name
    const tint = new THREE.Color()
    entries.forEach(([m,color],i)=>{
      mesh.setMatrixAt(i,m)
      mesh.setColorAt(i,tint.set(color))
    })
    mesh.castShadow = cast
    mesh.receiveShadow = cast
    parent.add(mesh)
  }
  return box
}

function fenceAndLighting({metal,steel,glint}, lamps, glow) {
  const rail = perimeter(46.3,32.3,8.15,3.15)
  for (let i=1; i<rail.length; i++) {
    const a = rail[i-1], b = rail[i]
    const angle = -Math.atan2(b.z-a.z,b.x-a.x)
    const x = (a.x+b.x)/2, z = (a.z+b.z)/2
    const span = b.d-a.d
    metal(a.x,.69,a.z,.095,1.38,.095,0xaabcc8,angle)
    steel(a.x,.12,a.z,.22,.24,.22,0x697783,angle)
    metal(x,1.31,z,span+.02,.071,.071,0xe5edf0,angle)
    steel(x,.3,z,span+.02,.052,.052,0x8798a7,angle)
    steel(x,.85,z,span+.02,.029,.029,0xa8b6c0,angle)
  }
  for (const [x,z,dx,dz] of lamps) {
    const ax = x+dx*.82, az = z+dz*.82
    const angle = dz ? Math.PI/2 : 0
    steel(x,.18,z,.29,.36,.29,0x738192)
    metal(x,2.15,z,.11,4.3,.11,0x94a5b6)
    metal(x+dx*.43,4.24,z+dz*.43,.9,.09,.09,0xa1aebe,angle)
    steel(ax,4.24,az,.65,.135,.32,0x384c5b,angle)
    glint(ax,4.12,az,.61,.12,.29,0xffefb2,angle)
    glow(ax,4.36,az,5.4,0xffac37,1.21)
    glow(ax,4.36,az,1.7,0xffedb8,1)
  }
}

// A panoramic office interior, with low partitions, window shades, desks and ceiling lights.
function officeMap() {
  const c = bitmap(1536,192)
  const rand = randomStream(275)
  for (let i=0; i<12; i++) {
    const x = i*128
    const g = c.createLinearGradient(0,0,0,192)
    const cool = i===2 || i===9
    g.addColorStop(0,cool?'#264267':'#753e21')
    g.addColorStop(.28,cool?'#698da2':'#ffc36e')
    g.addColorStop(.64,cool?'#466485':'#fed594')
    g.addColorStop(1,cool?'#213048':'#935a32')
    c.fillStyle=g; c.fillRect(x,0,128,192)
    c.fillStyle=cool?'#c9eaff':'#fff9d2'
    c.fillRect(x+24,26,78,7)
    c.fillStyle='#322d308c'
    c.fillRect(x+12,40,4,105)
    c.fillRect(x+rand()*39,126,87,10)
    c.fillRect(x+rand()*46,102,37,26)
    if (rand()<.5) {
      c.fillStyle='#363b497d'
      c.fillRect(x+89,77,36,67)
    }
    const shade = floor(rand()*5)
    c.fillStyle = '#514c4b75'
    for (let k=0;k<shade;k++) c.fillRect(x,k*9,128,7)
    c.fillStyle='#1c2f443b'
    c.beginPath()
    c.moveTo(x,0); c.lineTo(x+93,0); c.lineTo(x+34,192); c.lineTo(x,192)
    c.fill()
  }
  return texture(c,true)
}

function controlBuilding(root, {metal,steel,stone,glint}, glow) {
  const silver=0xd7e0e3, white=0xeaeff2, blue=0x2b4a64, zinc=0x8394a4
  stone(29,.15,18,19.3,.3,12.9,0x89959d)
  stone(29,3.02,18,17.88,5.46,11.4,0x4f6073)
  // Boundary louvres, aluminium corner cassettes and continuous floor transoms.
  for (const sx of [-1,1]) for (const sz of [-1,1]) {
    stone(29+sx*8.67,3.03,18+sz*5.34,1.57,5.49,1.69,silver)
  }
  for (const y of [.55,3.06,5.62]) {
    metal(29,y,18,18.88,.25,12.34,y===3.06?0x727f91:silver)
    steel(29,y-.16,18,18.76,.09,12.27,blue)
  }
  const glass = new THREE.MeshStandardMaterial({
    map:officeMap(),color:0xffedcf,emissive:0xffebcc,emissiveIntensity:.84,
    metalness:.11,roughness:.27,envMapIntensity:.48,
  })
  glass.emissiveMap=glass.map
  const v=[], uv=[], indices=[]
  for (let side=0; side<4; side++) {
    const front = side===0
    const angle=side*Math.PI/2
    const nx=sin(angle), nz=cos(angle), bx=cos(angle), bz=-sin(angle)
    const half=side%2 ? 4.54 : 8.04, outward=side%2 ? 9.13 : 5.89
    const count=side%2 ? 6 : 10
    for (let level=0;level<2;level++) {
      const lo=.65+level*2.5, hi=lo+2.32
      const k=v.length/3
      for (const [s,y] of [[-half,lo],[half,lo],[half,hi],[-half,hi]]) {
        v.push(29+nx*outward+bx*s,y,18+nz*outward+bz*s)
      }
      const start=(side+level*4)/12, end=start+count/12
      uv.push(start,0,end,0,end,1,start,1)
      indices.push(k,k+1,k+2,k,k+2,k+3)
      for (let j=0;j<=count;j++) {
        const s=half*(j*2/count-1)
        const w=front && (j===4||j===6) ? .19 : .092
        steel(29+nx*outward+bx*s,lo+1.14,18+nz*outward+bz*s,w,2.38,.22,blue,angle)
      }
      metal(29+nx*(outward+.035),lo+1.78,18+nz*(outward+.035),2*half,.061,.15,zinc,angle)
    }
  }
  const windows=new THREE.Mesh(surface(v,uv,indices),glass)
  windows.name='Station • illuminated curtain walls'
  root.add(windows)
  // Suspended front canopy and a recessed, glazed vestibule with luminous soffit.
  stone(29,.12,25.28,5.92,.24,1.94,0x99a5ae)
  stone(29,.25,24.91,5.47,.24,1.66,0xb5c0c7)
  metal(29,3.12,24.7,5.57,.28,2.17,white)
  steel(29,2.94,24.78,5.21,.12,2.07,blue)
  glint(29,2.85,25.72,4.77,.08,.11,0xffefa8)
  for (const x of [26.75,31.25]) {
    metal(x,1.64,25.22,.17,2.58,.17,silver)
    glow(x,2.72,25.45,2.65,0xffb55e,.66)
  }
  for (const x of [28.82,29.18]) metal(x,1.42,24.06,.055,.71,.08,white)
  for (const x of [26.3,31.7]) for (const z of [26.1,27.3]) {
    steel(x,.32,z,.19,.64,.19,blue)
    glint(x,.58,z,.2,.12,.2,0xffd679)
  }

  // Exposed flat roof, folded edge flashings, a glazed skylight and HVAC plant.
  stone(29,5.93,18,19.48,.58,12.96,white)
  metal(29,6.23,18,18.96,.075,12.52,0x8595a9)
  for (let i=0;i<8;i++) {
    steel(21.2+i*2.24,6.28,18,.036,.018,11.92,0x516980)
  }
  for (const sign of [-1,1]) {
    stone(29,6.32,18+sign*6.26,19.48,.35,.47,silver)
    stone(29+sign*9.5,6.32,18,.47,.35,12.57,silver)
    metal(29,6.53,18+sign*6.29,19.55,.085,.5,white)
    metal(29+sign*9.52,6.53,18,.5,.085,12.27,white)
  }
  metal(29.2,6.39,19.6,8.2,.28,3.74,zinc)
  steel(29.2,6.55,19.6,7.95,.1,3.53,0x355373)
  for (let j=0; j<=6; j++) metal(25.21+j*1.33,6.63,19.6,.073,.07,3.63,silver)
  metal(29.2,6.64,19.6,8.11,.07,.071,silver)
  for (const x of [22.6,25.7]) {
    steel(x,6.41,14.6,2.78,.26,2.1,blue)
    stone(x,6.98,14.6,2.61,.98,1.94,0xb7c2cd)
    for (let j=0; j<6; j++) steel(x,6.65+j*.121,15.585,2.24,.068,.078,0x54637a)
    steel(x,7.49,14.6,2.29,.05,1.65,0x516170)
    for (let j=0; j<9; j++) metal(x-.98+j*.245,7.54,14.6,.068,.048,1.65,zinc)
  }
  metal(30.44,6.54,14.59,6.73,.5,.74,silver)
  metal(34.19,6.54,15.5,.75,.5,2.61,silver)
  for (let i=0;i<6;i++) steel(27.54+i*1.16,6.54,14.59,.054,.52,.78,zinc)
}

export function terrain({scene,glow}) {
  const root = new THREE.Group()
  root.name = 'Station • foundations / access / control building'
  scene.add(root)
  const lamps = lampPositions()
  // Radius matches the planting path and optical framing. The maximum inset
  // stays just inside the first grass row, so no trunks overhang the edge.
  const rim = perimeter(50,36,7,.76)
  for (const p of rim) {
    const s = p.d/rim.at(-1).d*TAU
    const t = .19 + .075*sin(9*s) + .069*cos(18*s) + .04*sin(34*s)
    p.x -= t*p.nx
    p.z -= t*p.nz
  }
  function add(name, geometry, material) {
    const m = new THREE.Mesh(geometry,material)
    m.name=name
    root.add(m)
    return m
  }
  add('Grass / roads / apron',groundGeometry(rim),new THREE.MeshStandardMaterial({
    ...siteMaps(lamps),color:0xbcc6dc,roughness:.89,metalness:.03,emissive:0xfff0e3,emissiveIntensity:1.1,
  })).receiveShadow=true
  add('Illuminated cut section',sideGeometry(rim,false),new THREE.MeshBasicMaterial({
    map:bandTexture(),toneMapped:false,
  }))
  const rock = rockTexture()
  add('Basalt foundation',sideGeometry(rim,true),new THREE.MeshStandardMaterial({
    map:rock,bumpMap:rock,bumpScale:.19,vertexColors:true,flatShading:true,
    roughness:.92,metalness:.07,emissive:0x06112a,emissiveIntensity:.55,
  }))
  const batches = { metal:boxBatch(), steel:boxBatch(), stone:boxBatch(), glint:boxBatch() }
  fenceAndLighting(batches,lamps,glow)
  controlBuilding(root,batches,glow)
  batches.metal.finish(root,'Aluminium trim',new THREE.MeshStandardMaterial({metalness:.52,roughness:.34}))
  batches.steel.finish(root,'Painted steel',new THREE.MeshStandardMaterial({metalness:.32,roughness:.53}))
  batches.stone.finish(root,'Architectural panels',new THREE.MeshStandardMaterial({roughness:.73,metalness:.06}))
  batches.glint.finish(root,'Warm fixtures',new THREE.MeshBasicMaterial({toneMapped:false}),false)
  for (const i of [.035,.29,.51,.59,.74,.86]) {
    const p=rim[floor(i*rim.length)]
    glow(p.x+p.nx*.08,-2.04,p.z+p.nz*.08,4.8,0x08ccff,.54)
  }
  return root
}
