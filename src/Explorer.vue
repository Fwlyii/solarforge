<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import {
  Search, ChevronDown, ChevronRight, ChevronLeft, ChevronsDownUp, ChevronsUpDown,
  Workflow, Table2, ArrowRight, ArrowLeft, Link2, Link2Off, ShieldCheck, CircleAlert,
  SolarPanel, Cable, Cpu, Zap, UtilityPole, CircuitBoard, Box, Braces, Expand, Shrink,
} from 'lucide-vue-next'
import {
  config, run, groups, selected, currentDevice, boundCount, issues, reading, fmt,
  navigate, apply, tell, editJSON,
} from './runtime'
import TopologyGraph from './TopologyGraph.vue'

const search = ref(''), query = ref(''), unbound = ref(false)
const table = ref(false), expanded = ref(false), showTree = ref(false)
const tree = ref(), inspector = ref(), collapsed = ref(new Set())
const page = ref(1), pageSize = 25
const icons = {
  '光伏阵列': SolarPanel, '汇流箱': Cable, '逆变器': Cpu, '升压变压器': Zap,
  '并网柜': UtilityPole, '变压器': Zap, '进线柜': UtilityPole, '母线': Cable, '出线柜': CircuitBoard,
}
const icon = type => Object.hasOwn(icons, type) ? icons[type] : Box
const registry = computed(() => {
  const byId = new Map(), duplicates = new Set()
  for (const d of config.value.devices) {
    if (byId.has(d.id)) duplicates.add(d.id)
    else byId.set(d.id, d)
  }
  return { byId, duplicates }
})
const devices = computed(() => registry.value.byId)
const bindable = computed(() => config.value.devices.filter(d => !registry.value.duplicates.has(d.id)))
const targets = computed(() => new Set(issues.value.map(issue => issue.target)))
const broken = computed(() => {
  const missing = new Set()
  for (const { from, to } of config.value.links) {
    for (const id of [from, to]) if (!devices.value.has(id)) missing.add(id || '空')
  }
  for (const p of config.value.points) if (p.deviceId && !devices.value.has(p.deviceId)) missing.add(p.deviceId)
  return Array.from(missing, id => ({ id, name: id }))
})
const branches = computed(() => [
  ...groups.value,
  ...(broken.value.length ? [{ type: '缺失引用', items: broken.value, missing: true }] : []),
])
const matches = (text, ...values) => values.join(' ').toLowerCase().includes(text.trim().toLowerCase())
const filtered = computed(() => branches.value.map(g => ({
  ...g, items: g.items.filter(d => matches(search.value, d.name, d.id, g.type)),
})).filter(g => g.items.length))
const allOpen = computed(() => filtered.value.every(g => !collapsed.value.has(g.type)))
function toggle(type) {
  if (collapsed.value.has(type)) collapsed.value.delete(type)
  else collapsed.value.add(type)
}
function toggleAll() {
  if (allOpen.value) collapsed.value = new Set(filtered.value.map(g => g.type))
  else collapsed.value.clear()
}
watch(search, () => collapsed.value.clear())

const relations = computed(() => {
  const input = new Set(), output = new Set()
  config.value.links.forEach(({ from, to }) => {
    if ((to || '空') === selected.value) input.add(from || '空')
    if ((from || '空') === selected.value) output.add(to || '空')
  })
  return [{ label: '上游', icon: ArrowLeft, ids: [...input] }, { label: '下游', icon: ArrowRight, ids: [...output] }]
})
const localIssues = computed(() => issues.value.filter(issue => issue.target === selected.value))
const points = computed(() => config.value.points.map((point, index) => ({
  point, index, device: devices.value.get(point.deviceId),
  valid: devices.value.has(point.deviceId) && !registry.value.duplicates.has(point.deviceId),
})))
const devicePoints = computed(() => points.value.filter(row => row.point.deviceId === selected.value))
const rows = computed(() => points.value.filter(({ point: p, device, valid }) =>
  (!unbound.value || !p.bound || !valid) && matches(query.value, p.id, p.name, p.unit, p.deviceId, device?.name)))
const pageCount = computed(() => Math.max(1, Math.ceil(rows.value.length / pageSize)))
const visible = computed(() => rows.value.slice((page.value - 1) * pageSize, page.value * pageSize))
watch([query, unbound], () => { page.value = 1 })
watch(pageCount, count => { page.value = Math.min(page.value, count) })
const valueOf = row => row.valid && row.point.bound ? fmt(reading(row.point), 2) : '—'

function showSelection(id) {
  if (!id) return
  selected.value = id
  collapsed.value.delete(devices.value.get(id)?.type ?? '缺失引用')
  if (!filtered.value.some(g => g.items.some(d => d.id === id))) search.value = ''
  showTree.value = false
  nextTick(() => {
    const list = tree.value, target = list?.querySelector('[aria-current="true"]')
    if (target && list.clientHeight) {
      const top = target.getBoundingClientRect().top - list.getBoundingClientRect().top
      if (top < 0 || top + target.offsetHeight > list.clientHeight) list.scrollTop += top - list.clientHeight / 2
    }
    if (inspector.value) inspector.value.scrollTop = 0
  })
}
function toggleBinding({ point, index, valid }, newId = '') {
  const selectedId = selected.value
  const scroll = window.scrollY
  if (!valid && !newId) {
    table.value = true
    query.value = point.id
    return
  }
  const updated = { ...point, deviceId: newId || point.deviceId, bound: newId ? true : !point.bound }
  const next = { ...config.value, points: config.value.points.map((p, i) => i === index ? updated : p) }
  if (apply(next, '修改测点', 'topology')) {
    selected.value = selectedId
    tell(updated.name + (updated.bound ? ' 已绑定至 ' + updated.deviceId : ' 已解绑'))
    nextTick(() => window.scrollTo({ top: scroll }))
  }
}
function jumpToDetails() {
  expanded.value = false
  nextTick(() => inspector.value?.parentElement.scrollIntoView({ block: 'start' }))
}
function esc(e) { if (e.key === 'Escape') expanded.value = false }
onMounted(() => {
  const preferred = config.value.devices.find(d => d.id === (config.value.scene === 'pv' ? 'INV02' : 'BUS01'))
  showSelection(selected.value || preferred?.id || config.value.devices[0]?.id || broken.value[0]?.id)
  document.addEventListener('keydown', esc)
})
onBeforeUnmount(() => document.removeEventListener('keydown', esc))
</script>

<template>
  <div class="explorer">
    <aside class="panel tree" :class="{ open: showTree }">
      <div class="panel-head">
        <h2>设备树 <small>{{ config.devices.length }}</small></h2>
        <button class="icon fold" :title="allOpen ? '全部折叠' : '全部展开'" @click="toggleAll">
          <ChevronsDownUp v-if="allOpen"/><ChevronsUpDown v-else/>
        </button>
        <button class="more mobile" :aria-expanded="showTree" @click="showTree = !showTree">
          {{ showTree ? '收起' : '选择设备' }}<ChevronDown :size="16" :class="{ rotate: showTree }"/>
        </button>
      </div>
      <label class="search tree-search">
        <Search :size="15"/><input type="search" v-model="search" placeholder="搜索设备名称或 ID" aria-label="搜索设备"/>
      </label>
      <div class="branches" ref="tree">
        <div v-for="(group, i) in filtered" :key="i" class="branch">
          <button class="flex branch-title" @click="toggle(group.type)" :aria-expanded="!collapsed.has(group.type)">
            <ChevronRight :size="14" :class="{ down: !collapsed.has(group.type) }"/>
            <component :is="group.missing ? CircleAlert : icon(group.type)" :size="16" :class="group.missing ? 'orange' : 'cyan'"/>
            <span class="clip">{{ group.type }}</span><small class="push">{{ group.items.length }}</small>
          </button>
          <div v-if="!collapsed.has(group.type)" class="children">
            <button v-for="(device, n) in group.items" :key="n" class="flex leaf" @click="showSelection(device.id)"
                    :aria-current="device.id === selected" :title="device.name + ' · ' + device.id">
              <i :class="{ warning: group.missing || targets.has(device.id) }"></i>
              <span class="clip">{{ device.name }}</span>
              <small v-if="!group.missing" class="clip push">{{ device.id }}</small>
            </button>
          </div>
        </div>
        <div class="empty" v-if="!filtered.length">{{ search ? '未找到匹配的设备' : '暂无设备' }}</div>
      </div>
    </aside>

    <section class="panel view" :class="{ expanded }">
      <div class="panel-head">
        <h2>{{ table ? '测点绑定' : '连接拓扑' }}</h2>
        <div class="flex view-tools">
          <div class="seg">
            <button :class="{ on: !table }" @click="table = false"><Workflow :size="14"/>拓扑图</button>
            <button :class="{ on: table }" @click="table = true"><Table2 :size="14"/>全量点表</button>
          </div>
          <button class="icon" :title="expanded ? '退出放大' : '放大视图'" @click="expanded = !expanded">
            <Shrink v-if="expanded"/><Expand v-else/>
          </button>
        </div>
      </div>
      <div v-if="!table" class="graph">
        <TopologyGraph :config="config" :running="run" :selected-id="selected" @select="showSelection"/>
      </div>
      <template v-else>
        <div class="filters flex">
          <label class="search">
            <Search :size="16"/><input v-model="query" type="search" placeholder="搜索测点、设备或单位" aria-label="搜索测点"/>
          </label>
          <button class="btn slim" :class="{ orange: unbound }" :aria-pressed="unbound" @click="unbound = !unbound">
            <Link2Off/>{{ unbound ? '显示全部' : '仅未绑定' }}
          </button>
        </div>
        <div class="table-box" :key="page">
          <table>
            <thead><tr><th>测点名称 / ID</th><th>设备</th><th>模拟值</th><th>单位</th><th>绑定状态</th></tr></thead>
            <tbody>
              <tr v-for="row of visible" :key="row.index" :class="{ active: row.point.deviceId === selected }"
                  @click="showSelection(row.point.deviceId)">
                <td :title="row.point.name + ' · ' + row.point.id">
                  <button @click.stop="showSelection(row.point.deviceId)" class="point-link" :disabled="!row.point.deviceId">
                    {{ row.point.name }}<small>{{ row.point.id }}</small>
                  </button>
                </td>
                <td :title="row.device?.name">{{ row.point.deviceId || '待分配' }}</td>
                <td class="digits">{{ valueOf(row) }} <span class="inline-unit">{{ row.point.unit }}</span></td>
                <td>{{ row.point.unit || '—' }}</td>
                <td>
                  <button v-if="row.valid" class="more" :class="row.point.bound ? 'green' : 'orange'" @click.stop="toggleBinding(row)"
                          :title="row.point.bound ? '点击解绑' : '点击绑定'">
                    <Link2 v-if="row.point.bound" :size="14"/><Link2Off v-else :size="14"/>
                    {{ row.point.bound ? '已绑定' : '重新绑定' }}
                  </button>
                  <select v-else class="assign" aria-label="指定绑定设备" :disabled="!bindable.length" @click.stop
                          @change="toggleBinding(row, $event.target.value)">
                    <option disabled selected value="">选择设备</option>
                    <option v-for="d of bindable" :key="d.id" :value="d.id">{{ d.name }} · {{ d.id }}</option>
                  </select>
                </td>
              </tr>
            </tbody>
          </table>
          <div class="empty" v-if="!rows.length">暂无匹配的测点</div>
        </div>
        <div class="flex pages muted">
          共 {{ rows.length }} 个测点
          <button class="icon push" title="上一页" :disabled="page <= 1" @click="page--"><ChevronLeft/></button>
          {{ page }} / {{ pageCount }}
          <button class="icon" title="下一页" :disabled="page >= pageCount" @click="page++"><ChevronRight/></button>
        </div>
      </template>
      <div class="summary flex muted">
        <span><b>{{ config.devices.length }}</b> 台设备</span>
        <span><b>{{ config.links.length }}</b> 条连接</span>
        <span>测点绑定 <b :class="boundCount === config.points.length ? 'green' : 'orange'">{{ boundCount }}/{{ config.points.length }}</b></span>
        <button v-if="broken.length" class="more orange push" title="定位缺失引用" @click="table = false; showSelection(broken[0].id)">
          <CircleAlert :size="14"/>缺失引用 {{ broken.length }}
        </button>
        <button v-else-if="selected" class="more jump push" @click="jumpToDetails">
          查看属性<ChevronDown :size="14"/>
        </button>
      </div>
    </section>

    <aside class="panel details">
      <div class="panel-head">
        <h2>设备属性</h2>
        <button class="more" title="在智能组态中编辑 JSON" @click="editJSON"><Braces :size="15"/>编辑 JSON</button>
      </div>
      <div class="inspector" ref="inspector">
        <div class="identity flex">
          <div class="symbol" :class="{ orange: !currentDevice }">
            <component :is="currentDevice ? icon(currentDevice.type) : CircleAlert" :size="23"/>
          </div>
          <div>
            <h3>{{ currentDevice?.name || (selected ? '设备缺失' : '未选择设备') }}</h3>
            <div class="muted">{{ selected || '—' }}<span v-if="currentDevice"> · {{ currentDevice.type }}</span></div>
          </div>
        </div>
        <button v-if="localIssues.length || !currentDevice && selected" class="notice" @click="navigate('check')">
          <CircleAlert :size="15"/> {{ localIssues[0]?.detail || '设备清单中找不到该编号，请检查连接引用。' }}
        </button>
        <section>
          <div class="flex between">
            <h3>实时测点</h3>
            <span class="muted">{{ devicePoints.filter(r => r.valid && r.point.bound).length }} / {{ devicePoints.length }} 已绑定</span>
          </div>
          <div v-for="row in devicePoints" :key="row.index" class="reading">
            <div :title="row.point.name + ' · ' + row.point.id">
              <div class="clip">{{ row.point.name }}</div><small class="clip">{{ row.point.id }}</small>
            </div>
            <div class="digits" :title="'初始值 ' + row.point.value + ' ' + row.point.unit">
              {{ valueOf(row) }} <span>{{ row.point.unit }}</span>
            </div>
            <button class="icon" :class="row.valid && row.point.bound ? 'green' : 'orange'"
                    :title="!row.valid ? '在全量点表中指定设备' : row.point.bound ? '解绑测点' : '重新绑定测点'"
                    :aria-label="(row.valid && row.point.bound ? '解绑' : '绑定') + row.point.name"
                    @click="toggleBinding(row)">
              <Link2 v-if="row.valid && row.point.bound"/><Link2Off v-else/>
            </button>
          </div>
          <button class="more no-points" v-if="!devicePoints.length" @click="table = true">暂无关联测点，查看全量点表<ChevronRight :size="14"/></button>
        </section>
        <section class="related">
          <h3>关联设备</h3>
          <div class="neighbors" v-for="side in relations" :key="side.label">
            <span class="flex muted"><component :is="side.icon" :size="14"/>{{ side.label }}</span>
            <div class="flex wrap">
              <span class="muted" v-if="!side.ids.length">—</span>
              <button v-for="id in side.ids" :key="id" class="tag" :class="{ orange: !devices.has(id) }"
                      :title="id" @click="showSelection(id)">
                {{ devices.get(id)?.name || id }}
              </button>
            </div>
          </div>
        </section>
      </div>
      <button class="btn check" @click="navigate('check')">
        <ShieldCheck :class="issues.length ? 'orange' : 'green'"/>
        {{ issues.length ? '查看 ' + issues.length + ' 项组态问题' : '组态校验通过' }}
        <ChevronRight :size="14" class="push"/>
      </button>
    </aside>
  </div>
</template>

<style scoped>
.explorer{display:grid;grid-template-columns:clamp(210px,16.7vw,285px) minmax(0,1fr) clamp(276px,22vw,365px);gap:var(--gap);height:clamp(610px,calc(100dvh - 215px),1100px);grid-template-rows:100%}
.explorer>.panel{display:flex;flex-direction:column;overflow:hidden;--pad:clamp(14px,1.25vw,24px)}
.explorer .panel-head{gap:6px}
small{color:var(--dim);font:500 12px var(--digits)}
h2 small{color:#90bacf;background:#18324a;border-radius:5px;padding:2px 6px}
.clip{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mobile,.jump,.inline-unit{display:none}
.search{position:relative;display:block;min-width:0;flex:1}
.search svg{position:absolute;left:11px;top:50%;transform:translateY(-50%);color:#7794b2}
.search input{font-size:13px;padding:7px 8px 7px 34px}
.tree-search{margin:0 var(--pad) 9px;flex:none}
.branches,.inspector{min-height:0;overflow-y:auto;overscroll-behavior:contain}
.branches{padding:0 9px 16px}
.branch-title,.leaf{gap:8px;width:100%;padding:0 8px;border-radius:6px;text-align:left}
.branch-title{height:39px;font-weight:500}
.branch-title svg:first-child{color:#7b95af;transition:transform .18s}
.down{transform:rotate(90deg)}.rotate{transform:rotate(180deg)}
.children{margin-left:15px;border-left:1px solid #25415b;padding-left:7px}
.leaf{position:relative;font-size:13px;height:32px;color:#adc0d6;gap:7px}
.leaf:before{position:absolute;content:'';height:1px;left:-7px;width:7px;background:#25415b}
.leaf small{font-size:11px;max-width:30%;flex:none}
.leaf i{width:5px;height:5px;flex:none;border-radius:50%;background:var(--green)}
.leaf i.warning{background:var(--orange)}
.branch-title:hover,.leaf:hover{background:#172b42}
.leaf[aria-current=true]{background:linear-gradient(90deg,#11405b,#103149);color:var(--cyan);box-shadow:inset 2px 0 var(--cyan)}
.leaf[aria-current=true] small{color:#68bfd4}
.view{background:linear-gradient(#0e1e33,#071324 75%)}
.view.expanded{position:fixed;inset:3vh 3vw;z-index:11;box-shadow:0 0 0 100vmax #020714e0}
.view-tools{gap:7px}
.graph,.table-box{min-height:0;flex:1}
.graph{border-top:1px solid var(--edge)}
.summary{padding:13px var(--pad);gap:17px;border-top:1px solid var(--edge);background:#0c1a2e;flex-wrap:wrap}
.summary b{font:600 14px var(--digits);color:#ddedf8}
.filters{padding:0 var(--pad) 13px}
.filters .btn{height:36px}
.filters .btn.orange{border-color:#a86c35;background:#f6951812}
.table-box{padding:0 var(--pad)}
th{position:sticky;top:0;z-index:1}
td,th{padding:10px;max-width:170px}
.active td{background:#0f3045}
.point-link{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;text-align:left}
.point-link:hover,.active .point-link{color:var(--cyan)}
.digits{font:600 15px var(--digits);font-variant-numeric:tabular-nums;color:#e0f2ff;overflow-wrap:anywhere}
.digits span{color:#91a9c4;font-size:12px;font-weight:400}
.assign{max-width:115px;font-size:12px;padding:5px;color:var(--orange)}
.pages{padding:5px var(--pad)}
.inspector{padding:0 var(--pad);flex:1;overflow-wrap:anywhere}
.identity{background:linear-gradient(112deg,#153954,#112840);border:1px solid #214662;border-radius:10px;padding:14px 12px}
.symbol{display:grid;place-items:center;background:#164967;color:var(--cyan);width:41px;height:41px;border-radius:10px;flex:none}
.identity h3{margin-bottom:5px}
.details .notice{margin-top:12px;padding:10px 12px;line-height:1.65}
.inspector section{margin:21px 0}
.inspector section h3{font-size:14px}
.reading{display:grid;grid-template-columns:minmax(0,1fr) minmax(50px,auto) 24px;gap:7px;align-items:center;border-bottom:1px solid var(--edge);padding:13px 0;font-size:13px}
.reading .digits{max-width:125px;text-align:right}
.reading small,.point-link small{display:block;font-size:11px;margin-top:4px;overflow:hidden;text-overflow:ellipsis}
.reading .icon{width:24px;height:28px}.reading .icon svg{width:16px}
.no-points{margin-top:12px}
.neighbors{display:flex;align-items:baseline;gap:14px;margin-top:12px}
.neighbors>.muted{flex:none;gap:5px}
.neighbors .wrap{gap:6px}
.neighbors .tag{white-space:normal;overflow-wrap:anywhere;min-width:0}
.neighbors .tag:hover{background:#16506b;border-color:#1a91b2}
.check{margin:12px var(--pad) var(--pad);font-size:13px;flex:none}
@media(max-width:1200px){
  .explorer{grid-template-columns:197px minmax(0,1fr) 260px}
  .leaf small{display:none}
  .summary{gap:12px}
}
@media(max-width:1060px){
  .explorer{grid-template-columns:210px minmax(0,1fr);grid-template-rows:clamp(475px,65vh,740px) auto;height:auto}
  .details{grid-column:1/-1}
  .inspector{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.35fr);gap:14px 24px;align-items:start}
  .inspector section{margin:0;grid-column:2;grid-row:1/4}
  .inspector .related{grid-column:1;grid-row:auto}
  .details .notice{margin-top:0}
  .jump{display:flex;color:var(--cyan);font-size:12px}
}
@media(max-width:760px){
  .explorer{display:flex;flex-direction:column}
  .tree:not(.open) .branches,.tree:not(.open) .tree-search,.tree .fold{display:none}
  .mobile{display:flex}
  .branches{max-height:300px}
  .leaf small{display:block}
  .view{height:clamp(460px,74dvh,620px)}
  .view.expanded{height:94dvh}
  .view-tools{gap:3px}
  .summary{gap:10px;font-size:11px}
  .summary b{font-size:12px}
  .filters .btn{padding:0 7px;font-size:12px;gap:4px}
  .filters input{font-size:12px}
  .inspector{display:block}
  .inspector section{margin:18px 0}
  .details .notice{margin-top:12px}
}
@media(max-width:540px){
  .table-box table,.table-box tbody{display:block}
  .table-box thead,.table-box td:nth-child(4){display:none}
  .inline-unit{display:inline}
  .table-box tr{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:'name value' 'device binding';padding:8px 0;border-bottom:1px solid var(--edge)}
  .table-box td{display:block;border:none;max-width:100%;padding:4px 9px;align-self:stretch}
  td:first-child{grid-area:name}
  td:nth-child(2){grid-area:device;color:var(--dim);font-size:12px}
  td:nth-child(2):before{content:'设备 · '}
  td:nth-child(3){grid-area:value;text-align:right;max-width:140px}
  td:last-child{grid-area:binding;text-align:right}
  td:last-child .more{margin-left:auto;font-size:12px}
}
@media(max-width:400px){
  .explorer>.panel{--pad:11px}
  .view-tools .icon{width:26px}
  .filters .btn svg{display:none}
}
</style>
