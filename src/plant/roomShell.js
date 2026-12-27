import * as T from 'three'

const { PI, sin, cos } = Math
const H = 17.5
const YELLOW = 0xffaf41, CYAN = 0x00dfff

// The same world coordinates drive hardware, baked penumbrae and the light bars.
const REAR = { width:97.4, lamps:[-20.35,18.8], tubes:[-38.5,-1.1,37.6],
  posts:[-48.25,-29.9,-10.8,9.4,28,48.25] }
const SIDE = { width:13, posts:[-6.15,6.15], tubes:[] }
function paper(w,h,span,height,up=false) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d',{ alpha:false })
  if (up) c.setTransform(w/span,0,0,-h/height,w/2,h)
  else c.setTransform(w/span,0,0,h/height,w/2,h/2)
  return c
}
function paint(c, x,y,w,h, color) {
  c.fillStyle = color
  c.fillRect(x,y,w,h)
}
function map(c, grain=0) {
  if (grain) {
    const { width:w, height:h } = c.canvas
    const pixels = c.getImageData(0,0,w,h)
    const rgb = pixels.data
    let seed=181
    for (let i=0;i<rgb.length;i+=4) {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0
      const n = (seed/4294967296-.5)*grain
      rgb[i] += n; rgb[i+1] += n; rgb[i+2] += n
    }
    c.putImageData(pixels,0,0)
  }
  const t = new T.CanvasTexture(c.canvas)
  t.colorSpace=T.SRGBColorSpace
  t.anisotropy=4
  return t
}
function wash(c,x,y,rx,ry,color) {
  c.save()
  c.translate(x,y); c.scale(rx,ry)
  c.globalCompositeOperation='lighter'
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,color)
  g.addColorStop(.29,color+'9c')
  g.addColorStop(.64,color+'36')
  g.addColorStop(1,color+'00')
  paint(c,-1,-1,2,2,g)
  c.restore()
}
function contact(c,x,y,w,h,r) {
  c.save()
  c.shadowColor='#020b14'
  c.shadowBlur=r*c.canvas.width/100
  paint(c,x,y,w,h,'#071622cb')
  c.restore()
}
function sheet(color,light,roughness,metalness) {
  return new T.MeshStandardMaterial({
    map:map(color,9),roughness,metalness,
    emissive:0xffffff,emissiveMap:map(light),emissiveIntensity:.95,
  })
}

function floorFinish() {
  const c=paper(2048,704,100,34)
  const l=paper(1024,352,100,34)
  paint(c,-50,-17,100,34,'#687687')
  for (let x=-50;x<50;x+=5) {
    for(let z=-17;z<17;z+=3.4) {
      const offset = Math.round(sin(x*11+z*4)*3)
      paint(c,x,z,5,3.4,'#142230')
      paint(c,x+.055,z+.055,4.93,3.33,'rgb('+(63+offset)+','+(80+offset)+','+(101+offset)+')')
      paint(c,x+.06,z+.06,4.92,.047,'#97b2cb4d')
      for (const dx of [.16,4.82]) paint(c,x+dx,z+.18,.075,.075,'#0b1b29')
    }
  }
  for (const [x,w,d] of [[-46,15,9],[-29,38,14],[11,35,8]]) {
    contact(c,x,-d/2,w,d,1.25)
  }
  // Yellow perimeter paint and diagonal hatching are flush with the paving.
  for (const z of [-7.35,7.35]) {
    paint(c,-29.45,z-.13,38.9,.26,'#f2ad23')
    for (const x of [-29.45,-13,5.4]) {
      paint(c,x,z-.21,4,.42,'#ffc13c')
      for (let i=0;i<7;i++) {
        c.save(); c.translate(x+i*.55,z-.21)
        c.transform(1,0,.68,1,0,0)
        paint(c,0,0,.24,.42,'#1e2832')
        c.restore()
      }
    }
  }
  for(const x of [-29.45,9.45]) paint(c,x-.11,-7.25,.22,14.5,'#dc8b1a')
  for(const x of [-48.65,48.65]) contact(c,x-.16,-15.5,.32,31,1.2)
  contact(c,-49,-16,98,.55,1.75)
  for (const x of REAR.lamps) {
    wash(l,x,-13.6,5,5,'#d57e35')
    wash(l,x,8,2.1,14,'#df8f4e')
  }
  for (const x of REAR.tubes) {
    wash(l,x,-14,8,6,'#0065a4')
    wash(l,x,7,4.8,11,'#005482')
  }
  for (const sign of [-1,1]) {
    wash(l,sign*47,-3,3.9,7.3,'#eea352')
    wash(l,sign*47,5,2.3,11,'#d6732b')
    wash(l,sign*49,13,7,4,'#006392')
  }
  return sheet(c,l,.34,.57)
}

function wallFinish({width:w, lamps, posts, tubes},side) {
  const pixels = side?384:2048
  const c=paper(pixels,384,w,H,true), l=paper(pixels/2,192,w,H,true)
  const pitch=w/(side?3:20)
  for(let i=0;i<(side?3:20);i++) {
    const x=i*pitch-w/2
    for(let j=0;j<5;j++) {
      const y=j*3.5, tint=Math.round(3*sin(i+j*29))
      paint(c,x,y,pitch,3.5,'#071627')
      paint(c,x+.045,y+.045,pitch-.06,3.44,'rgb('+(33+tint)+','+(52+tint)+','+(74+tint)+')')
      paint(c,x+.06,y+.05,pitch-.08,.042,'#7795b47a')
      for(const pos of [x+.16,x+pitch-.15]) {
        paint(c,pos,y+.17,.077,.077,'#839bab9c')
        paint(c,pos,y+3.34,.077,.077,'#192c3c')
      }
    }
  }
  for(const x of posts) contact(c,x-.38,0,.76,H,side?5:1.38)
  contact(c,-w/2,-.2,w,.5,side?4:1)
  contact(c,-w/2,H-.42,w,.5,side?4:1)
  for (const x of lamps) {
    const y=side?11.8:15.48
    wash(l,x,y,5,5.3,'#e98b2c')
    wash(l,x,y,2.5,2.3,'#ffdd76')
    wash(l,x,y-3,3.9,6.9,'#854510')
  }
  for (const x of tubes) {
    wash(l,x,15.45,7.4,3.4,'#007cce')
    wash(l,x,13.6,5.2,5.5,'#004782')
    wash(l,x,15.92,3.8,.84,'#28f9ff')
  }
  return sheet(c,l,.53,.36)
}

// Constant-radius corners. The translucent-looking edge is a solid profiled
// return with a luminous insert, so orbiting never exposes a hollow base.
function outline() {
  const p=[]
  let s=0
  for(let j=0;j<4;j++) {
    const a=j*PI/2
    for(let i=0;i<=12;i++) {
      const nx=cos(a+i*PI/24), nz=sin(a+i*PI/24)
      const x=(j===1||j===2?-47.85:47.85)+nx*2.15
      const z=(j>1?-14.85:14.85)+nz*2.15
      if(p.length) s+=Math.hypot(x-p.at(-1).x,z-p.at(-1).z)
      p.push({x,z,nx,nz,s})
    }
  }
  return p
}
function geometry(positions,uv,index) {
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}
function mesh(root,name,geo,material) {
  const obj=new T.Mesh(geo,material)
  obj.name=name
  obj.receiveShadow=true
  root.add(obj)
  return obj
}
function platform(root,glow) {
  const p=outline()
  const vertices=[0,0,0], uv=[.5,.5], tris=[]
  p.forEach(({x,z},i)=>{
    vertices.push(x,0,z)
    uv.push(.5+x/100,.5-z/34)
    tris.push(0,(i+1)%p.length+1,i+1)
  })
  mesh(root,'Raised access flooring',geometry(vertices,uv,tris),floorFinish())
  const cap=geometry(vertices,uv,tris)
  cap.rotateX(PI).translate(0,-4,0)
  mesh(root,'Lower return',cap,new T.MeshStandardMaterial({color:0x19344c,metalness:.57,roughness:.41}))
  const finish=paper(1024,256,1024,256)
  const light=paper(1024,256,1024,256)
  for (const [c,stops] of [
    [finish,[[0,'#f2ffff'],[.04,'#b1ccdc'],[.12,'#839cb8'],[.225,'#466486'],[.25,'#0b243b'],
      [.28,'#227699'],[.49,'#06253d'],[.74,'#1c6880'],[.77,'#bfd8df'],[.81,'#8daabe'],[.98,'#2f4767'],[1,'#112f44']]],
    [light,[[0,'#265378'],[.06,'#061228'],[.2,'#052e47'],[.24,'#10a0d8'],[.269,'#9cffff'],[.31,'#00beff'],
      [.42,'#035493'],[.5,'#042d5f'],[.63,'#005e98'],[.706,'#09dfff'],[.735,'#dfffff'],[.766,'#04acd2'],
      [.79,'#0b4063'],[.86,'#061527'],[1,'#020910']]],
  ]) {
    const g=c.createLinearGradient(0,-128,0,128)
    for(const [y,tint] of stops) g.addColorStop(y,tint)
    paint(c,-512,-128,1024,256,g)
  }
  for(let i=0;i<256;i++) paint(finish,-512,i-128,1024,1,i%3===0?'#f6ffff10':'#1524400d')
  for(const x of [-256,256]) {
    wash(light,x,41,133,84,'#008bff')
    wash(light,x,44,54,25,'#99efff')
    paint(light,x-2,-58,4,117,'#6eecff91')
  }
  const material=sheet(finish,light,.28,.67)
  material.map.wrapS=material.emissiveMap.wrapS=T.RepeatWrapping
  const v=[],t=[],ids=[]
  p.push({...p[0],s:p.at(-1).s+29.7})
  const shape=[[0,0],[.06,.012],[.09,.14],[.09,.88],[.02,1],[-.1,1.07],[-.1,2.88],[0,3],[.08,3.1],[.08,3.86],[0,4]]
  shape.forEach(([extra,d],j)=>{
    p.forEach(({x,z,nx,nz,s},i)=>{
      v.push(x+nx*extra,-d,z+nz*extra)
      t.push(9*s/p.at(-1).s,1-d/4)
      const a=j*p.length+i,b=a-p.length
      if(i&&j) ids.push(b-1,b,a,b-1,a,a-1)
    })
  })
  mesh(root,'Brushed steel and illuminated perimeter',geometry(v,t,ids),material)
  for(const x of [-43,-18,9,35]) glow(x,-2.89,17.12,4,0x16eaff,.43)
  for(const x of [-50,50]) glow(x,-2.9,1,4,CYAN,.45)
}

// Two opaque batches per wall. Components stay in wall-local axes, so a cutaway
// can remove the wall, its trim, lights and glow sprites as a single group.
function hardware(root, materials) {
  const metal=[], lit=[]
  const boxGeo=materials.box, roundGeo=materials.cylinder
  function part(geo,x,y,z,w,h,d,color,isLamp,rx=0,rz=0,ry=0) {
    const rot=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz))
    const m=new T.Matrix4().compose(new T.Vector3(x,y,z),rot,new T.Vector3(w,h,d))
    ;(isLamp?lit:metal).push({geo,m,color})
  }
  function box(x,y,z,w,h,d,color,rz=0,isLamp=false,ry=0) {
    part(boxGeo,x,y,z,w,h,d,color,isLamp,0,rz,ry)
  }
  function cylinder(x,y,z,r,h,color,horizontal=false,isLamp=false) {
    part(roundGeo,x,y,z,r,h,r,color,isLamp,horizontal?PI/2:0)
  }
  function finish(cast=false) {
    const pos=new T.Vector3(), n=new T.Vector3(), normalMatrix=new T.Matrix3()
    const rgb=new T.Color()
    for (const list of [metal,lit]) {
      if (!list.length) continue
      const vertices=[], normals=[], colors=[], index=[]
      for(const {geo,m,color} of list) {
        const offset=vertices.length/3
        const a=geo.attributes
        normalMatrix.getNormalMatrix(m)
        rgb.set(color)
        for(let i=0;i<a.position.count;i++) {
          pos.fromBufferAttribute(a.position,i).applyMatrix4(m)
          n.fromBufferAttribute(a.normal,i).applyNormalMatrix(normalMatrix)
          vertices.push(pos.x,pos.y,pos.z)
          normals.push(n.x,n.y,n.z)
          colors.push(rgb.r,rgb.g,rgb.b)
        }
        for(const v of geo.index.array) index.push(offset+v)
      }
      const g=new T.BufferGeometry()
      for(const [name,data] of [['position',vertices],['normal',normals],['color',colors]]) {
        g.setAttribute(name,new T.Float32BufferAttribute(data,3))
      }
      g.setIndex(index)
      const item=mesh(root,list===metal?'Architectural metalwork':'Luminous inserts',g,list===metal?materials.metal:materials.glass)
      item.castShadow=cast && list===metal
    }
  }
  return {box,cylinder,finish}
}

const aluminum=0x9bb1c4, trim=0x516b89, dark=0x172b41, gunmetal=0x334e6b, recess=0x071523
function grille({box},x,y,z,w,h,count) {
  box(x,y,z,w,h,.13,recess)
  for (const s of [-1,1]) {
    box(x+s*w/2,y,z+.09,.11,h+.15,.21,aluminum)
    box(x,y+s*h/2,z+.09,w+.15,.11,.21,trim)
  }
  for(let j=1;j<=count;j++) {
    const yy=y-h/2+h*j/(count+1)
    box(x,yy,z+.15,w-.14,.11,.18,trim)
    box(x,yy+.06,z+.17,w-.14,.035,.17,aluminum)
  }
}

function fan({box,cylinder},x,y) {
  const fanSteel=0x4c6782
  box(x,y,.085,4.4,4.4,.16,dark)
  cylinder(x,y,.23,2.08,.24,fanSteel,true)
  cylinder(x,y,.34,1.89,.12,recess,true)
  for(let i=0;i<7;i++) {
    const a=i*PI*2/7
    box(x+1.05*cos(a),y+1.05*sin(a),.43,1.46,.54,.09,0x8193a2,a+.27)
  }
  cylinder(x,y,.52,.41,.25,trim,true)
  cylinder(x,y,.68,.21,.08,aluminum,true)
  for(let i=-5;i<=5;i++) {
    const offset=i*.32
    box(x+offset,y,.73,.055,Math.sqrt(1.91**2-offset**2)*2,.07,gunmetal)
  }
  for(const s of [-1,1]) {
    box(x,y+s*2.16,.2,4.38,.13,.27,trim)
    box(x+s*2.16,y,.2,.13,4.38,.27,trim)
  }
}

function door({box,cylinder},x) {
  const w=6.45
  box(x,5.2,.045,w+.7,10.4,.08,recess)
  for(const s of [-1,1]) {
    box(x+s*(w/2+.11),5.13,.19,.22,10.26,.3,trim)
    const leaf=x+s*(w/4+.025)
    box(leaf,5.03,.12,w/2-.08,10,.15,0x3f5368)
    box(leaf,7.56,.23,2.09,3.87,.12,recess)
    box(leaf,7.56,.31,1.77,3.57,.06,0x246687,0,true)
    for(let j=-2;j<=2;j++) box(leaf,7.56+j*.63,.37,1.84,.04,.05,gunmetal)
    box(leaf,7.56,.38,.059,3.6,.05,gunmetal)
    box(leaf,.67,.23,2.95,.92,.06,trim)
    box(leaf,4.47,.43,2.6,.19,.16,aluminum)
    for(const y of [1.31,5.14,9.16]) cylinder(x+s*3.21,y,.34,.107,.44,aluminum)
  }
  box(x,10.35,.23,w+.58,.29,.49,trim)
  box(x,10.72,.24,1.66,.37,.32,dark)
  box(x,10.72,.43,1.39,.18,.06,0x47e3c0,0,true)
}

function wall(root,materials,glow,side) {
  const data = side ? {...SIDE,lamps:[side*4.74]} : REAR
  const {width:w,lamps,tubes,posts}=data
  const group=new T.Group()
  root.add(group)
  group.name=side ? (side<0?'West return':'East return') : 'North service wall'
  group.position.set(side*48.7,0,side?-9:-15.5)
  group.rotation.y=-side*PI/2
  const fittings=hardware(group,materials)
  const {box,cylinder}=fittings
  function localGlow(x,y,z,size,color,opacity) {
    const sprite=glow(x,y,z,size,color,opacity)
    if (sprite?.isObject3D) group.add(sprite)
  }
  // Inner face and full-depth external cladding. The open front has a low sill.
  const panel=mesh(group,'Insulated panels',new T.PlaneGeometry(w,H),wallFinish(data,side))
  panel.position.set(0,H/2,.01)
  box(0,H/2,-.62,w,H,1.22,gunmetal)
  box(0,H-.28,-.52,w+.16,.56,1.64,trim)
  box(0,H+.035,-.52,w+.2,.075,1.67,aluminum)
  box(0,H-.59,.3,w,.08,.08,aluminum)
  box(0,.36,.18,w,.67,.49,dark)
  box(0,.71,.19,w,.08,.54,aluminum)
  box(0,H-1.07,.16,w,.14,.24,0x687e8d)
  for(const x of posts) {
    box(x,H/2,.18,.93,H,.65,trim)
    box(x,H/2,.53,.78,H,.07,0x637e9d)
    box(x-.41,H/2,.57,.06,H,.056,aluminum)
    box(x,H+.085,-.31,1.04,.17,1.96,aluminum)
    box(x,.52,.43,1.34,1.04,.6,dark)
    box(x,.97,.46,1.37,.12,.64,trim)
  }
  if (side) {
    // The lit return is only 13 m long. A low handrail preserves sight lines
    // to the front row even when the camera moves close to the lateral axis.
    box(side*15.5,.51,-.56,18.16,1,1.12,gunmetal)
    box(side*15.5,1.06,-.54,18.2,.14,1.27,aluminum)
    box(side*15.5,.82,.02,17.65,.078,.06,0x00badb,0,true)
    for(let j=0;j<5;j++) box(side*(7+j*4.24),.48,.08,.14,.96,.18,trim)
    grille(fittings,-side*1.4,14.15,.1,6.8,2.25,7)
    fan(fittings,-side*1.4,9.14)
    box(side*4.74,6,.15,.12,12,.16,trim)
    box(side*4.74,14.38,.15,.12,4.16,.16,trim)
    // External ventilation and corner flashings are visible at shallow oblique angles.
    box(-side*1.4,13.88,-1.27,6.99,2.7,.14,recess)
    for(let j=0;j<8;j++)box(-side*1.4,12.76+j*.32,-1.42,6.81,.12,.19,trim)
    for(let j=0;j<4;j++)box(-4.5+j*3,7,-1.26,.065,13.9,.09,dark)
  } else {
    for(const x of [-20.35,18.8]) door(fittings,x)
    for(const x of [-38.5,37.6]) {
      grille(fittings,x,10.95,.09,8.26,1.94,6)
      grille(fittings,x,3.36,.09,7.3,2.4,8)
    }
    for(const x of [-5,2.95]) fan(fittings,x,8.25)
    // Narrow service raceways, kept behind the independent live bus model.
    for(let i=0;i<19;i++) {
      const x=-45+i*5
      box(x,8.56,-1.28,.09,17.12,.13,dark)
      box(x,16.48,.32,.116,.42,.22,aluminum)
    }
  }
  for (const x of tubes) {
    box(x,15.99,.42,6.94,.51,.64,dark)
    box(x,15.98,.79,6.47,.25,.16,0x5fffff,0,true)
    box(x,15.79,.57,6.47,.105,.57,0x04e5ff,0,true)
    localGlow(x,15.95,.92,5.6,CYAN,.52)
  }
  for(const x of lamps) {
    const y=side?11.8:15.48
    box(x,y+.83,.49,.18,.17,1.02,trim)
    cylinder(x,y+.76,.83,.105,.41,dark)
    cylinder(x,y+.54,.83,.6,.18,0x453526)
    cylinder(x,y,.83,.383,.96,0xffec8f,false,true)
    cylinder(x,y-.54,.83,.49,.13,0x80603c)
    cylinder(x,y-.17,.83,.47,.065,0x80603c)
    for(let j=0;j<7;j++) {
      const a=2*PI*j/7
      box(x+.438*cos(a),y,.83+.438*sin(a),.052,1.01,.052,0x6b4b2d)
    }
    localGlow(x,y,1.23,5.6,YELLOW,.93)
  }
  // Walls are cut away dynamically. Avoid static shadow-map silhouettes left
  // by a hidden wall, using baked contacts for the room envelope instead.
  fittings.finish()
  return group
}

function trenchCovers(root,materials) {
  const fittings=hardware(root,materials)
  const {box}=fittings
  for(const [x,w] of [[-18.8,14.7],[7.3,16.1]]) {
    const z=14.31
    box(x,.012,z,w,.023,2.04,0x061421)
    const n=Math.floor((w-.23)/.227)
    for(let i=1;i<n;i++) box(x-w/2+i*w/n,.029,z,.085,.019,1.91,0x627892)
    for(let i=0;i<=4;i++) box(x-w/2+i*w/4,.036,z,.12,.017,2.08,aluminum)
    for(const s of [-1,1]) {
      box(x,.036,z+s*.99,w+.12,.018,.132,aluminum)
      box(x,.029,z+s*.39,w,.008,.054,trim)
    }
  }
  fittings.finish()
}

export function roomShell({scene,glow}) {
  const shell=new T.Group()
  shell.name='Switchgear room • architectural envelope'
  scene.add(shell)
  platform(shell,glow)
  const materials={
    box:new T.BoxGeometry(), cylinder:new T.CylinderGeometry(1,1,1,20),
    metal:new T.MeshStandardMaterial({vertexColors:true,metalness:.47,roughness:.36}),
    glass:new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),
  }
  trenchCovers(shell,materials)
  const rear=wall(shell,materials,glow,0)
  const west=wall(shell,materials,glow,-1)
  const east=wall(shell,materials,glow,1)
  materials.box.dispose()
  materials.cylinder.dispose()

  return (yaw,pitch)=>{
    const x=sin(yaw)*cos(pitch), z=cos(yaw)*cos(pitch)
    const above=pitch>1.36
    rear.visible=above || z>=-.065
    west.visible=above || x>=-.34
    east.visible=above || x<=.34
  }
}
