import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const dark=0x1b2b3f, steel=0x899eb5, chrome=0xd9e8ef, copper=0xe28a4f
const phaseColors=[0xf2c447,0x37afa2,0xd03629]
const V=xyz=>new T.Vector3(...xyz)

// Replace sharp routing vertices with tangent quadratic elbows.
export function bend(points,radius=.8){
  const result=[V(points[0])]
  for(let i=1;i<points.length-1;i++){
    const mid=V(points[i]), first=V(points[i-1]).sub(mid), next=V(points[i+1]).sub(mid)
    const r=Math.min(radius,first.length()*.44,next.length()*.44)
    if(r<.0001)continue
    const a=first.setLength(r).add(mid),b=next.setLength(r).add(mid)
    result.push(...new T.QuadraticBezierCurve3(a,mid,b).getPoints(6))
  }
  result.push(V(points.at(-1)))
  return result
}

function fabrication(metal,emission){
  const frame=[],lamps=[]
  function add(g,color,lit){
    const c=new T.Color(color),n=g.attributes.position.count
    const buffer=new Float32Array(3*n)
    for(let i=0;i<n;i++)c.toArray(buffer,3*i)
    g.setAttribute('color',new T.BufferAttribute(buffer,3))
    const items=lit?lamps:frame
    items.push(g)
  }
  function box(x,y,z,w,h,d,c,lit=false){
    add(new T.BoxGeometry(w,h,d).translate(x,y,z),c,lit)
  }
  function cap(x,y,z,r,h,c){
    add(new T.CylinderGeometry(r,r,h,12).translate(x,y,z),c)
  }
  function wire(points,size,color,lit=false){
    // Keep every elbow sample. Uniform distance sampling cuts through the
    // bends on long trays and lets the cable poke out of its housing.
    const pts=bend(points).filter((p,i,all)=>!i||p.distanceToSquared(all[i-1])>.000001)
    const count=pts.length-1
    if(count<1)return
    const curve=new T.Curve()
    curve.getPointAt=(t,out=new T.Vector3())=>out.copy(pts[Math.round(t*count)])
    curve.getTangentAt=(t,out=new T.Vector3())=>{
      const i=Math.round(t*count),p=pts[i]
      out.subVectors(pts[Math.min(count,i+1)],p).normalize()
      return out.add(p.clone().sub(pts[Math.max(0,i-1)]).normalize()).normalize()
    }
    add(new T.TubeGeometry(curve,count,size,10,false),color,lit)
  }
  function finish(name){
    const group=new T.Group()
    group.name=name
    for(const [geos,material] of [[frame,metal],[lamps,emission]]){
      if(!geos.length)continue
      const mesh=new T.Mesh(mergeGeometries(geos),material)
      mesh.castShadow=mesh.receiveShadow=material===metal
      group.add(mesh)
      geos.forEach(g=>g.dispose())
    }
    return group
  }
  return {wire,box,cap,finish}
}

export function roomBus({scene,devices,register,slots,feeds}){
  const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.48})
  const emission=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const duct=fabrication(metal,emission)
  for(const device of devices){
    const slot=slots.get(device.id)
    if(!slot)continue
    const {x,y,z,width,height,left,right}=slot
    if(slot.type==='母线'){
      const {wire,box,cap,finish}=fabrication(metal,emission)
      const span=right-left,mid=(right+left)/2
      // Rigid three-phase busbars on insulated standoffs. Each section is
      // individually pickable, including the mounting cradle and end plates.
      box(mid,y-.46,z,span,.14,1.62,dark)
      for(const side of [-1,1]){
        box(mid,y-.25,z+side*.84,span,.44,.1,steel)
        box(mid,y-.045,z+side*.84,span,.056,.14,chrome)
      }
      for(let phase=0;phase<3;phase++){
        const cz=z+(phase-1)*.48
        box(mid,y,cz,span,.31,.34,phase===1?chrome:copper)
        box(mid,y+.17,cz,span,.035,.24,phase===1?0xcdfeff:0x03c4fb,true)
      }
      // Lit tracing channel is narrower than the bolted metal housing.
      box(mid,y-.12,z+.91,span,.12,.06,0x20dfff,true)
      const count=Math.max(2,Math.ceil(span/8.5))
      for(let k=0;k<=count;k++){
        const cx=left+.25+(span-.5)*k/count
        box(cx,y+.23,z,.23,.17,1.96,steel)
        for(const side of [-1,1]){
          box(cx,y-.12,z+side*.93,.24,.68,.11,chrome)
          cap(cx,y+.345,z+side*.79,.09,.085,dark)
        }
        if(k%2&&k!==count)continue
        box(cx,y-1.22,z,.67,.17,2.24,steel)
        cap(cx,y-.84,z,.19,.69,0x742920)
        for(let i=0;i<3;i++)cap(cx,y-1+i*.19,z,.34,.09,0xad3922)
        box(cx,(y-1.28)/2,z-.87,.36,y-1.28,.34,steel)
        box(cx,(y-1.28)/2,z-.68,.16,y-1.28,.035,dark)
        box(cx,.17,z-.87,1.2,.34,1.12,steel)
        wire([[cx,y-2.65,z-.87],[cx,y-1.27,z+.82]],.095,chrome)
      }
      const group=finish(device.name)
      scene.add(group)
      register(device.id,group,[x,y+.4,z])
    }else if(slot.type==='进线柜'){
      // Incoming supply terminates at the three bushings on the roof.
      for(let i=-1;i<=1;i++){
        const px=x+i*width*.28, yy=height+3.1
        duct.wire([[px,height+1.78,0],[px,yy,0],[px,yy,-10.6],[px,.1,-10.6]],.166,0x446783)
        duct.cap(px,height+1.89,0,.206,.24,copper)
        duct.cap(px,height+2.21,0,.194,.22,phaseColors[i+1])
        duct.cap(px,1.5,-10.6,.26,3,steel)
        duct.cap(px,.21,-10.6,.43,.4,dark)
      }
      duct.box(x,height+2.94,-5.5,width*.56+.88,.21,.58,chrome)
    }
  }

  const projected=[]
  for(const item of feeds){
    if(!item)continue
    const {points,index,type}=item
    projected[index]=bend(points)
    if(type==='trench'){
      const [a,b,c,d]=points
      const tubeRadius=.127
      duct.wire(points.map(([x,,z])=>[x,-.43,z]),.59,dark)
      for(const sign of [-1,1]){
        const lane=[[a[0]+sign*.29,.23,a[2]],[b[0]+sign*.29,.23,b[2]-sign*.29],
          [c[0]-sign*.29,.23,c[2]-sign*.29],[d[0]-sign*.29,.23,d[2]]]
        duct.wire(lane,tubeRadius,0x00d9ff,true)
      }
      duct.wire(points,.126,0x91ffff,true)
      for(let x=b[0]+3;x<c[0]-1;x+=7.66){
        duct.box(x,.34,b[2],.26,.19,1.02,steel)
        for(const sign of [-1,1])duct.cap(x,.46,b[2]+sign*.39,.062,.05,chrome)
      }
    }else if(type==='primary'){
      const [a,b,c,d]=points
      for(let k=-1;k<=1;k++){
        const px=a[0]+k*3*item.scale
        duct.wire([[px,a[1],0],[px,b[1],0],[px,c[1],c[2]+k*.48],[px,d[1],d[2]+k*.48]],.143,chrome)
        duct.cap(px,a[1]+.1,0,.204,.28,copper)
        duct.cap(px,a[1]+.33,0,.177,.13,phaseColors[k+1])
        duct.cap(px,d[1]+.26,d[2]+k*.48,.23,.23,copper)
      }
      duct.box(b[0],b[1]-.145,-5,6*item.scale+.72,.16,.26,steel)
    }else{
      const [a,b,c]=points
      const pitch=Math.min(.42,item.width*.15)
      for(const side of [-1,1]){
        const x=b[0]+pitch*side
        duct.wire([[x,a[1],a[2]],[x,b[1],b[2]],[x,c[1],c[2]]],.104,0x668dad)
        duct.cap(x,c[1]+.18,c[2],.194,.36,copper)
      }
      duct.box(b[0],c[1]+.12,c[2],pitch*2+.73,.24,.85,dark)
      duct.wire(points,.114,0x12d9ff,true)
    }
  }
  scene.add(duct.finish('Insulated cable runs'))
  return projected
}
