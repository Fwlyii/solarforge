import { generate, normalize } from './engine.js'

// 模型只能调整这些配置。设备编号、拓扑、测点与模拟数值始终由本地引擎处理。
const types = {
  pv: ['光伏阵列', '汇流箱', '逆变器', '升压变压器', '并网柜'],
  room: ['进线柜', '变压器', '母线', '出线柜'],
}
const widgets = ['trend', 'distribution', 'alarms', 'devices', 'forecast', 'inspection', 'arc']
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const instructions = [
  '将用户的电气组态需求翻译成一个 JSON 对象。只输出 JSON，不要 Markdown、解释或多余字段。',
  '只包含要求变更的字段。支持 scene、name、counts、widgets。无法表达时返回 {}。',
  'scene 可为 pv（光伏电站）或 room（配电房），只在明确切换场景时指定。切换会从新场景样例开始。',
  'name 只能是用户明确提出的项目名称，最长 96 字。',
  'counts 为各设备类型的目标总数，只写需要调整的类型。每项为 0 至 48 的整数。增减时根据当前数量计算总数。',
  'pv 类型为 ' + types.pv.join('、') + '。room 类型为 ' + types.room.join('、') + '。',
  'widgets 为修改后的完整有序列表。保留未要求删除的组件，除非用户明确要求只显示某些组件。',
  'trend 趋势，distribution 分布，alarms 告警，devices 设备列表，forecast 预测，inspection 巡检，arc 电弧。',
  '示例 {"scene":"room","name":"园区配电房","counts":{"出线柜":8},"widgets":["trend","devices","alarms"]}',
].join('\n')

function endpointURL(endpoint) {
  const raw = typeof endpoint === 'string' ? endpoint.trim() : ''
  let url
  try { url = new URL(raw) } catch { throw Error('请填写完整的模型接口地址') }
  if (!/^https?:\/\/[^/]/i.test(raw) || /[\s\\?#]/.test(raw) || url.username || url.password ||
    raw.split('/')[2].includes('@') || !/\/chat\/completions\/?$/.test(url.pathname)) {
    throw Error('接口地址须以 /chat/completions 结尾，不能含凭据、查询参数或片段')
  }
  const loopback = ['localhost', '[::1]'].includes(url.hostname) || /^127(\.\d{1,3}){3}$/.test(url.hostname)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
    throw Error('远程模型接口须使用 HTTPS，只有本机回环地址可以使用 HTTP')
  }
  return url.href
}

function context(prompt, { scene, devices, widgets }) {
  const counts = {}
  for (const { type } of devices) {
    // 导入表的自定义类型可能包含站点信息，仅发送已知类别的计数。
    const group = types[scene].includes(type) ? type : '其他'
    counts[group] = (counts[group] ?? 0) + 1
  }
  return { prompt, scene, counts, widgets }
}

function parsePlan(content, currentScene) {
  if (typeof content !== 'string' || !content.trim() || content.length > 4096) {
    throw Error('模型未返回有效的编辑计划，请检查接口是否支持非流式 Chat Completions')
  }
  let plan
  try { plan = JSON.parse(content) } catch { throw Error('模型返回的编辑计划不是合法 JSON，请重试或改用本地规则') }
  if (!object(plan) || Object.keys(plan).some(key => !['scene', 'name', 'counts', 'widgets'].includes(key))) {
    throw Error('编辑计划包含不支持的字段，只接受 scene、name、counts 和 widgets')
  }
  if (!Object.keys(plan).length) throw Error('模型未提出可用修改，请明确场景、设备数量或组件需求')
  if ('scene' in plan && !['pv', 'room'].includes(plan.scene)) throw Error('编辑计划中的场景须为 pv 或 room')
  if ('name' in plan && (typeof plan.name !== 'string' || !plan.name.trim() || plan.name.length > 96)) {
    throw Error('编辑计划中的项目名称应为 1 到 96 字的文本')
  }
  if ('counts' in plan) {
    if (!object(plan.counts) || !Object.keys(plan.counts).length) throw Error('编辑计划中的 counts 须包含设备类型和数量')
    for (const [type, count] of Object.entries(plan.counts)) {
      if (!types[plan.scene ?? currentScene].includes(type)) throw Error('编辑计划中的设备类型与场景不匹配')
      if (!Number.isInteger(count) || count < 0 || count > 48) throw Error('每种设备的数量须为 0 到 48 的整数')
    }
  }
  if ('widgets' in plan && (!Array.isArray(plan.widgets) || plan.widgets.some(key => !widgets.includes(key))
    || new Set(plan.widgets).size !== plan.widgets.length)) throw Error('编辑计划中的组件列表有未知项或重复项')
  return plan
}

async function requestPlan(url, model, input, signal) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timeout = setTimeout(abort, 90_000)
  signal?.addEventListener('abort', abort, { once: true })
  try {
    if (signal?.aborted) abort()
    controller.signal.throwIfAborted()
    const response = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model, stream: false,
        messages: [
          { role: 'system', content: instructions },
          { role: 'user', content: JSON.stringify(input) },
        ],
      }),
    })
    if (response.redirected) throw Error('模型接口不能重定向，请直接填写最终地址')
    if (!response.ok) {
      if ([401, 403].includes(response.status)) throw Error('模型接口拒绝访问，请在自有服务端配置鉴权')
      if (response.status === 429) throw Error('模型接口请求过多，请稍后再试')
      throw Error('模型接口返回 HTTP ' + response.status + '，请核对地址和模型名')
    }
    const result = await response.json()
    controller.signal.throwIfAborted()
    return parsePlan(result?.choices?.[0]?.message?.content, input.scene)
  } catch (error) {
    if (signal?.aborted) throw new DOMException('已取消模型生成', 'AbortError')
    if (controller.signal.aborted) throw Error('模型响应超过 90 秒，请重试或改用本地规则')
    if (error instanceof SyntaxError) throw Error('接口未返回 JSON，请检查 Chat Completions 地址')
    if (error instanceof TypeError) throw Error('无法连接模型，请检查服务地址、跨域许可、本地网络访问权限和重定向设置')
    throw error
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', abort)
  }
}

export async function generateWithModel({ prompt, base, endpoint, model, signal }) {
  const url = endpointURL(endpoint)
  if (typeof model !== 'string' || !model.trim() || model.length > 160) throw Error('请填写有效的模型名')
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 4000) throw Error('请输入 1 到 4000 字的组态需求')
  const project = normalize(base)
  const plan = await requestPlan(url, model.trim(), context(prompt.trim(), project), signal)
  // 只有白名单设备类型和已验证的整数参与指令拼接，模型给出的名称始终作为纯文本。
  const scene = plan.scene ?? project.scene
  const commands = [scene === 'room' ? '配电房' : '光伏电站']
  for (const [type, count] of Object.entries(plan.counts ?? {})) commands.push('设置' + count + '台' + type)
  const next = generate(commands.join('，'), project)
  const config = normalize({ ...next, name: plan.name ?? next.name, widgets: plan.widgets ?? next.widgets })
  return { config, plan }
}
