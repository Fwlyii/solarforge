import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const halfPi = Math.PI / 2
const ink = 0x101a2a, seam = 0x263547, gunmetal = 0x425773, steel = 0x99aec2
const silver = 0xd2deeb, edge = 0xe6f1fa, white = 0xf2f7fc, brass = 0xe2a354
const colors = new Map()
function tint(value) {
  if (!colors.has(value)) colors.set(value, new T.Color(value))
  return colors.get(value)
}

// The four dial faces, perforated roof, safety mark, breaker plate and actual
// device numbers all share the same small atlas. No external fonts or images.
function instruments(devices) {
  if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') return null
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1024,1024) : document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const g = canvas.getContext('2d')
  g.fillStyle = '#fff'
  g.fillRect(0,0,1024,1024)
  function line(x,y,X,Y,w,color) {
    g.beginPath()
    g.moveTo(x,y)
    g.lineTo(X,Y)
    g.strokeStyle = color
    g.lineWidth = w
    g.stroke()
  }
  function text(label,x,y,size,color,limit) {
    g.fillStyle = color
    g.font = 'bold '+size+'px Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(label,x,y,limit)
  }
  for (let i=0;i<4;i++) {
    g.save()
    g.translate(i*256,0)
    const paper = g.createLinearGradient(0,0,0,256)
    paper.addColorStop(0,'#9bbbd5')
    paper.addColorStop(.18,'#e6f3ff')
    paper.addColorStop(.58,'#feffff')
    paper.addColorStop(1,'#acc4d4')
    g.fillStyle = paper
    g.fillRect(0,0,256,256)
    g.translate(128,181)
    const angle = t => (t-.5)*2.38
    const dial = (t,r) => [Math.sin(angle(t))*r,-Math.cos(angle(t))*r]
    for (let k=0;k<=30;k++) {
      const major = k%5 === 0
      const a = k/30
      const color = k>25 ? '#bf4219' : '#0b1931'
      line(...dial(a,major ? 87 : 96),...dial(a,106),major ? 5 : 2.3,color)
      if (major) text(String(k/5*[100,100,100,2][i]),...dial(a,130),16,color,35)
    }
    text(['A','V','A','kV'][i],0,-56,32,'#152736',60)
    text('~  1.5',0,43,14,'#486078',70)
    const pointer = [.38,.67,.28,.83][i]
    line(...dial(pointer,-20),...dial(pointer,100),6,'#972d1c')
    g.fillStyle = '#162c41'
    g.beginPath()
    g.arc(0,0,13,0,Math.PI*2)
    g.fill()
    line(-119,9,33,-167,21,'rgba(255,255,255,.25)')
    g.restore()
  }
  g.fillStyle = '#697c91'
  g.fillRect(0,256,256,256)
  for (let y=262;y<506;y+=9) for (let x=6+(y%2)*4;x<250;x+=9) {
    g.fillStyle = '#a4b8cb'
    g.fillRect(x,y+1,6,6)
    g.fillStyle = '#142335'
    g.fillRect(x,y,6,6)
  }
  g.fillStyle = '#ffd557'
  g.fillRect(256,256,256,256)
  g.beginPath()
  g.moveTo(384,275)
  g.lineTo(277,488)
  g.lineTo(491,488)
  g.closePath()
  g.strokeStyle = '#161e2a'
  g.lineWidth = 13
  g.stroke()
  line(404,350,363,409,17,'#141e2a')
  line(356,409,412,399,15,'#141e2a')
  line(405,398,372,456,15,'#141e2a')
  g.fillStyle = '#102033'
  g.fillRect(512,256,256,256)
  g.fillStyle = '#e47237'
  g.fillRect(523,272,234,57)
  text('I  ON',640,304,49,'#fff',193)
  text('O  OFF',640,461,45,'#e9edfd',202)
  devices.forEach(({ id },i) => {
    const x = (i%3)*340, y = 512+Math.floor(i/3)*85
    g.fillStyle = '#152638'
    g.fillRect(x,y,340,85)
    g.fillStyle = '#71deef'
    g.fillRect(x+15,y+15,7,55)
    text(String(id),x+176,y+44,61,'#f0f8ff',282)
  })
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Bake primitive transforms into indexed buffers. Batching stops at the
// cabinet ID so the raycaster can still address each physical device.
function batch(kind) {
  const xyz=[], normals=[], rgb=[], indices=[], uv=[]
  const p=new T.Vector3(), q=new T.Quaternion(), matrix=new T.Matrix4()
  const size=new T.Vector3(), normal=new T.Matrix3(), euler=new T.Euler()
  function add(shape,x,y,z,w,h,d,color,rx=0,ry=0,rz=0,tile=null,alpha=1) {
    const offset=xyz.length/3
    const {position,normal:ns,uv:coords}=shape.attributes
    const {r,g,b}=tint(color)
    q.setFromEuler(euler.set(rx,ry,rz))
    matrix.compose(p.set(x,y,z),q,size.set(w,h,d))
    normal.getNormalMatrix(matrix)
    for(let i=0;i<position.count;i++) {
      p.fromBufferAttribute(position,i).applyMatrix4(matrix)
      xyz.push(p.x,p.y,p.z)
      const shade=kind==='paint' ? .76+.026*p.y : 1
      rgb.push(r*shade,g*shade,b*shade)
      if(kind==='glass') rgb.push(alpha)
      p.fromBufferAttribute(ns,i).applyNormalMatrix(normal)
      normals.push(p.x,p.y,p.z)
      if(kind==='face') {
        if(tile) uv.push((tile[0]+3+coords.getX(i)*(tile[2]-6))/1024,1-(tile[1]+3+(1-coords.getY(i))*(tile[3]-6))/1024)
        else uv.push(.875,.625)
      }
    }
    if(shape.index) for(const i of shape.index.array) indices.push(offset+i)
    else for(let i=0;i<position.count;i++) indices.push(offset+i)
  }
  function install(group, material) {
    const geom=new T.BufferGeometry()
    geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geom.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    geom.setAttribute('color',new T.Float32BufferAttribute(rgb,kind==='glass'?4:3))
    if(uv.length) geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geom.setIndex(indices)
    const mesh=new T.Mesh(geom,material)
    mesh.name=kind
    mesh.castShadow=mesh.receiveShadow=kind==='paint'||kind==='metal'
    group.add(mesh)
  }
  return {add,install}
}

export function roomCabinets({scene,devices,register,glow,slots}) {
  const select=(type,n)=>devices.filter(d=>d.type===type && slots.has(d.id)).slice(0,n)
  const incoming=select('进线柜',5), outgoing=select('出线柜',12)
  const cabinets=[...incoming,...outgoing]
  if (!cabinets.length) return
  const materials={
    paint:new T.MeshStandardMaterial({vertexColors:true,metalness:.23,roughness:.39}),
    metal:new T.MeshStandardMaterial({vertexColors:true,metalness:.51,roughness:.31}),
    face:new T.MeshBasicMaterial({vertexColors:true,map:instruments(cabinets),toneMapped:false}),
    glass:new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,toneMapped:false}),
  }
  const cube=new T.BoxGeometry(), plane=new T.PlaneGeometry()
  const disc=new T.CylinderGeometry(1,1,1,12), nut=new T.CylinderGeometry(1,1,1,6)
  const lens=new T.SphereGeometry(1,12,6,0,Math.PI*2,0,halfPi)
  const geometry=new Map()
  function rounded(w,h,d,r) {
    const key=[w,h,d,r].join(',')
    if(!geometry.has(key)) geometry.set(key,new RoundedBoxGeometry(w,h,d,1,r))
    return geometry.get(key)
  }
  // Real cut-through for the two copper windings, including the reveal.
  function door(w,h) {
    const key='door'+w+','+h
    if(!geometry.has(key)) {
      const shell=new T.Shape()
      shell.moveTo(-w/2,.51)
      shell.lineTo(w/2,.51)
      shell.lineTo(w/2,h-.89)
      shell.lineTo(-w/2,h-.89)
      shell.closePath()
      const hole=new T.Path()
      const a=w*.26
      hole.moveTo(-a,h*.20)
      hole.lineTo(-a,h*.469)
      hole.lineTo(a,h*.469)
      hole.lineTo(a,h*.20)
      hole.closePath()
      shell.holes.push(hole)
      geometry.set(key,new T.ExtrudeGeometry(shell,{depth:.81,bevelSize:.046,bevelThickness:.046,bevelSegments:1}))
    }
    return geometry.get(key)
  }

  cabinets.forEach((device,index)=>{
    const {x,z,width,depth,height:H}=slots.get(device.id)
    const input=device.type==='进线柜', graphite=!input && index===incoming.length
    // A wide, single-feeder bay has passive side access doors. Only its
    // central section carries a breaker and lamps; it is still one device.
    const count=input ? (incoming.length===1 ? 3 : 1) : width>24 ? 5 : width>9 ? 3 : 1
    const F=depth/2, w=width/count-.09
    const body=graphite ? 0x405574 : 0xe1e7ec
    const rib=graphite ? 0x748ba6 : 0xfafcff
    const group=new T.Group()
    group.name=device.id
    group.position.set(x,0,z)
    const paint=batch('paint'), metal=batch('metal'), face=batch('face'), glass=batch('glass')
    const box=(...a)=>metal.add(cube,...a)
    const panel=(x,y,z,w,h,d,c,r=.055)=>paint.add(rounded(w,h,d,r),x,y,z,1,1,1,c)
    const bolt=(x,y,z,r=.054,rx=halfPi,rz=0)=>metal.add(nut,x,y,z,r,.053,r,steel,rx,0,rz)
    const ring=(x,y,z,r,h,c)=>metal.add(disc,x,y,z,r,h,r,c)
    const label=(x,y,z,w,h,tile,ry=0,rx=0)=>face.add(plane,x,y,z,w,h,1,0xffffff,rx,ry,0,tile)
    const shade=(x,y,z,w,h,a,rx=0,c=0x041126,rz=0)=>glass.add(plane,x,y,z,w,h,1,c,rx,0,rz,null,a)
    const plate=[(index%3)*340,512+Math.floor(index/3)*85,340,85]
    function vent(cx,cy,cz,span,h,num,dir) {
      box(cx,cy,cz,span+.08,h+.08,.055,graphite?gunmetal:steel)
      box(cx,cy,cz+.037*dir,span,h,.045,ink)
      for(let i=0;i<num;i++) {
        box(cx,cy+((i+.5)/num-.5)*h,cz+.089*dir,span-.058,h/num*.48,.112,graphite?gunmetal:silver,.35*dir)
      }
    }
    function pilot(cx,cy,r,color,flare) {
      metal.add(disc,cx,cy,F+.042,r*1.32,.105,r*1.32,ink,halfPi)
      metal.add(disc,cx,cy,F+.105,r*1.15,.04,r*1.15,steel,halfPi)
      face.add(lens,cx,cy,F+.124,r,.118,r,color,halfPi)
      face.add(disc,cx-r*.17,cy+r*.21,F+.239,r*.34,.008,r*.34,white,halfPi)
      if(flare) glow(x+cx,cy,z+F+.256,r*7.6,color,.69)
    }
    function breaker(cx,cy,b,h) {
      shade(cx+.04,cy-.074,F+.01,b+.19,h+.22,.42)
      panel(cx,cy,F+.09,b,h,.21,seam)
      panel(cx,cy,F+.212,b*.88,h*.91,.12,ink)
      panel(cx,cy,F+.314,b*.68,h*.70,.121,0x304052)
      label(cx,cy,F+.381,b*.56,h*.61,[512,256,256,256])
      box(cx,cy+.015,F+.484,b*.34,h*.13,.265,0x1e2a39,.42)
      box(cx,cy+.084,F+.63,b*.43,h*.12,.11,gunmetal,.26)
      box(cx,cy+.12,F+.684,b*.39,.047,.021,0xff9861)
      for(const i of [-1,1]) for(const j of [-1,1]) bolt(cx+i*b*.395,cy+j*h*.402,F+.282,Math.min(.057,b*.043))
    }
    function windings(cx) {
      const a=(w-.29)*.26, cy=H*.3345, h=H*.269, well=F-.826
      box(cx,cy,well,2*a,h,.042,0x101c28)
      for(const sign of [-1,1]) {
        box(cx+sign*(a-.048),cy,F-.37,.132,h+.12,.88,ink)
        box(cx,cy+sign*(h*.5-.032),F-.37,2*a+.1,.16,.88,seam)
        box(cx+sign*a,cy,F+.058,.11,h+.19,.128,seam)
        box(cx,cy+sign*(h*.5+.039),F+.061,2*a+.13,.11,.13,seam)
        box(cx,cy+sign*(h*.5-.054),F+.081,2*a-.13,.023,.026,steel)
        for(const end of [-1,1]) bolt(cx+sign*a,cy+end*h*.43,F+.129,.035)
        const tx=cx+sign*a*.412, r=Math.min(.256,a*.29)
        ring(tx,cy,F-.404,r*.39,h-.12,brass)
        ring(tx,cy,F-.404,r*.88,h*.538,0x662817)
        for(let i=0;i<12;i++) ring(tx,cy+(i-5.5)*h*.044,F-.404,r,h*.036,i%3===1 ? 0xff9c47 : 0xe06b2c)
        for(const dir of [-1,1]) {
          ring(tx,cy+dir*h*.28,F-.404,r*1.14,.079,brass)
          ring(tx,cy+dir*h*.372,F-.404,r*.72,.123,0xa64e2c)
          box(tx,cy+dir*h*.415,F-.646,r,.083,.56,brass)
        }
      }
      shade(cx,cy,F+.022,2*a-.15,h-.14,.1,0,0x82caff)
      shade(cx-.25*a,cy+.27*h,F+.024,a,.136,.15,0,0xf0fbff,.51)
      shade(cx-.27*a,cy+.20*h,F+.024,a*.8,.044,.2,0,0xebf9ff,.51)
    }

    // Recessed kick plate and a feathered footprint, in the same transparent
    // batch as the inspection windows. No extra sprites for contact shadows.
    for(let i=1;i<=4;i++) shade(0,.034,0,width+.29*i,depth+.29*i,.20,-halfPi)
    box(0,.085,0,width-.05,.17,depth-.06,ink)
    box(0,.225,0,width-.14,.134,depth-.1,steel)
    box(0,.346,0,width-.23,.139,depth-.19,seam)
    for(let part=0;part<count;part++) {
      const cx=(part-(count-1)/2)*width/count
      const live=input || part===(count-1)/2
      const backOffset=input ? .47 : .14
      panel(cx,(H+.32)/2,-backOffset+.044,w,H-.45,depth-2*backOffset-.155,graphite ? seam : steel,.074)
      // Side and rear inspection panels with rolled lips, cooling slots and
      // independent hinges. End panels appear from either side when orbiting.
      for(const side of [-1,1]) {
        const sx=cx+side*(w/2-.038)
        box(sx,(H+.24)/2,0,.075,H-.53,depth-.2,graphite?seam:gunmetal)
        panel(sx+side*.018,(H+.22)/2,-.03,.062,H-.64,depth-.34,body,.025)
        for(const end of [-1,1]) {
          for(let j=0;j<3;j++) bolt(sx+side*.058,.7+(H-1.16)*j/2,end*(F-.38),.058,0,halfPi)
          const row=input?incoming:outgoing
          if((part===0 && side<0 && device===row[0])||(part===count-1 && side>0 && device===row.at(-1))) {
            const sy=end<0 ? 1.51 : H-1.47
            box(sx+side*.06,sy,0,.04,.91,depth*.54,ink)
            for(let k=0;k<6;k++) box(sx+side*.108,sy+(k-2.5)*.15,0,.112,.069,depth*.54,graphite?gunmetal:silver,0,0,.29*side)
          }
        }
        box(cx+side*(w/2-.09),H/2+.1,F-.35,.12,H-.69,.61,seam)
      }
      panel(cx,H*.51,-F+.052,w-.19,H-1.03,.1,body,.041)
      for(const side of [-1,1]) {
        vent(cx,side>0 ? H-1.68 : 1.65,-F-.01,w*.72,1.16,7,-1)
        for(let j=0;j<4;j++) bolt(cx+side*w*.416,.91+j*(H-1.85)/3,-F-.018,.07)
      }
      label(cx,H*.698,-F-.016,w*.42,.47,plate,Math.PI)
      label(cx,H*.56,-F-.016,.73,.73,[256,256,256,256],Math.PI)

      // Doors terminate at the slot's front face. All hardware is proud of it.
      if(input) {
        paint.add(door(w-.29,H),cx,0,F-.859,1,1,1,body)
        windings(cx)
      } else panel(cx,(H-.379)/2,F-.133,w-.22,H-1.31,.258,body,.066)
      panel(cx,H-.48,F-.119,w-.20,.66,.241,body,.049)
      box(cx,H-.816,F-.028,w-.2,.038,.04,ink)
      const plaque=Math.min(w*.52,2.34)
      if(live) {
        box(cx,H-.48,F+.018,plaque+.085,.49,.057,graphite?steel:gunmetal)
        label(cx,H-.48,F+.049,plaque,.426,plate)
      }
      for(const side of [-1,1]) {
        bolt(cx+side*w*.425,H-.48,F+.038)
        const hy=side>0 ? H-1.39 : 1.31
        box(cx-w*.474,hy,F+.039,.16,.54,.134,seam)
        ring(cx-w*.466,hy,F+.126,.063,.46,gunmetal)
      }
      const hx=cx+w*.40,hy=H*.56
      panel(hx,hy,F+.046,.165,.86,.116,seam,.041)
      ring(hx,hy,F+.2,.064,.675,steel)
      for(const dy of [-.32,.32]) box(hx,hy+dy,F+.139,.127,.131,.208,gunmetal)
      bolt(hx,hy-.6,F+.047,.085)
      vent(cx,H*.124,F+.032,w*.473,.877,6,1)
      // Raised lid, visible perforated cooling grates and captive fasteners.
      panel(cx,H-.087,0,w-.02,.156,depth-.04,body,.043)
      for(const dir of [-1,1]) {
        const offset=depth*(input ? .317 : .227), size=depth*(input ? .193 : .4)
        box(cx,H-.003,dir*offset,w*.786,.034,size,gunmetal)
        label(cx,H+.017,dir*offset,w*.763,size-.07,[0,256,256,256],0,-halfPi)
        for(const sign of [-1,1]) bolt(cx+sign*w*.428,H+.016,dir*(F-.36),.063,0)
      }
      box(cx,H-.204,F-.092,w-.22,.028,.17,rib)
      if(!live) {
        vent(cx,H*.783,F+.032,w*.57,1.15,8,1)
        label(cx,H*.551,F+.015,.66,.66,[256,256,256,256])
        continue
      }
      const gauge=Math.min(w*.235,1.26)
      for(const sign of [-1,1]) {
        const gx=cx+sign*gauge*.679,gy=H*.786
        shade(gx+.038,gy-.058,F+.012,gauge+.122,gauge+.156,.33)
        panel(gx,gy,F+.096,gauge+.055,gauge+.055,.194,ink,.055)
        box(gx,gy,F+.194,gauge*.86,gauge*.86,.026,steel)
        label(gx,gy,F+.211,gauge*.781,gauge*.781,[(input ? 2 : 0)*256+(sign>0?256:0),0,256,256])
      }
      const lamp=Math.min(.192,w*.039)
      for(let i=-1;i<=1;i++) pilot(cx+i*w*.193,H*.668,lamp,[0x26fa83,0xffdc4a,0xff9630][i+1],i===1)
      if(input) {
        for(const sign of [-1,1]) pilot(cx+sign*w*.193,H*.602,lamp*.78,0xff9730,false)
        breaker(cx,H*.569,w*.178,1.04)
      } else {
        breaker(cx,H*.401,w*.47,H*.236)
        for(const sign of [-1,1]) {
          const tx=cx+sign*.107*w
          metal.add(disc,tx,H*.588,F+.084,lamp*.79,.159,lamp*.79,ink,halfPi)
          metal.add(disc,tx,H*.588,F+.176,lamp*.55,.066,lamp*.55,sign<0 ? 0xba4629 : silver,halfPi)
        }
      }
    }
    if(input) {
      // Three phase bushings per device, independent of the number of doors.
      for(const sign of [-1,0,1]) {
        const tx=sign*width*.28, r=Math.min(.419,width*.061)
        box(tx,H+.055,0,r*2.86,.142,r*3.58,gunmetal)
        for(const sx of [-1,1]) for(const sz of [-1,1]) bolt(tx+sx*r,H+.139,sz*r*1.34,.061,0)
        ring(tx,H+.214,0,r*.98,.176,steel)
        ring(tx,H+.846,0,r*.625,1.124,0x69261e)
        for(let n=0;n<7;n++) {
          ring(tx,H+.385+n*.148,0,r,.096,0x8e2519)
          ring(tx,H+.433+n*.148,0,r*.90,.022,0xd2603c)
        }
        ring(tx,H+1.433,0,r*.683,.157,brass)
        ring(tx,H+1.65,0,r*.406,.30,silver)
        bolt(tx,H+1.762,0,r*.573,0)
      }
    }
    for(const [name,b] of Object.entries({paint,metal,face,glass})) b.install(group,materials[name])
    scene.add(group)
    register(device.id,group,[x,H*.76,z+F])
  })
}
