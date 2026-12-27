// Anchors are in the transparent model's own (1000 × 430) drawing coordinates.
// They describe illustrative positions, not site coordinates. Every path starts
// and ends at a configured device and keeps the source table's direction.
const layouts = {
  pv: [
    ['光伏阵列', [[165,128],[314,94],[284,186]], [13,5]],
    ['汇流箱', [[359,171],[431,135],[444,222]], [13,76]],
    ['逆变器', [[520,123],[573,133],[628,145]], [48,4]],
    ['升压变压器', [[815,172]], [81,6]],
    ['并网柜', [[941,192]], [85,76]],
  ],
  room: [
    ['进线柜', [[133,261]], [12,4]],
    ['变压器', [[363,244],[534,235]], [43,4]],
    ['母线', [[413,119],[574,109]], [77,5]],
    ['出线柜', [[676,202],[729,195],[777,190],[822,187],[878,182],[936,174]], [86,77]],
  ],
}
export function projectScene(config, problems=[]) {
  const layout=layouts[config.scene]
  const groups=new Map(), nodes=[], index=new Map()
  const faults=new Set(problems.map(p=>p.target))
  for(const d of config.devices){
    if(!groups.has(d.type)) groups.set(d.type,[])
    groups.get(d.type).push(d)
  }
  const labels=[]
  for(const [type,items] of groups){
    const spec=layout.find(a=>a[0]===type)
    if(!spec)continue
    const [,spots,tag]=spec, group=[]
    items.forEach((d,i)=>{
      const [x,y]=spots[i%spots.length], row=Math.floor(i/spots.length)
      const pt={...d,x:x+(x>860?-1:1)*row*18,y:y+row*32,fault:faults.has(d.id)}
      nodes.push(pt)
      group.push(pt)
      index.set(d.id,pt)
    })
    labels.push({type,group,tag,capacity:Math.max(5,spots.length*2)})
  }
  const links=[]
  config.links.forEach(({from,to},i)=>{
    const a=index.get(from),b=index.get(to)
    if(!a||!b)return
    const lift=Math.min(34,Math.abs(b.x-a.x)*.09+10)
    // Split the quadratic at t = 0.5 to orient the direction marker on its tangent.
    const mx=(a.x+b.x)/2, my=(a.y+b.y)/2
    const path='M'+a.x+' '+a.y+' Q '+(a.x+mx)/2+' '+(a.y+my-lift)/2+' '+mx+' '+(my-lift/2)+' T '+b.x+' '+b.y
    links.push({from,to,path,key:i,fault:a.fault||b.fault})
  })
  // Dense imports, unfamiliar device types and missing references use the full
  // auto-layout, where all devices and any unresolved endpoints stay visible.
  const useGraph=nodes.length!==config.devices.length||!nodes.length||index.size!==nodes.length||
    links.length!==config.links.length||links.length>38||links.some(e=>e.from===e.to)||
    labels.some(l=>l.group.length>l.capacity)
  return {nodes,labels,links,useGraph}
}
