import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Raycaster, Vector3, Box3 } from 'three'
import { sample, generate } from '../src/engine.js'
import { HOME, framing, panelRows, zoomAt } from '../src/plant/optics.js'
import { electrical } from '../src/plant/electrical.js'

test('三维阵列按清单分区，所有支架保留通道且不越界', () => {
  for(let count=0;count<=6;count++) {
    const banks=panelRows(count)
    assert.equal(banks.length,count)
    let edge=-41
    for(const bank of banks){
      assert.ok(bank.length>0)
      for(const row of bank){
        assert.ok(row.width>0 && row.x-row.width/2>edge)
        edge=row.x+row.width/2
        assert.ok(edge<5)
      }
    }
  }
})

test('相机围绕光标缩放，达到上下限后焦点不漂移',()=>{
  let view=HOME
  const x=.175, y=-.14
  for(const factor of [1.4,1.5,10,1.4,.01,.4,2]){
    view=zoomAt(view,factor,x,y)
    assert.ok(view.zoom>=.72 && view.zoom<=4.4)
    assert.ok(Math.abs(view.x+view.zoom*x-x)<1e-8)
    assert.ok(Math.abs(view.y+view.zoom*y-y)<1e-8)
  }
})

test('桌面和手机环绕一周，默认缩放下地台与塔顶在画面内',()=>{
  for(const [w,h] of [[928,420],[790,351],[355,260],[1370,840]]) {
    for(let step=0;step<36;step++)for(const pitch of [.12,HOME.pitch,.82,1.475]){
      const yaw=step*Math.PI/18, {scale,center}=framing(w,h,yaw,pitch)
      function inside(x,y,z){
        const u=w/2+(x*Math.cos(yaw)-z*Math.sin(yaw))*scale
        const v=h/2+center+((x*Math.sin(yaw)+z*Math.cos(yaw))*Math.sin(pitch)-y*Math.cos(pitch))*scale
        assert.ok(u>=0&&u<=w&&v>=0&&v<=h)
      }
      for(const x of [-43,43])for(const z of [-29,29]){
        for(const a of [0,Math.PI/4,Math.PI/2])for(const y of [0,-7]){
          inside(x+Math.sign(x)*7*Math.cos(a),y,z+Math.sign(z)*7*Math.sin(a))
        }
      }
      inside(24.5,19,-25.4)
      inside(40.3,19,-16.4)
    }
  }
})

test('可拾取的电气模型与工程编号一一匹配，扩容后仍命中正确柜体',()=>{
  for(const config of [sample(),generate('新增两台逆变器',sample())]){
    const scene=new Scene(), items=new Map()
    electrical({scene,devices:config.devices,glow:()=>{},register(id,group,anchor){items.set(id,{group,anchor})}})
    scene.updateMatrixWorld(true)
    const ids=config.devices.filter(d=>d.type!=='光伏阵列').map(d=>d.id)
    assert.deepEqual([...items.keys()].sort(),ids.sort())
    for(const [id,{group,anchor}] of items){
      const bounds=new Box3().setFromObject(group,true)
      assert.ok([...bounds.min.toArray(),...bounds.max.toArray(),...anchor].every(Number.isFinite))
      const ray=new Raycaster(new Vector3(anchor[0],35,anchor[2]),new Vector3(0,-1,0))
      assert.ok(ray.intersectObject(group,true).length>0,id+' missing collision mesh')
    }
  }
})
