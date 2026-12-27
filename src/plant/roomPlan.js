import {clamp} from './optics.js'

export const ROOM_HOME=Object.freeze({yaw:-.246,pitch:.284,zoom:1,x:0,y:0})

// Fit the rounded base, cable trays and the wall caps. The camera aims at
// grade, so reserve more projection space above the origin than below it.
export function roomFraming(width,height,yaw,pitch){
  const c=Math.abs(Math.cos(yaw)), s=Math.abs(Math.sin(yaw))
  const halfWidth=50.25*c+17.1*s, halfDepth=50.25*s+17.1*c
  const top=halfDepth*Math.sin(pitch)+18*Math.cos(pitch)
  const bottom=halfDepth*Math.sin(pitch)+4.2*Math.cos(pitch)
  const head=Math.min(height*.18,width<600?50:74)
  const foot=Math.min(height*.105,width<600?32:27)
  const scale=Math.min(width*.986/(2*halfWidth),(height-head-foot)/(top+bottom))
  return {scale,center:(head-foot+(top-bottom)*scale)/2}
}

// Positions are illustrative. The equipment list determines what is present
// and the edges of the project determine which terminals are wired.
export function roomPlan(devices,links){
  const slots=new Map(), byType=type=>devices.filter(d=>d.type===type)
  const inlet=byType('进线柜'), transformers=byType('变压器')
  const outlet=byType('出线柜'), bars=byType('母线')
  function cabinets(list,left,span,height,depth){
    const pitch=span/list.length
    list.forEach((d,i)=>slots.set(d.id,{type:d.type,x:left+pitch*(i+.5),z:0,
      width:pitch-.095,depth,height}))
  }
  cabinets(inlet,-46,15,11.6,9)
  cabinets(outlet,11,35,11.2,8)
  transformers.forEach((d,i)=>{
    const pitch=38/transformers.length
    slots.set(d.id,{type:d.type,x:-29+pitch*(i+.5),z:0,scale:Math.min(1,pitch/18.45)})
  })
  bars.forEach((d,i)=>{
    const attached=links.flatMap(l=>l.from===d.id?[slots.get(l.to)]:l.to===d.id?[slots.get(l.from)]:[]).filter(Boolean)
    const xs=attached.map(slot=>slot.x)
    const nominal=9+(i-(bars.length-1)/2)*12
    const left=Math.max(-44,Math.min(...xs,nominal)-5)
    const right=Math.min(46,Math.max(...xs,nominal)+4)
    const lane=bars.length>2?i/(bars.length-1):i
    const y=13.4+lane*1.72, z=-9.65-lane*3.45
    const x=clamp((left+right)/2+(i-(bars.length-1)/2)*9,left+2,right-2)
    slots.set(d.id,{type:d.type,x,y,z,left,right})
  })
  const floorCount=links.filter(l=>slots.get(l.from)?.type==='进线柜' && slots.get(l.to)?.type==='变压器').length
  let floorIndex=0
  const feeds=links.map(({from,to},index)=>{
    const a=slots.get(from),b=slots.get(to)
    if(!a||!b)return null
    if(a.type==='进线柜'&&b.type==='变压器'){
      const track=9.25+(floorIndex+.5)*3.4/floorCount
      const start=a.x+(floorIndex-(floorCount-1)/2)*Math.min(2, a.width*.72/floorCount)
      floorIndex++
      return {index,from,to,type:'trench',points:[[start,.26,4],[start,.26,track],[b.x,.26,track],[b.x,.26,6.25*b.scale]]}
    }
    if(a.type==='变压器'&&b.type==='母线'){
      const h=13*a.scale
      return {index,from,to,type:'primary',scale:a.scale,
        points:[[a.x,h,0],[a.x,b.y+1.35,0],[a.x,b.y+1.35,b.z],[a.x,b.y,b.z]]}
    }
    if(a.type==='母线'&&b.type==='出线柜'){
      return {index,from,to,type:'secondary',width:b.width,
        points:[[b.x,a.y,a.z],[b.x,a.y,-2.95],[b.x,b.height,-2.95]]}
    }
    // Non-standard user routing remains visible in the projected link layer.
    return null
  })
  return {slots,feeds}
}
