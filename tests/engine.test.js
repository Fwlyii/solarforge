import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sample, parseTable, check, normalize, generate, repair, inject, importTables } from '../src/engine.js'

test('先导入点表再导入配电设备也能识别场景，保留自定义数据', () => {
  const room = sample('room')
  room.points[0].value = 99
  const withPoints = importTables(sample(), { points: room.points })
  const next = importTables(withPoints, { devices:room.devices, points:withPoints.points, links:room.links })
  assert.deepEqual(next, room)
  assert.deepEqual(check(next), [])
})

test('单独导入通用变压器或混合清单时保留原场景', () => {
  const transformer = sample('room').devices[1]
  assert.equal(importTables(sample(), { devices:[transformer] }).scene, 'pv')
  assert.equal(importTables(sample('room'), {devices:[sample('room').devices[0], sample().devices[0]]}).scene, 'room')
})

const count = (config, type) => config.devices.filter(d => d.type === type).length

for (const scene of ['pv', 'room']) {
  test(scene + ' 示例具有可运行的拓扑、设备和测点', () => {
    const project = sample(scene)
    assert.equal(project.devices.length, 11)
    assert.equal(project.links.length, 10)
    assert.equal(project.points.length, scene === 'pv' ? 39 : 36)
    assert.deepEqual(check(project), [])
    assert.deepEqual(normalize(JSON.parse(JSON.stringify(project))), project)
    for (const d of project.devices) {
      const points = project.points.filter(p => p.deviceId === d.id)
      assert.ok(points.length >= 3)
      assert.ok(points.every(p => p.bound && Number.isFinite(p.value)))
      assert.ok(project.links.some(e => d.id === e.from || d.id === e.to))
    }
    const main = scene === 'pv' ? 'GRID01' : 'IN01'
    assert.equal(project.points.find(p => p.id === main + '.power').value, scene === 'pv' ? 2438.6 : 862.4)
  })

  test(scene + ' 注入三种独立问题，逐个修复或一键修复均无损', () => {
    const original = sample(scene)
    const broken = inject(original)
    const issues = check(broken)
    assert.deepEqual(original, sample(scene))
    assert.equal(issues.length, 3)
    assert.equal(issues.filter(item => item.level === 'error').length, 2)
    for (const issue of issues) {
      assert.ok(issue.fixable && issue.target && issue.title && issue.detail)
      const fixed = repair(broken, issue.id)
      assert.deepEqual(check(fixed).map(item => item.id), issues.map(item => item.id).filter(id => id !== issue.id))
    }
    assert.deepEqual(repair(broken), original)
    assert.deepEqual(repair(broken, '不存在的检查项'), broken)
    assert.deepEqual(check(broken), issues)
  })
}

test('自然语言可切换场景，指定项目名称、设备数量和组件范围', () => {
  const before = sample()
  const config = generate('改名为滨海配电房，配置 2 台变压器和 8 台出线柜，只显示负荷趋势、设备分布和设备列表', before)
  assert.deepEqual(before, sample())
  assert.equal(config.name, '滨海配电房')
  assert.equal(config.scene, 'room')
  assert.equal(count(config, '出线柜'), 8)
  assert.equal(count(config, '变压器'), 2)
  assert.deepEqual(config.widgets, ['trend', 'distribution', 'devices'])
  assert.deepEqual(check(config), [])
  const pv = generate('生成云岭光伏电站，包含 4 台逆变器、4 组光伏阵列、2 台汇流箱，加入功率预测、无人机巡检和电弧检测', config)
  assert.equal(pv.scene, 'pv')
  assert.equal(pv.name, '云岭光伏电站')
  assert.equal(count(pv, '逆变器'), 4)
  assert.equal(count(pv, '光伏阵列'), 4)
  assert.equal(count(pv, '汇流箱'), 2)
  assert.deepEqual(pv.widgets, ['trend', 'distribution', 'alarms', 'devices', 'forecast', 'inspection', 'arc'])
  assert.deepEqual(check(pv), [])
})

test('增减、重命名和按编号删除设备后，更新受影响的连线及测点', () => {
  const stage = generate('新增两台逆变器，隐藏告警列表，显示功率趋势')
  assert.equal(count(stage, '逆变器'), 5)
  assert.deepEqual(stage.widgets, ['trend', 'distribution', 'devices'])
  const edited = generate('删除 INV02，将 INV03 重命名为东侧逆变器，新增一台并网柜', stage)
  assert.equal(count(edited, '逆变器'), 4)
  assert.equal(count(edited, '并网柜'), 2)
  assert.equal(edited.devices.find(d => d.id === 'INV03').name, '东侧逆变器')
  assert.ok(!edited.links.some(e => e.from === 'INV02' || e.to === 'INV02'))
  assert.ok(!edited.points.some(p => p.deviceId === 'INV02'))
  assert.deepEqual(check(edited), [])
  assert.deepEqual(check(generate('删除全部汇流箱，减少一台逆变器', edited)), [])
  assert.equal(count(generate('将逆变器数量调整为十二台', edited), '逆变器'), 12)
  assert.throws(() => generate('配置 49 台逆变器'), /48/)
  assert.throws(() => generate('减少 50 台逆变器'), /数量/)
  assert.throws(() => generate('配置 -1 台逆变器'), /整数/)
  assert.throws(() => generate('配置 2.5 台逆变器'), /整数/)
})

test('按指令编辑实际拓扑及测点绑定，可与新增设备合并执行', () => {
  const changed = generate('请帮我生成山海光伏电站，先断开 PV01 → CB01，再连接 PV01 → CB02，解绑 INV01.power')
  assert.equal(changed.name, '山海光伏电站')
  assert.ok(changed.links.some(e => e.from === 'PV01' && e.to === 'CB02'))
  assert.ok(!changed.links.some(e => e.from === 'PV01' && e.to === 'CB01'))
  assert.equal(changed.points.find(p => p.id === 'INV01.power').bound, false)
  assert.equal(check(changed).length, 1)
  const next = generate('新增一台逆变器，绑定 INV01.power 到 INV01，连接 CB01 -> INV04', changed)
  assert.ok(next.links.some(e => e.from === 'CB01' && e.to === 'INV04'))
  assert.deepEqual(check(next), [])
  assert.throws(() => generate('连接 INV01 到 BAD', next), /设备编号/)
  assert.throws(() => generate('解绑 不存在的测点', next), /测点编号/)
})

test('设备监测类展示要求不应触发设备数量修改', () => {
  const config = generate('隐藏逆变器趋势，新增光伏阵列巡检，只显示设备监测和告警')
  assert.deepEqual(config.devices, sample().devices)
  assert.deepEqual(config.widgets, ['devices', 'alarms'])
  assert.equal(count(generate('逆变器由 3 台增加到 5 台'), '逆变器'), 5)
})

test('导入中文、英文、带 BOM 的 CSV 和双引号转义的项目名', () => {
  const devices = parseTable('\uFEFF设备编号,设备名称,设备类型\r\nA1,"屋顶, ""A区""",光伏阵列\r\nB,并网计量,并网柜', 'devices')
  assert.deepEqual(devices[0], { id: 'A1', name: '屋顶, "A区"', type: '光伏阵列' })
  const links = parseTable('source\ttarget\nA1\tB', 'links')
  const points = parseTable('测点ID，设备ID，测点名称，单位，数值，是否绑定\nA，A1，电流，A，10.8，是\nB1，B，功率因数，1，0.96，1', 'points')
  assert.deepEqual(points.map(p => p.kind), ['current', 'factor'])
  const imported = normalize({ scene: 'pv', name: '新站点', devices, links, points })
  assert.deepEqual(check(imported), [])
  const renamed = generate('改名为一号场站，显示设备分布、功率趋势', imported)
  assert.equal(renamed.name, '一号场站')
  assert.deepEqual(renamed.points, points)
  assert.deepEqual(renamed.links, links)
  assert.deepEqual(renamed.devices, devices)
  assert.deepEqual(parseTable(JSON.stringify({ devices }), 'devices'), devices)
  assert.deepEqual(parseTable(JSON.stringify(points), 'points'), points)
})

test('带设备前缀的点号可自动绑定，明确给出的禁用状态不会被覆盖', () => {
  const config = {
    name: '测试', scene: 'room',
    devices: [{ id: '3-A', name: '三号柜', type: '配电柜' }], links: [],
    points: parseTable('id,name,value,unit,bound\n3-A.voltage,电压,401,V,\n3-A.power,有功功率,240,kW,false', 'points'),
  }
  const normalized = normalize(config)
  assert.deepEqual(normalized.points.map(p => [p.deviceId, p.bound]), [['3-A', true], ['3-A', false]])
  assert.deepEqual(check(repair(normalized)), [])
})

test('非空自定义点表中的数值与单位保持原样，无法安全换算的单位不自动修复', () => {
  const config = sample()
  config.points[0].value = 121.34
  config.points[0].unit = 'A'
  config.points[1].unit = 'kW/m²'
  config.points[1].value = 0.806
  const edited = generate('新增 2 组光伏阵列', config)
  assert.deepEqual(edited.points[0], config.points[0])
  assert.equal(check(edited).length, 2)
  const fixed = repair(edited)
  assert.equal(fixed.points[1].value, 806)
  assert.equal(fixed.points[1].unit, 'W/m²')
  assert.deepEqual(fixed.points[0], config.points[0])
  assert.equal(check(fixed).length, 1)
  assert.equal(check(fixed)[0].fixable, false)
})

test('连接问题、孤立设备、缺设备、重号、回路和未绑定测点均可检出', () => {
  const config = sample()
  config.devices.push({ id: 'EX01', name: '备用柜', type: '配电柜' }, { ...config.devices[1] })
  config.links.push({ ...config.links[0] }, { from: 'INV01', to: 'PV01' }, { from: 'TR01', to: 'TR01' }, { from: 'BAD', to: 'TR01' })
  config.points.push({ ...config.points[0], deviceId: 'BAD' })
  config.points[2].bound = false
  const titles = check(config).map(issue => issue.title)
  for (const term of ['孤立设备', '缺少测点', '设备编号重复', '连接重复', '环路', '连接自身', '缺失的设备编号', '测点编号重复', '关联设备不存在', '未正确绑定']) {
    assert.ok(titles.some(title => title.includes(term)), term)
  }
  assert.ok(check(repair(config)).every(issue => !issue.fixable))
})

test('坏文件在生成前给出可读错误，限制可渲染数据的结构与规模', () => {
  assert.throws(() => parseTable('', 'devices'), /为空/)
  assert.throws(() => parseTable('id,name,type\nA,"设备,测试', 'devices'), /引号/)
  assert.throws(() => parseTable('id,name,type\nA,设备', 'devices'), /列数/)
  assert.throws(() => parseTable('id,id,type\nX,Y,Z', 'devices'), /重复/)
  assert.throws(() => parseTable('id,deviceId,name,unit,value\nP,D,电流,A,1e1000', 'points'), /数值/)
  assert.throws(() => parseTable('{"devices":[]', 'devices'), /JSON/)
  assert.throws(() => parseTable('[{"id":"A","name":"P","type":"柜","__proto__":{}}]', 'devices'), /字段名/)
  assert.throws(() => normalize({ ...sample(), scene: 'unknown' }), /scene/)
  assert.throws(() => normalize({ ...sample(), widgets: ['bad'] }), /组件/)
  assert.throws(() => normalize({ ...sample(), links: [{ from: {}, to: 1 }] }), /文本/)
  assert.throws(() => normalize({ ...sample(), devices: Array(241).fill({}) }), /240/)
  assert.throws(() => normalize({ ...sample(), devices: [{ id: '__proto__', name: 'A', type: 'B' }] }), /字符/)
  assert.equal({}.polluted, undefined)
})
