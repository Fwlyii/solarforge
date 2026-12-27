import { test } from 'node:test'
import assert from 'node:assert/strict'
import {sample, check, generate, inject} from '../src/engine.js'
import {projectScene} from '../src/sceneLayout.js'

for(const s of ['pv','room']){
  test(s+' 示意场景保留工程有向边，设备锚点唯一',()=>{
    const c=sample(s), scene=projectScene(c)
    assert.equal(scene.useGraph,false)
    assert.equal(new Set(scene.nodes.map(n=>[n.x,n.y].join(','))).size,c.devices.length)
    assert.deepEqual(scene.links.map(({from,to})=>({from,to})),c.links)
    assert.ok(scene.links.every(l=>!l.fault))
    assert.equal(projectScene(inject(c)).useGraph,true)
  })
}
test('修改路由和解绑会改变场景边与异常标识',()=>{
  const c=generate('断开 PV01 → CB01，连接 PV01 → CB02，解绑 INV01.power',sample())
  const scene=projectScene(c,check(c))
  assert.ok(scene.links.some(l=>l.from==='PV01'&&l.to==='CB02'))
  assert.ok(!scene.links.some(l=>l.from==='PV01'&&l.to==='CB01'))
  assert.ok(scene.links.find(l=>l.to==='INV01').fault)
  assert.equal(projectScene(generate('配置 28 台逆变器',sample())).useGraph,true)
})
