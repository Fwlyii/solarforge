// 本地确定性组态引擎。导入、指令编辑和检查共用同一份可序列化的工程结构。
const BASE_WIDGETS = ['trend', 'distribution', 'alarms', 'devices']
const WIDGETS = {
  trend: /趋势|曲线|功率变化|负荷变化|发电走势/,
  distribution: /分布|占比|构成|饼图|环图/,
  alarms: /告警|报警|预警/,
  devices: /设备(?:列表|清单|台账|状态|监测|监控|明细|表格)|设备表(?!现)/,
  forecast: /预测|预报/,
  inspection: /巡检|巡查|无人机|红外|缺陷识别/,
  arc: /电弧|拉弧/,
}
const LIMIT = { devices: 240, links: 1500, points: 5000 }
const TABLES = { devices: '设备清单', links: '连接关系', points: '数据点表' }
const TYPES = {
  pv: [
    ['光伏阵列', 'PV', 3, '光伏阵列|光伏方阵|光伏板|光伏组串|光伏组件|方阵|阵列|组串'],
    ['汇流箱', 'CB', 3, '直流汇流箱|汇流箱'],
    ['逆变器', 'INV', 3, '光伏逆变器|组串式逆变器|逆变器'],
    ['升压变压器', 'TR', 1, '升压变压器|箱式变压器|升压站|箱变|变压器'],
    ['并网柜', 'GRID', 1, '并网开关柜|并网柜|并网点'],
  ],
  room: [
    ['进线柜', 'IN', 1, '高压进线柜|低压进线柜|进线柜|进线开关|进线'],
    ['变压器', 'TR', 2, '配电变压器|干式变压器|变压器|主变'],
    ['母线', 'BUS', 2, '低压母线|母线段|母线'],
    ['出线柜', 'OUT', 6, '低压出线柜|馈线柜|出线柜|馈线回路|出线回路|馈线|出线'],
  ],
}
// 规范量纲、中文测点名和可接受的点表别名。
const METRICS = {
  power: ['kW', '有功功率', /有功功率|功率|负荷功率|负荷$|出力|activepower|^p$/i],
  voltage: ['V', '电压', /电压|voltage|^u$/i],
  current: ['A', '电流', /电流|current|^i$/i],
  temperature: ['℃', '温度', /温度|温升|temp/i],
  energy: ['kWh', '今日电量', /电量|电能|能耗|energy/i],
  frequency: ['Hz', '频率', /频率|freq/i],
  irradiance: ['W/m²', '辐照度', /辐照|日照强度|irradiance/i],
  efficiency: ['%', '转换效率', /效率|efficiency/i],
  load: ['%', '负载率', /负(?:载|荷)率|load/i],
  factor: ['1', '功率因数', /功率因[数素]|cosφ|factor|^pf$/i],
}
const FIELDS = {
  devices: {
    id: ['设备id', '设备编号', '设备编码', '设备标识', 'deviceid', 'code', '编号'],
    name: ['设备名称', '设备名', '名称', 'devicename'],
    type: ['设备类型', '类型', '类别', 'devicetype'],
  },
  links: {
    from: ['源设备id', '源设备', '起点id', '起点', '起始设备', '上游设备', '上游设备id', '上级设备', '源节点', 'source', 'sourceid', 'fromid', 'fromdeviceid'],
    to: ['目标设备id', '目标设备', '终点id', '终点', '终止设备', '下游设备', '下游设备id', '下级设备', '目标节点', 'target', 'targetid', 'toid', 'todeviceid'],
  },
  points: {
    id: ['测点id', '点位id', '数据点id', '测点编号', '测点编码', '点号', '点编号', '点位编号', '点位编码', '测点标识', '编号', 'pointid', 'tag', 'tagid'],
    deviceId: ['设备id', '设备编号', '设备编码', '所属设备id', '所属设备', '绑定设备', '设备', 'device'],
    name: ['测点名称', '测点名', '点位名称', '点名', '数据点名称', '名称', 'pointname', 'tagname'],
    unit: ['单位', '量纲', '工程单位', '测量单位'],
    value: ['值', '初值', '当前值', '实时值', '数值', '模拟值', '初始值', '测量值', 'initialvalue'],
    kind: ['类型', '测点类型', '点位类型', '指标类型', '指标', '物理量', 'type', 'metric'],
    bound: ['绑定', '是否绑定', '已绑定', '绑定状态', 'isbound'],
  },
}
const REQUIRED = { devices: ['id', 'name', 'type'], links: ['from', 'to'], points: ['id', 'name', 'unit', 'value'] }
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)
const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const unique = values => [...new Set(values)]
const safeKey = key => !['__proto__', 'constructor', 'prototype'].includes(key)
const header = key => key.normalize('NFKC').replace(/[\s_-]/g, '').toLowerCase()
const round = n => Math.round(n * 100) / 100
const code = (prefix, i) => prefix + String(i).padStart(2, '0')
const labels = {
  id: '编号', name: '名称', type: '设备类型', from: '起点', to: '终点', deviceId: '所属设备',
  kind: '测点类型', value: '数值', unit: '单位', bound: '绑定状态',
}

function clean(v, field, allowBlank = false) {
  if (typeof v !== 'string' && !(typeof v === 'number' && Number.isFinite(v))) {
    if (allowBlank && v == null) return ''
    throw Error(field + '应为文本或数字')
  }
  const str = String(v).trim()
  if (!allowBlank && !str) throw Error(field + '不能为空')
  if (str.length > 96 || !safeKey(str) || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(str)) {
    throw Error(field + '包含不支持的字符或超过 96 字')
  }
  return str
}

function metric(kind, name) {
  const key = kind.toLowerCase()
  if (own(METRICS, key)) return key
  // “功率因数”优先于“功率”。未知物理量保留，避免将自定义单位误判为错。
  const candidates = ['factor', ...Object.keys(METRICS)]
  for (const text of [kind, name]) {
    const match = candidates.find(k => METRICS[k][2].test(text))
    if (match) return match
  }
  return kind || 'custom'
}

function asBound(input, id, context) {
  if (input == null || input === '') return Boolean(id)
  if (typeof input === 'boolean') return input
  const text = clean(input, context + '绑定状态').toLowerCase()
  if (/^(1|true|yes|是|已绑定|绑定|已连接)$/.test(text)) return true
  if (/^(0|false|no|否|未绑定|未连接)$/.test(text)) return false
  throw Error(context + '绑定状态须为 true、false、1、0、是或否')
}

function normalizeRows(rows, key) {
  if (!Array.isArray(rows)) throw Error(TABLES[key] + '应为数组')
  if (rows.length > LIMIT[key]) throw Error(TABLES[key] + '最多支持 ' + LIMIT[key] + ' 行')
  const aliases = new Map()
  for (const [prop, names] of Object.entries(FIELDS[key])) {
    for (const name of [prop, ...names]) aliases.set(header(name), prop)
  }
  return rows.map((row, index) => {
    const at = TABLES[key] + '第 ' + (index + 1) + ' 条的'
    if (!plain(row)) throw Error(at + '格式有误，需为对象')
    const obj = Object.create(null)
    for (const [column, value] of Object.entries(row)) {
      if (!safeKey(column)) throw Error(at + '字段名不合法')
      const field = aliases.get(header(column))
      if (!field) continue
      if (own(obj, field)) throw Error(at + labels[field] + '字段重复')
      obj[field] = value
    }
    for (const field of REQUIRED[key]) {
      if (!own(obj, field)) throw Error(at + labels[field] + '字段缺失 (' + field + ')')
    }
    const read = (field, blank = false) => clean(obj[field], at + labels[field], blank)
    if (key === 'devices') return { id: read('id'), name: read('name'), type: read('type') }
    if (key === 'links') return { from: read('from', true), to: read('to', true) }
    const id = read('id')
    const name = read('name')
    const valueText = read('value')
    const value = Number(valueText)
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(valueText) || !Number.isFinite(value) || Math.abs(value) > 1e15) {
      throw Error(at + '数值应为有限十进制数，绝对值不超过 10¹⁵')
    }
    const kind = metric(read('kind', true), name)
    const deviceId = read('deviceId', true)
    const prefix = /[.:/_-]/.test(id) && id
    return { id, deviceId, name, unit: read('unit', true), value, kind, bound: asBound(obj.bound, deviceId || prefix, at) }
  })
}

// 扫描带引号的 CSV，保留名称中的逗号及转义双引号。也接受 Excel 复制出的制表符分隔表。
function csvRows(text, key) {
  const first = text.split(/\r?\n/, 1)[0].replace(/"(?:[^"]|"")*"/g, '')
  const delimiter = ['\t', ',', '，', ';', '；'].find(d => first.includes(d))
  if (!delimiter) throw Error('未识别到表头，请使用带表头的 CSV 或 JSON 数组')
  const rows = []
  let field = '', row = [], quoted = false, closed = false
  const finish = () => {
    if (row.length >= 128) throw Error('CSV 列数过多，最多支持 128 列')
    row.push(field.trim())
    field = ''
    closed = false
  }
  for (let i = 0; i <= text.length; i++) {
    const c = i === text.length ? '\n' : text[i]
    if (quoted) {
      if (c !== '"') field += c
      else if (text[i + 1] === '"') { field += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (c === delimiter) finish()
    else if (c === '\n' || c === '\r') {
      finish()
      if (row.some(Boolean)) rows.push(row)
      if (rows.length > LIMIT[key] + 1) throw Error(TABLES[key] + '最多支持 ' + LIMIT[key] + ' 行')
      row = []
      if (c === '\r' && text[i + 1] === '\n') i++
    } else if (c === '"' && !closed && !field.trim()) quoted = true
    else if (c === '"' || (closed && !/\s/.test(c))) throw Error('第 ' + (rows.length + 1) + ' 行引号格式错误')
    else field += c
  }
  if (quoted) throw Error('CSV 引号没有闭合')
  if (rows.length < 2) throw Error('请提供表头及至少一条数据')
  const columns = rows.shift()
  if (columns.some(x => !x) || unique(columns.map(header)).length !== columns.length) throw Error('CSV 表头为空或重复')
  return rows.map((fields, i) => {
    if (fields.length !== columns.length) throw Error('CSV 第 ' + (i + 2) + ' 行列数与表头不一致')
    return Object.fromEntries(columns.map((column, j) => [column, fields[j]]))
  })
}

export function parseTable(text, key) {
  if (!own(TABLES, key)) throw Error('不支持的表类型')
  if (typeof text !== 'string' || !text.trim()) throw Error(TABLES[key] + '为空')
  if (text.length > 3_000_000) throw Error('表格过大，请减少数据行数')
  const raw = text.trim()
  let rows
  if (/^[\[{]/.test(raw)) {
    try { rows = JSON.parse(raw) } catch { throw Error(TABLES[key] + ' JSON 格式错误，请检查逗号、引号和括号') }
    if (plain(rows) && own(rows, key)) rows = rows[key]
  } else rows = csvRows(raw, key)
  return normalizeRows(rows, key)
}

export function normalize(config) {
  if (!plain(config) || !['pv', 'room'].includes(config.scene)) throw Error('工程 scene 必须为 pv 或 room')
  if (Object.keys(config).some(key => !safeKey(key))) throw Error('工程中含有不安全的字段名')
  const name = clean(config.name, '项目名称')
  const widgets = config.widgets === undefined ? BASE_WIDGETS : config.widgets
  if (!Array.isArray(widgets) || widgets.length > 32 || widgets.some(k => typeof k !== 'string' || !own(WIDGETS, k))) {
    throw Error('widgets 须为已支持的组件数组：' + Object.keys(WIDGETS).join('、'))
  }
  const devices = normalizeRows(config.devices, 'devices')
  const links = normalizeRows(config.links, 'links')
  const points = normalizeRows(config.points, 'points')
  const byId = new Set(devices.map(d => d.id))
  // 缺少所属设备列时，可由 INV01.power、INV01_P 等带设备前缀的点号反推。避免覆盖手工指定的 false。
  for (const p of points) {
    if (p.deviceId) continue
    for (let i = p.id.length - 1; i > 0; i--) {
      if (/[.:/_-]/.test(p.id[i]) && byId.has(p.id.slice(0, i))) {
        p.deviceId = p.id.slice(0, i)
        break
      }
    }
    if (!p.deviceId) p.bound = false
  }
  return { scene: config.scene, name, devices, links, points, widgets: unique(widgets) }
}

function layers(scene, devices) {
  return TYPES[scene].map(([type]) => devices.filter(d => d.type === type)).filter(group => group.length)
}

// 相邻层按序分支或汇合，允许任意层的设备数量不同。每台设备至少有一条相邻连线。
function wire(scene, devices) {
  const stages = layers(scene, devices)
  const links = []
  for (let i = 1; i < stages.length; i++) {
    const left = stages[i - 1], right = stages[i]
    const count = Math.max(left.length, right.length)
    for (let j = 0; j < count; j++) {
      links.push({
        from: left[Math.floor(j * left.length / count)].id,
        to: right[Math.floor(j * right.length / count)].id,
      })
    }
  }
  return links
}

// 这些是展示用快照，按场景和设备数量生成，不能作为现场电气整定依据。
function measurements(scene, devices) {
  const out = []
  const groups = layers(scene, devices)
  if (!groups.length) return out
  const pv = scene === 'pv'
  const base = pv ? 2438.6 * groups[0].length / 3 : 862.4 * groups.at(-1).length / 6
  const loss = { 光伏阵列: 1.028, 汇流箱: 1.025, 逆变器: 1.008, 升压变压器: 1.001, 并网柜: 1,
    进线柜: 1, 变压器: 0.989, 母线: 0.988, 出线柜: 0.985 }
  for (const group of groups) {
    group.forEach(({ id, type }, index) => {
      const skew = group.length > 1 ? 2 * index / (group.length - 1) - 1 : 0
      const power = base * loss[type] * (1 - 0.035 * skew) / group.length
      const add = (kind, n, name = METRICS[kind][1]) => {
        out.push({ id: id + '.' + kind, deviceId: id, name, unit: METRICS[kind][0], value: round(n), kind, bound: true })
      }
      add('power', power, ['光伏阵列', '汇流箱'].includes(type) ? '直流功率' : '有功功率')
      if (type === '光伏阵列') {
        add('irradiance', 846 - 24 * skew)
        add('temperature', 45.6 - 1.4 * skew, '组件温度')
      } else if (type === '汇流箱') {
        const voltage = 905 + skew * 6.2
        add('voltage', voltage, '直流电压')
        add('current', power * 1000 / voltage, '直流电流')
      } else if (type === '逆变器') {
        add('voltage', 800 + 1.6 * skew, '交流电压')
        add('efficiency', 98.34 + 0.13 * skew)
        add('temperature', 51.4 - 2.8 * skew, '散热器温度')
      } else if (type.endsWith('变压器')) {
        add('temperature', 58.2 + 1.4 * skew, pv ? '上层油温' : '绕组温度')
        add('load', power * 100 / ((pv ? 3150 : 630) * (pv ? 0.99 : 0.96)))
      } else {
        const main = type === '并网柜' || type === '进线柜'
        const voltage = main ? 10020 : 401 + skew * 2.5
        add('voltage', voltage, '线电压')
        add('current', power * 1000 / (Math.sqrt(3) * voltage * (pv ? 0.99 : 0.96)), '线电流')
        if (main) {
          add('energy', power * (pv ? 13842.8 / 2438.6 : 6820.4 / 862.4), pv ? '今日发电量' : '今日用电量')
          add('frequency', 50.01)
          add('factor', pv ? 0.99 : 0.96)
        }
      }
    })
  }
  return out
}

function device(type, prefix, number) {
  return { id: code(prefix, number), name: number + '号' + type, type }
}

export function sample(scene = 'pv') {
  if (!own(TYPES, scene)) throw Error('未知示例场景')
  const devices = TYPES[scene].flatMap(([type, prefix, count]) =>
    Array.from({ length: count }, (_, i) => device(type, prefix, i + 1)))
  return {
    scene, name: scene === 'pv' ? '云岭光伏电站' : '星河配电房',
    devices, links: wire(scene, devices), points: measurements(scene, devices), widgets: [...BASE_WIDGETS],
  }
}

// 清单能唯一确定场景时切换，同时保留之前导入的自定义表。
export function importTables(base, tables) {
  const types = new Set((tables.devices || []).map(row => row.type))
  const suitable = Object.keys(TYPES).filter(scene => TYPES[scene].some(([type]) => type !== '变压器' && types.has(type)))
  const switched = suitable.length === 1 && suitable[0] !== base.scene
  const project = switched ? sample(suitable[0]) : base
  return normalize({ ...project, ...tables })
}

function countOf(token) {
  if (/^\d+$/.test(token)) return Number(token)
  const digit = c => '零一二三四五六七八九'.indexOf(c === '两' ? '二' : c)
  if (token.includes('百')) return 100
  if (!token.includes('十')) return Number([...token].map(digit).join(''))
  const [tens, ones] = token.split('十')
  return (tens ? digit(tens) : 1) * 10 + (ones ? digit(ones) : 0)
}

const OP = /不显示|不展示|不需要|不要|去除|移除|关闭|隐藏|取消|减少到|减少至|减少|减去|删除|去掉|删掉|删去|减掉|移走|减至|增加到|增加至|新增|增设|增加|加上|加装|添加|再加|加入|开启|打开|显示|启用|展示|需要|保留|包含|创建|生成|配置|设置|恢复|调整为|改为|改成|设为|扩展至|扩容至|缩减至/g
function action(text, fallback) {
  const last = text.match(OP)?.at(-1)
  if (!last) return fallback
  if (/^(不|去|移|关闭|隐藏|取消|减少|减去|删除|删|减掉)/.test(last)) return 'remove'
  if (/^(新增|增设|增加|加上|加装|添加|再加|加入)$/.test(last)) return 'add'
  return 'set'
}

function editWidgets(prompt, existing) {
  const widgets = new Set(existing)
  const start = prompt.search(/(?:只|仅)(?:要|显示|展示|保留|开启|需要|添加)|组件替换为/)
  if (start >= 0 && Object.values(WIDGETS).some(re => re.test(prompt.slice(start)))) {
    widgets.clear()
    prompt = prompt.slice(start)
  }
  let mode = 'set'
  for (const clause of prompt.split(/[，,。；;、\n]|以及|并且|同时|并(?=隐藏|新增|显示|关闭|添加|开启|恢复|加入)|和/)) {
    mode = action(clause, mode)
    for (const [key, re] of Object.entries(WIDGETS)) {
      if (!re.test(clause)) continue
      if (mode === 'remove') widgets.delete(key)
      else widgets.add(key)
    }
  }
  return [...widgets]
}

function projectName(prompt) {
  prompt = prompt.replace(/^(?:(?:请你|请|帮我|为我|给我|麻烦|我想|我要)\s*)+/, '')
  const named = prompt.match(/(?:项目名称|站点名称|电站名称|名称|名字|改名|命名|名)(?:叫|为|是|改成|改为|[:：])\s*[「『“"《【]?([^「」『』“”"《》【】，,。；;、\n]+)/)
  if (named) return named[1].split(/(?:的)?(?:监控页面|监控大屏|监控系统)|并(?:添加|隐藏|显示|新增|开启|关闭|加入|配置)/)[0].trim()
  const title = prompt.match(/(?:新建|创建|生成|搭建|建立|为|^)(?:一个|一座|一套)?\s*[「『“"《【]?([\u4e00-\u9fa5a-zA-Z0-9_-]{1,24}?(?:光伏电站|光伏场站|配电房|配电室))/)
  if (title && !/^(请|帮|将|给|展示|切换|改|生成|建立|创建|新建|包含|配置|设计|显示|搭建|一个|一座|一套)/.test(title[1])) return title[1]
  return ''
}

function resize(scene, devices, text) {
  const specs = TYPES[scene]
  const aliases = specs.flatMap(([,,, pattern]) => pattern.split('|')).sort((a, b) => b.length - a.length)
  const matcher = new RegExp(aliases.join('|'), 'g')
  let mode = 'set', cursor = 0
  let result = [...devices]
  for (const match of text.matchAll(matcher)) {
    const [type, prefix] = specs.find(([,,, pattern]) => pattern.split('|').includes(match[0]))
    const before = text.slice(cursor, match.index)
    cursor = match.index + match[0].length
    const after = text.slice(cursor)
    const lead = before.match(/([0-9零一二两三四五六七八九十百]+)\s*(?:台|个|组|块|路|只|座|面|套|段|条|串|架)?\s*(?:的)?$/)
    const trail = after.match(/^\s*(?:的)?(?:数量|台数|总数)?\s*(?:(?:由|从)\s*[0-9零一二两三四五六七八九十百]+\s*(?:台|个|组|路|面|套|段)?\s*)?(增加到|增加至|减少到|减少至|减至|扩容至|设为|改为|调整为|改成|设置为|变为|增至|缩减至|增加|减少|新增|删除|为|共|[:：=])?\s*([0-9零一二两三四五六七八九十百]+)\s*(?:台|个|组|路|面|套|段)?(?!号)/)
    const group = result.filter(d => d.type === type)
    if ((lead && lead.index && /[-−.]/.test(before[lead.index - 1])) || (trail && /^\.\d/.test(after.slice(trail[0].length)))) {
      throw Error(type + '数量必须是非负整数')
    }
    mode = action(before, mode)
    if (trail) {
      mode = ['增加', '新增'].includes(trail[1]) ? 'add' : ['减少', '删除'].includes(trail[1]) ? 'remove' : 'set'
      cursor += trail[0].length
    }
    const amount = trail?.[2] || lead?.[1]
    const clear = mode === 'remove' && /全部|所有/.test(before)
    if (!amount && !clear && (!['add', 'remove'].includes(mode) || !/^\s*(?:[，,。;；、\n]|和|及|并|$)/.test(after))) continue
    const delta = amount ? countOf(amount) : 1
    const size = clear ? 0 : mode === 'add' ? group.length + delta : mode === 'remove' ? group.length - delta : delta
    if (size < 0 || size > 48 || !Number.isInteger(size)) throw Error(type + '数量应在 0 到 48 台之间')
    if (size > group.length) {
      const taken = new Set(result.map(d => d.id))
      const extra = []
      for (let i = 1; extra.length < size - group.length; i++) {
        if (!taken.has(code(prefix, i))) extra.push(device(type, prefix, i))
      }
      const insertion = group.length ? result.lastIndexOf(group.at(-1)) + 1 : result.length
      result.splice(insertion, 0, ...extra)
    } else if (size < group.length) {
      const dropped = new Set(group.slice(size))
      result = result.filter(d => !dropped.has(d))
    }
  }
  return result
}

const pair = edge => JSON.stringify([edge.from, edge.to])
function sync(config, devices) {
  const { scene } = config
  const oldIds = new Set(config.devices.map(d => d.id))
  const ids = new Set(devices.map(d => d.id))
  const removed = id => oldIds.has(id) && !ids.has(id)
  const oldEdges = new Set(wire(scene, config.devices).map(pair))
  const next = wire(scene, devices)
  const needed = new Set(next.map(pair))
  // 只维护增删设备涉及的标准连线，保留导入的自定义分支与未处理的工程问题。
  const links = config.links.filter(e => !removed(e.from) && !removed(e.to) && (!oldEdges.has(pair(e)) || needed.has(pair(e))))
  const current = new Set(links.map(pair))
  for (const e of next) {
    if (!current.has(pair(e)) && (!config.links.length || !oldEdges.has(pair(e)))) links.push(e)
  }
  const previous = new Map(measurements(scene, config.devices).map(p => [p.id, p]))
  const computed = new Map(measurements(scene, devices).map(p => [p.id, p]))
  const points = config.points.filter(p => !removed(p.deviceId)).map(p => {
    const old = previous.get(p.id)
    return old && computed.has(p.id) && Object.keys(old).every(k => p[k] === old[k]) ? computed.get(p.id) : p
  })
  for (const p of computed.values()) {
    if (!config.points.length || !oldIds.has(p.deviceId)) points.push(p)
  }
  return { ...config, devices, links, points }
}

// 先提取显式连线和绑定指令，再调整设备数量。允许在同一条指令中引用刚创建的设备。
function extractEdits(text) {
  const edits = []
  const rest = text.split(/[，,。；;\n]/).filter(part => {
    const clause = part.trim().replace(/^(?:请|然后|再|并且|并|先)\s*/, '')
    const edge = clause.match(/^(连接|建立连接|新增连接|断开|删除连接|移除连接)\s*(\S{1,96}?)\s*(?:→|->|到|至|与|和)\s*(\S{1,96}?)(?:的连接)?$/)
    const bind = clause.match(/^(绑定|解绑|解除绑定)\s*(\S{1,96}?)(?:\s*(?:→|->|到|至)\s*(\S{1,96}))?$/)
    if (edge) edits.push({ op: /断开|删除|移除/.test(edge[1]) ? 'disconnect' : 'connect', a: edge[2], b: edge[3] })
    else if (bind) edits.push({ op: bind[1] === '绑定' ? 'bind' : 'unbind', a: bind[2], b: bind[3] })
    else return true
    return false
  })
  return { edits, text: rest.join('，') }
}

function applyEdits(config, edits) {
  function lookup(list, input, label) {
    const byId = list.filter(row => row.id === input)
    const matches = byId.length ? byId : list.filter(row => row.name === input || row.id.toLowerCase() === input.toLowerCase())
    if (!input || matches.length !== 1) throw Error('请指定唯一的' + label + '编号，当前输入为“' + (input || '空') + '”')
    return matches[0]
  }
  for (const { op, a, b } of edits) {
    if (op === 'connect' || op === 'disconnect') {
      const node = (key, ref) => op === 'disconnect' && config.links.some(e => e[key] === ref) ? ref : lookup(config.devices, ref, '设备').id
      const from = node('from', a), to = node('to', b)
      const same = e => e.from === from && e.to === to
      if (op === 'disconnect') config.links = config.links.filter(e => !same(e))
      else if (!config.links.some(same)) config.links.push({ from, to })
    } else {
      const all = /^(?:所有|全部)(?:测点|数据点|点位)$/.test(a)
      const points = all ? config.points : [lookup(config.points, a, '测点')]
      if (all && b) throw Error('修改所属设备时，请明确指定单个测点编号')
      for (const p of points) {
        if (op === 'unbind') p.bound = false
        else if (all) p.bound = config.devices.filter(d => d.id === p.deviceId).length === 1
        else {
          p.deviceId = lookup(config.devices, b || p.deviceId, '设备').id
          p.bound = true
        }
      }
    }
  }
  return config
}

export function generate(prompt, base = sample()) {
  if (typeof prompt !== 'string' || prompt.length > 4000) throw Error('请输入 4000 字以内的组态需求')
  const parsed = extractEdits(prompt.normalize('NFKC').trim())
  let text = parsed.text
  const scene = /配电房|配电室|配电间|配电站|配电系统/.test(text) ? 'room' : /光伏|太阳能电站/.test(text) ? 'pv' : base.scene
  const config = scene === base.scene ? normalize(base) : sample(scene)
  let devices = config.devices.map(d => ({ ...d }))
  // 命名和删除也接受具体设备编号，如“将 INV02 重命名为东侧逆变器”。
  const find = id => devices.find(d => d.id.toLowerCase() === id.toLowerCase() || d.name === id)
  text = text.replace(/(?:把|将)?\s*([A-Za-z][\w.-]*|\d+号[\u4e00-\u9fa5]+?)\s*(?:重命名|改名|命名)为\s*[「“"]?([^」”"，,。；;、\n]+)/g, (all, id, name) => {
    const d = find(id)
    if (!d) return all
    d.name = name.trim()
    return ''
  })
  text = text.replace(/(?:删除|移除|删去|去掉|删掉)\s*([A-Za-z][\w.-]*|\d+号[\u4e00-\u9fa5]+)/g, (all, id) => {
    const d = find(id)
    if (!d) return all
    devices = devices.filter(item => item !== d)
    return ''
  })
  const name = projectName(text)
  if (name) config.name = name
  config.widgets = editWidgets(text, config.widgets)
  devices = resize(scene, devices, text)
  return normalize(applyEdits(sync(config, devices), parsed.edits))
}

// 数值换算只允许在同一物理量下进行。不能将电压等跨量纲标签直接改成千瓦。
const SCALE = {
  power: { W: 0.001, MW: 1000, KW: 1, kw: 1, 千瓦: 1, 瓦: 0.001 },
  voltage: { kV: 1000, KV: 1000, mV: 0.001, v: 1, 伏: 1, 千伏: 1000 },
  current: { kA: 1000, mA: 0.001, a: 1, 安: 1, 安培: 1 },
  temperature: { '°C': 1, 摄氏度: 1 },
  energy: { Wh: 0.001, MWh: 1000, 'kW·h': 1, 度: 1, 千瓦时: 1 },
  frequency: { kHz: 1000, hz: 1, 赫兹: 1 },
  irradiance: { 'W/m2': 1, 'kW/m2': 1000 },
  efficiency: { '1': 100 }, load: { '1': 100 }, factor: { '%': 0.01 },
}

function findCycle(adj) {
  const path = [], done = new Set()
  function visit(id) {
    if (done.has(id)) return
    const index = path.indexOf(id)
    if (index >= 0) return [...path.slice(index), id]
    path.push(id)
    for (const target of adj.get(id)) {
      const cycle = visit(target)
      if (cycle) return cycle
    }
    path.pop()
    done.add(id)
  }
  for (const id of adj.keys()) {
    const cycle = visit(id)
    if (cycle) return cycle
  }
}

function inspect(config) {
  const { devices, links, points } = config
  const issues = [], fixes = new Map(), drop = new Set()
  function flag(id, level, title, detail, target = '', fix) {
    issues.push({ id, level, title, detail, target, fixable: Boolean(fix) })
    if (fix) fixes.set(id, fix)
  }
  const ids = new Map(), duplicate = new Set(), pointIds = new Set()
  const adj = new Map(), wired = new Set(), seen = new Set(), measured = new Set()
  if (!devices.length) flag('empty', 'error', '设备清单为空', '请导入设备清单或通过指令添加设备。')
  devices.forEach((d, i) => {
    if (ids.has(d.id)) {
      duplicate.add(d.id)
      flag('device-id-' + i, 'error', '设备编号重复', d.name + ' 与 ' + ids.get(d.id).name + ' 使用了相同编号 ' + d.id + '，请人工分配唯一编号。', d.id)
    }
    ids.set(d.id, d)
    adj.set(d.id, [])
  })
  // 唯一匹配的设备名称可以安全地替换成编号。同名、编号冲突及未知引用不能猜测。
  function resolve(id) {
    if (ids.has(id)) return id
    const matches = devices.filter(d => d.name === id)
    return matches.length === 1 && !duplicate.has(matches[0].id) ? matches[0].id : ''
  }
  links.forEach((edge, i) => {
    const start = resolve(edge.from), end = resolve(edge.to)
    for (const [key, actual, caption] of [['from', start, '起点'], ['to', end, '终点']]) {
      if (actual && actual === edge[key]) continue
      const ref = edge[key] || '空'
      const suggestion = actual ? '可按唯一设备名替换为 ' + actual + '。' : '请核对该设备的编号或补充设备。'
      flag('link-' + key + '-' + i, 'error', '连接引用了缺失的设备编号', '连线 ' + (i + 1) + ' 的' + caption + '“' + ref + '”不在设备编号中。' + suggestion,
        actual || ref, actual ? () => { edge[key] = actual } : undefined)
    }
    if (!start || !end) return
    const key = pair({ from: start, to: end })
    if (start === end) {
      flag('loop-' + i, 'error', '设备连接自身', start + ' 的起点和终点相同，可删除这条自连接。', start, () => drop.add(i))
    } else if (seen.has(key)) {
      flag('duplicate-link-' + i, 'warning', '连接重复', start + ' → ' + end + ' 已存在，可合并重复记录。', start, () => drop.add(i))
    } else {
      adj.get(start).push(end)
      seen.add(key)
      wired.add(start)
      wired.add(end)
    }
  })
  const cycle = findCycle(adj)
  if (cycle) flag('cycle', 'warning', '检测到有向环路', cycle.join(' → ') + '。请确认供电方向及环网设计。', cycle[0])

  points.forEach((p, i) => {
    const ref = resolve(p.deviceId)
    const target = ref || p.deviceId
    const label = p.name + '（' + p.id + '）'
    if (pointIds.has(p.id)) flag('point-id-' + i, 'error', '测点编号重复', label + ' 使用了重复编号，请人工修改。', target)
    pointIds.add(p.id)
    if (ref) measured.add(ref)
    if (!ref && p.deviceId) {
      flag('reference-' + i, 'error', '测点关联设备不存在', label + ' 指向了缺失的设备 ' + p.deviceId + '。请核实清单或点表。', target)
    } else if (!p.bound || !ref || ref !== p.deviceId || duplicate.has(ref)) {
      const canBind = ref && !duplicate.has(ref)
      flag('binding-' + i, 'error', '测点未正确绑定', label + (canBind ? ' 可按设备清单绑定至 ' + ref + '。' : ' 缺少唯一的设备编号，请核对所属设备。'),
        target, canBind ? () => { p.deviceId = ref; p.bound = true } : undefined)
    }
    const expected = own(METRICS, p.kind) ? METRICS[p.kind][0] : null
    if (!expected || p.unit === expected) return
    const key = p.unit.normalize('NFKC').replace(/\s/g, '')
    const factor = key === expected ? 1 : own(SCALE[p.kind], key) ? SCALE[p.kind][key] : undefined
    const converted = Number((p.value * factor).toPrecision(15))
    const valid = Number.isFinite(converted) && Math.abs(converted) <= 1e15
    const detail = label + ' 当前单位为 ' + (p.unit || '空') + '，标准单位为 ' + expected + '。'
    flag('unit-' + i, valid ? 'warning' : 'error', '测点单位不匹配', detail + (valid ? '可换算为 ' + converted + ' ' + expected + '。' : '请核对原始数值与量纲。'),
      target, valid ? () => { p.value = converted; p.unit = expected } : undefined)
  })
  for (const d of ids.values()) {
    if (!wired.has(d.id) && ids.size > 1) flag('isolated-' + d.id, 'warning', '发现孤立设备', d.name + '（' + d.id + '）没有有效的输入或输出连接。', d.id)
    if (!measured.has(d.id)) flag('no-points-' + d.id, 'warning', '设备缺少测点', d.name + '（' + d.id + '）未关联任何测点，请补充点表。', d.id)
  }
  return { issues, fixes, drop }
}

export function check(config) {
  return inspect(normalize(config)).issues
}

export function repair(config, issueId) {
  const next = normalize(config)
  const { fixes, drop } = inspect(next)
  for (const [id, fix] of fixes) {
    if (issueId == null || issueId === id) fix()
  }
  next.links = next.links.filter((_, i) => !drop.has(i))
  return next
}

// 演示数据包含三种实际可检出的错误。修复后应与原始示例逐项相同。
export function inject(config) {
  const next = normalize(config)
  const { devices, points, links } = next
  const edge = links.find(e => devices.some(d => d.id === e.from))
  const source = devices.find(d => d.id === edge?.from)
  if (source && devices.filter(d => d.name === source.name).length === 1 && !devices.some(d => d.id === source.name)) {
    edge.from = source.name
  } else if (edge && links.length < LIMIT.links) links.push({ ...edge })
  else if (devices.length && links.length < LIMIT.links) links.push({ from: devices[0].id, to: devices[0].id })
  const scale = { kW: ['W', 1000], V: ['mV', 1000], A: ['mA', 1000], kWh: ['Wh', 1000], '℃': ['°C', 1], Hz: ['hz', 1], 'W/m²': ['W/m2', 1], '%': ['1', 0.01], '1': ['%', 100] }
  const convertible = points.find(p => own(scale, p.unit) && METRICS[p.kind]?.[0] === p.unit && Math.abs(p.value) < 1e12)
  if (convertible) {
    const [unit, factor] = scale[convertible.unit]
    convertible.unit = unit
    convertible.value = Number((convertible.value * factor).toPrecision(15))
  }
  const binding = points.find(p => p.bound && p.deviceId !== source?.id) || points.find(p => p.bound)
  if (binding) binding.bound = false
  return next
}
