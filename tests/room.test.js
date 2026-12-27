import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Raycaster, Vector3 } from 'three'
import { sample, generate } from '../src/engine.js'
import { ROOM_HOME, roomFraming, roomPlan } from '../src/plant/roomPlan.js'
import { roomCabinets } from '../src/plant/roomCabinets.js'
import { roomTransformers } from '../src/plant/roomTransformers.js'
import { roomBus } from '../src/plant/roomBus.js'

test('配电房围绕一周，窄屏、宽屏和俯视下地台与墙顶不会裁切',()=>{
  for(const [w,h] of [[320,260],[893,364],[1380,800],[1640,430]]){
    for(const pitch of [.12,ROOM_HOME.pitch,.76,1.475])for(let i=0;i<72;i++){
      const yaw=i*Math.PI/36
      const {scale,center}=roomFraming(w,h,yaw,pitch)
      for(const x of [-50.22,50.22])for(const z of [-17.09,17.09])for(const y of [-4,17.67]){
        const u=w/2+scale*(x*Math.cos(yaw)-z*Math.sin(yaw))
        const v=h/2+center+scale*((x*Math.sin(yaw)+z*Math.cos(yaw))*Math.sin(pitch)-y*Math.cos(pitch))
        assert.ok(u>=0 && u<=w && v>=0 && v<=h)
      }
    }
  }
})

test('每条接线从项目读取端点，改接母线时桥架与流光同步改道',()=>{
  const {devices,links}=sample('room')
  const {slots,feeds}=roomPlan(devices,links)
  assert.deepEqual(feeds.map(f=>f.type),['trench','trench','primary','primary',...Array(6).fill('secondary')])
  for(const [i,f] of feeds.entries()){
    assert.equal(f.index,i)
    assert.equal(f.from,links[i].from)
    assert.equal(f.to,links[i].to)
    const a=slots.get(f.from),b=slots.get(f.to)
    const p=f.points.at(0),q=f.points.at(-1)
    if(f.type==='trench'){
      assert.ok(Math.abs(p[0]-a.x)<a.width/2)
      assert.equal(q[0],b.x)
    }else if(f.type==='primary'){
      assert.deepEqual(p,[a.x,13*a.scale,0])
      assert.deepEqual(q,[a.x,b.y,b.z])
    }else{
      assert.deepEqual(p,[b.x,a.y,a.z])
      assert.deepEqual(q,[b.x,b.height,-2.95])
    }
  }
  links[4]={from:'BUS02',to:'OUT01'}
  links[5]={from:'IN01',to:'OUT02'}
  const updated=roomPlan(devices,links)
  assert.equal(updated.feeds[4].points[0][2],slots.get('BUS02').z)
  assert.equal(updated.feeds[5],null)
  assert.equal(updated.feeds[6].index,6)
})

test('配电房扩容后，真实网格仍能拾取各设备，桥架与投影同源',()=>{
  for(const config of [sample('room'),generate('将出线柜数量调整为 8 台',sample('room'))]){
    const {devices,links}=config, scene=new Scene(), parts=new Map(), meshes=[]
    const {slots,feeds}=roomPlan(devices,links)
    const kit={scene,devices,slots,feeds,glow:()=>{},register(id,group,anchor){
      assert.ok(anchor.every(Number.isFinite))
      assert.ok(!parts.has(id))
      parts.set(id,group)
      group.traverse(m=>{
        if(!m.isMesh||(m.material.transparent&&!m.userData.pickSurface))return
        m.userData.device=id
        meshes.push(m)
      })
    }}
    roomCabinets(kit)
    roomTransformers(kit)
    const routes=roomBus(kit)
    scene.updateMatrixWorld(true)
    assert.equal(parts.size,devices.length)
    assert.equal(routes.length,links.length)
    routes.forEach((pts,i)=>{
      assert.deepEqual(pts[0].toArray(),feeds[i].points[0])
      assert.deepEqual(pts.at(-1).toArray(),feeds[i].points.at(-1))
      assert.ok(pts.every(v=>Number.isFinite(v.length())))
    })
    for(const d of devices){
      const {x,y,scale}=slots.get(d.id)
      const height=y??(scale?7.9*scale:6)
      const ray=new Raycaster(new Vector3(x,height,30),new Vector3(0,0,-1))
      const hit=ray.intersectObjects(meshes,false)[0]
      assert.equal(hit?.object.userData.device,d.id)
      if(d.type==='变压器'){
        const cageRay=new Raycaster(new Vector3(x,4.5*scale,30),new Vector3(0,0,-1))
        const screen=cageRay.intersectObjects(meshes,false)[0]?.object
        assert.equal(screen?.userData.pickSurface,true)
        assert.equal(screen?.userData.device,d.id)
      }
    }
  }
})

test('自定义数量下分区互不穿插，空设备组也可生成',()=>{
  for(const n of [0,1,2,3,4,5]){
    const devices=Object.entries({'进线柜':n,'变压器':n,'母线':n,'出线柜':n?12:0})
      .flatMap(([type,count])=>Array.from({length:count},(_,i)=>({id:type+i,type})))
    const {slots}=roomPlan(devices,[])
    assert.equal(slots.size,devices.length)
    let max=-48.7
    for(const s of [...slots.values()].sort((a,b)=>a.x-b.x)){
      if(s.type==='母线')continue
      const width=s.width??17.3*s.scale
      assert.ok(s.x-width/2>max)
      max=s.x+width/2
      assert.ok(max<48.7)
    }
  }
})
