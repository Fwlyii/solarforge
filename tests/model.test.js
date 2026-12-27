import test from 'node:test'
import assert from 'node:assert/strict'
import { sample, normalize } from '../src/engine.js'
import { generateWithModel } from '../src/model.js'

const args = {
  base: sample('pv'), model: 'local-demo:7b', prompt: '新增一台逆变器，保留告警',
  endpoint: 'http://localhost:11434/v1/chat/completions',
}
const run = changes => generateWithModel({ ...args, ...changes })
const reply = plan => Response.json({ choices: [{ message: { content: JSON.stringify(plan) } }] })
const count = (config, type) => config.devices.filter(device => device.type === type).length

test('模型只收到文字需求与统计，编辑后保留本地自定义设备、测点和原始工程', async t => {
  const base = sample()
  base.name = '内部场站'
  base.devices[0].name = '机密设备'
  base.devices.push({ id: 'secret-id', name: 'private name', type: 'private type' })
  base.points[0].value = 987654
  base.links.push({ from: 'secret-id', to: 'PV01' })
  const original = structuredClone(base)
  const plan = { counts: { 逆变器: 4 }, widgets: ['alarms'] }
  const mock = t.mock.method(globalThis, 'fetch', async () => reply(plan))
  const result = await run({ base })
  assert.equal(mock.mock.callCount(), 1)
  const [url, options] = mock.mock.calls[0].arguments
  assert.equal(url, args.endpoint)
  assert.equal(options.credentials, 'omit')
  assert.equal(options.redirect, 'error')
  assert.equal(options.referrerPolicy, 'no-referrer')
  assert.equal(options.method, 'POST')
  assert.deepEqual(options.headers, { 'Content-Type': 'application/json' })
  const body = JSON.parse(options.body)
  assert.equal(body.model, args.model)
  assert.equal(body.stream, false)
  assert.equal(body.messages.length, 2)
  assert.deepEqual(JSON.parse(body.messages[1].content), {
    prompt: args.prompt, scene: 'pv', widgets: base.widgets,
    counts: { 光伏阵列: 3, 汇流箱: 3, 逆变器: 3, 升压变压器: 1, 并网柜: 1, 其他: 1 },
  })
  assert.doesNotMatch(options.body, /内部场站|机密设备|secret-id|private|987654|PV01/)
  assert.deepEqual(result.plan, plan)
  assert.deepEqual(result.config.widgets, ['alarms'])
  assert.equal(result.config.name, base.name)
  assert.equal(result.config.points[0].value, 987654)
  assert.equal(count(result.config, '逆变器'), 4)
  assert.ok(result.config.links.some(edge => edge.from === 'secret-id'))
  assert.ok(result.config.points.some(point => point.deviceId === 'INV04'))
  assert.deepEqual(result.config, normalize(result.config))
  assert.deepEqual(base, original)
})

test('切换场景后按目标总数生成设备和拓扑，名称只作为文本使用', async t => {
  const plan = {
    scene: 'room', name: '光伏电站，增加 8 台进线柜，隐藏告警',
    counts: { 进线柜: 2, 变压器: 3, 母线: 4, 出线柜: 8 },
    widgets: ['trend', 'devices', 'alarms'],
  }
  t.mock.method(globalThis, 'fetch', async () => reply(plan))
  const { config } = await run({ endpoint: 'https://example.org/proxy/chat/completions/' })
  assert.equal(config.scene, 'room')
  assert.equal(config.name, plan.name)
  assert.deepEqual(config.widgets, plan.widgets)
  assert.equal(config.devices.length, 17)
  for (const [type, value] of Object.entries(plan.counts)) assert.equal(count(config, type), value)
  assert.ok(config.links.some(edge => edge.to === 'OUT08'))
  assert.ok(config.points.some(point => point.deviceId === 'OUT08'))
})

test('接受本机 HTTP 回环地址及数量边界并保留未指定组件', async t => {
  const plan = { counts: { 光伏阵列: 48, 汇流箱: 0, 逆变器: 8, 升压变压器: 4, 并网柜: 2 } }
  t.mock.method(globalThis, 'fetch', async () => reply(plan))
  for (const host of ['127.0.0.1', '[::1]']) {
    const { config } = await run({ endpoint: 'http://' + host + ':8080/v1/chat/completions' })
    for (const [type, value] of Object.entries(plan.counts)) assert.equal(count(config, type), value)
    assert.deepEqual(config.widgets, args.base.widgets)
  }
})

test('地址、输入和已取消请求在网络访问之前拒绝', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => reply({}))
  for (const endpoint of [
    '', '/v1/chat/completions', 'javascript:void(0)', 'https://example.org/v1/',
    'http://localhost.example.org/chat/completions', 'http://127.0.0.1.example.org/chat/completions',
    'http://192.168.0.1/chat/completions', 'https://user:pass@example.org/chat/completions',
    'https://example.org/chat/completions?key=private', 'https://example.org/chat/completions#key',
    'http://localhost@evil.test/chat/completions', 'http://[::2]/chat/completions',
  ]) await assert.rejects(run({ endpoint }), /接口/)
  await assert.rejects(run({ model: '  ' }), /模型名/)
  await assert.rejects(run({ prompt: '' }), /需求/)
  await assert.rejects(run({ signal: AbortSignal.abort() }), { name: 'AbortError' })
  assert.equal(mock.mock.callCount(), 0)
})

test('拒绝模型越权编辑、错误场景、错误类型和非法数量', async t => {
  let plan
  t.mock.method(globalThis, 'fetch', async () => reply(plan))
  for (plan of [
    null, [], {}, { scene: null }, { scene: 'solar' }, { name: 12 }, { name: '' },
    { counts: null }, { counts: {} }, { counts: { 母线: 2 } }, { counts: { 逆变器: '3' } },
    { counts: { 逆变器: -1 } }, { counts: { 逆变器: 49 } }, { counts: { 逆变器: 1.5 } },
    { widgets: 'devices' }, { widgets: ['trend', 'trend'] }, { widgets: ['script'] },
    { links: [] }, { points: [] }, { devices: [] }, JSON.parse('{"__proto__":{}}'),
  ]) await assert.rejects(run())
})

test('拒绝异常响应，避免把服务器错误详情回显到前端', async t => {
  let response
  t.mock.method(globalThis, 'fetch', async () => response)
  for (const [status, expected] of [[403, /鉴权/], [429, /稍后/], [500, /HTTP 500/]]) {
    response = new Response('private server log', { status })
    await assert.rejects(run(), error => expected.test(error.message) && !error.message.includes('private'))
  }
  response = { redirected: true }
  await assert.rejects(run(), /重定向/)
  response = new Response('<html>proxy</html>')
  await assert.rejects(run(), /JSON/)
  response = Response.json({ choices: [] })
  await assert.rejects(run(), /非流式/)
  response = Response.json({ choices: [{ message: { content: '不会生成' } }] })
  await assert.rejects(run(), /合法 JSON/)
})

test('生成过程中取消请求会中止 fetch', async t => {
  const controller = new AbortController()
  t.mock.method(globalThis, 'fetch', (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  }))
  const pending = run({ signal: controller.signal })
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
})
