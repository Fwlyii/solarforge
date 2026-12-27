<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import {
  ArrowRight, ChevronLeft, ChevronRight, CircleCheck, CircleX, Cpu, Download,
  FileCheck2, FilePenLine, FlaskConical, Link2, LocateFixed, RefreshCw, Ruler,
  ShieldAlert, ShieldCheck, TriangleAlert, Workflow, Wrench,
} from 'lucide-vue-next'
import { check, inject, repair } from './engine'
import { apply, boundCount, config, download, editJSON, issues, locate, navigate, tell } from './runtime'

const report = shallowRef([])
const checkedAt = ref(new Date())
const category = ref('all'), level = ref('all'), page = ref(1)
const size = 8
function refresh(result) {
  report.value = result
  checkedAt.value = new Date()
  page.value = 1
}
function reset() {
  category.value = level.value = 'all'
  page.value = 1
}
function selectCategory(id) {
  category.value = category.value === id ? 'all' : id
  level.value = 'all'
  page.value = 1
}
watch(issues, result => { refresh(result); reset() }, { immediate:true, flush:'sync' })
function rerun() {
  refresh(check(config.value))
  tell(report.value.length ? '校验完成，发现 ' + report.value.length + ' 项问题' : '校验完成，未发现问题')
}

function categoryOf({ id }) {
  if (id.startsWith('unit-')) return 'units'
  if (/^(binding|point-id|reference)-/.test(id)) return 'points'
  if (/^(empty|device-id|no-points)/.test(id)) return 'devices'
  return 'links'
}
const errors = computed(() => report.value.filter(i => i.level === 'error').length)
const fixable = computed(() => report.value.filter(i => i.fixable).length)
const tone = computed(() => errors.value ? 'var(--red)' : report.value.length ? 'var(--orange)' : 'var(--green)')
const categories = computed(() => {
  const { devices, links, points } = config.value
  const units = new Set(points.map(p => p.unit).filter(Boolean))
  return [
    ['devices', Cpu, '设备清单', devices.length + ' 台设备', '编号与测点覆盖'],
    ['links', Workflow, '连接拓扑', links.length + ' 条连线', '端点、孤立与环路'],
    ['points', Link2, '测点绑定', boundCount.value + ' / ' + points.length + ' 已绑定', '归属与重号'],
    ['units', Ruler, '计量单位', units.size + ' 种单位', '量纲与单位换算'],
  ].map(([id, icon, name, count, detail]) => {
    const items = report.value.filter(item => categoryOf(item) === id)
    return { id, icon, name, count, detail, total:items.length, error:items.some(i => i.level === 'error') }
  })
})
const selected = computed(() => categories.value.find(g => g.id === category.value))
const scoped = computed(() => category.value === 'all' ? report.value : report.value.filter(i => categoryOf(i) === category.value))
const levels = computed(() => {
  const n = scoped.value.filter(i => i.level === 'error').length
  return [['all','全部',scoped.value.length],['error','错误',n],['warning','警告',scoped.value.length - n]]
})
const filtered = computed(() => level.value === 'all' ? scoped.value : scoped.value.filter(i => i.level === level.value))
const pages = computed(() => Math.ceil(filtered.value.length / size))
const rows = computed(() => filtered.value.slice((page.value - 1) * size, page.value * size))
const ids = computed(() => new Set(config.value.devices.map(d => d.id)))

function change(issue, demo = false) {
  try {
    const next = demo ? inject(config.value) : repair(config.value, issue?.id)
    const before = report.value.length
    if (JSON.stringify(next) === JSON.stringify(config.value)) return tell('当前配置没有可变更的项目')
    if (!apply(next, demo ? '注入异常' : '修复组态', 'check')) return
    const after = report.value.length
    if (demo) tell('已注入模拟异常，当前共 ' + after + ' 项问题')
    else if (!after) tell('修复完成，组态校验通过')
    else tell('已重新校验' + (before > after ? '，修复 ' + (before - after) + ' 项' : '') + '，剩余 ' + after + ' 项问题')
  } catch (error) { tell(error.message) }
}
function exportReport() {
  const { name, scene, devices, links, points } = config.value
  const payload = {
    project:{ name, scene }, checkedAt:checkedAt.value.toISOString(),
    summary:{
      devices:devices.length, links:links.length, points:points.length, bound:boundCount.value,
      errors:errors.value, warnings:report.value.length - errors.value, fixable:fixable.value,
    },
    categories:categories.value.map(({ id, name, total }) => ({ id, name, issues:total })),
    issues:report.value,
  }
  download(name + '-组态校验报告.json', JSON.stringify(payload, null, 2))
}
</script>

<template>
<div class="validation stack" :style="{'--tone':tone}">
  <section class="summary panel pad">
    <div class="shield" :key="checkedAt.getTime()" aria-hidden="true">
      <svg viewBox="0 0 112 112" fill="none" stroke="currentColor">
        <circle cx="56" cy="56" r="53" stroke-width="3" stroke-dasharray="1 4.94" opacity=".48"/>
        <circle class="orbit" cx="56" cy="56" r="47" stroke-width="2" stroke-dasharray="61 37.44" stroke-linecap="round"/>
        <circle cx="56" cy="56" r="41" stroke-opacity=".3" fill="currentColor" fill-opacity=".06"/>
      </svg>
      <component :is="report.length ? ShieldAlert : ShieldCheck" :size="46" stroke-width="1.65"/>
    </div>
    <div class="result" aria-live="polite">
      <h3>{{report.length ? '发现 ' + report.length + ' 项组态问题' : '组态校验通过'}}</h3>
      <div class="flex muted"><i></i>最近校验 <time>{{checkedAt.toLocaleTimeString('zh-CN',{hour12:false})}}</time></div>
    </div>
    <div class="totals">
      <div><strong :class="{red:errors}">{{errors}}</strong><span>错误</span></div>
      <div><strong :class="{orange:report.length-errors}">{{report.length-errors}}</strong><span>警告</span></div>
      <div><strong :class="{cyan:fixable}">{{fixable}}</strong><span>可自动修复</span></div>
    </div>
    <div class="actions">
      <button class="btn simulate" @click="change(null,true)" :disabled="!config.devices.length" title="在当前项目中加入模拟组态错误"><FlaskConical/>注入异常</button>
      <button class="btn" @click="exportReport" title="下载所有校验结果的 JSON 报告"><Download/>导出报告</button>
      <button class="btn primary" @click="rerun"><RefreshCw/>重新校验</button>
    </div>
  </section>

  <div class="body-grid">
    <section class="panel scope">
      <div class="panel-head">
        <h2>校验范围</h2>
        <button v-if="selected" class="more" @click="reset">查看全部<ChevronRight :size="15"/></button>
        <span v-else class="muted">{{categories.filter(g=>!g.total).length}} / {{categories.length}} 通过</span>
      </div>
      <div class="categories">
        <button v-for="group in categories" :key="group.id" class="category" :aria-pressed="category===group.id"
          @click="selectCategory(group.id)">
          <span class="symbol"><component :is="group.icon" :size="20"/></span>
          <span class="caption">{{group.name}}<small>{{group.count}}<span> · {{group.detail}}</span></small></span>
          <span v-if="group.total" class="count" :class="group.error?'red':'orange'">{{group.total}}</span>
          <CircleCheck v-else class="green" :size="17" aria-label="通过"/>
        </button>
      </div>
    </section>
    <section class="panel details">
      <div class="panel-head">
        <h2>{{selected?.name || '问题清单'}}</h2>
        <div class="seg" aria-label="按严重程度筛选">
          <button v-for="[id,name,n] in levels" :key="id" :class="{on:level===id}" :aria-pressed="level===id"
            @click="level=id;page=1">{{name}} <b>{{n}}</b></button>
        </div>
        <button class="btn slim push" :disabled="!fixable" title="修复整个工程中可自动处理的问题" @click="change()">
          <Wrench/>一键修复<span v-if="fixable">{{fixable}}</span>
        </button>
      </div>
      <div v-if="!rows.length" class="empty">
        <div class="sheet"><FileCheck2 :size="43" stroke-width="1.5"/></div>
        <h3>{{report.length ? '当前筛选条件下没有问题' : '未发现组态问题'}}</h3>
        <button v-if="report.length" class="more" @click="reset">查看全部 {{report.length}} 项问题<ArrowRight :size="15"/></button>
        <template v-else>
          <p>可注入模拟异常，验证设备引用、测点绑定和单位换算。</p>
          <button class="more cyan" @click="navigate('overview')">查看运行总览<ArrowRight :size="15"/></button>
        </template>
      </div>
      <div v-else class="issue-list">
        <article v-for="item in rows" :key="item.id">
          <span class="severity" :class="item.level==='error'?'red':'orange'">
            <CircleX v-if="item.level==='error'" :size="15"/><TriangleAlert v-else :size="15"/>
            {{item.level==='error'?'错误':'警告'}}
          </span>
          <div class="copy">
            <div class="flex wrap"><h3>{{item.title}}</h3><code v-if="item.target">{{item.target}}</code></div>
            <p>{{item.detail}}</p>
          </div>
          <div class="actions">
            <button v-if="ids.has(item.target)" class="more" @click="locate(item.target)"><LocateFixed :size="15"/>定位</button>
            <button v-if="item.fixable" class="btn slim cyan" @click="change(item)"><Wrench/>修复</button>
            <button v-else class="btn slim" @click="editJSON"><FilePenLine/>手动编辑</button>
          </div>
        </article>
        <div class="pager flex" v-if="pages>1">
          <button class="icon" :disabled="page===1" @click="page--" aria-label="上一页"><ChevronLeft/></button>
          {{page}} / {{pages}}
          <button class="icon" :disabled="page===pages" @click="page++" aria-label="下一页"><ChevronRight/></button>
        </div>
      </div>
    </section>
  </div>
</div>
</template>

<style scoped>
.summary{display:flex;align-items:center;gap:clamp(15px,1.6vw,32px);position:relative;isolation:isolate;overflow:hidden;background:radial-gradient(ellipse 40% 180% at 0 50%,color-mix(in srgb,var(--tone) 10%,transparent),transparent),linear-gradient(115deg,#0d2035,#0b172a 83%)}
.summary:before{content:'';position:absolute;inset:0;z-index:-1;background-image:linear-gradient(#85d9ff12 1px,transparent 1px),linear-gradient(90deg,#85d9ff12 1px,transparent 1px);background-size:24px 24px;mask-image:linear-gradient(90deg,black,transparent 40%)}
.shield{width:clamp(90px,7.8vw,130px);aspect-ratio:1;display:grid;place-items:center;flex:none;color:var(--tone);position:relative;animation:appear .64s ease-out}
.shield>svg:first-child{position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(0 0 5px currentColor)}
.shield>svg:last-child{width:44%;height:44%;filter:drop-shadow(0 0 9px color-mix(in srgb,var(--tone) 50%,transparent))}
.orbit{transform-origin:center;animation:rotate 18s linear infinite}
@keyframes rotate{to{transform:rotate(360deg)}}
@keyframes appear{from{opacity:.4;transform:scale(.86)}}
.result h3{font-size:clamp(21px,1.7vw,28px);margin-bottom:12px;white-space:nowrap}
.result .muted{gap:7px}
.result i{height:6px;width:6px;background:var(--tone);border-radius:50%;box-shadow:0 0 8px var(--tone)}
time,.count,.pager,.seg b{font-family:var(--digits);font-variant-numeric:tabular-nums}
.totals{display:flex;align-items:center;margin:auto}
.totals div{text-align:center;padding:0 clamp(22px,2.65vw,58px);border-left:1px solid #253a51}
.totals div:last-child{border-right:1px solid #253a51}
.totals strong{display:block;font:600 clamp(25px,2.1vw,35px)/1.1 var(--digits)}
.totals span{display:block;margin-top:6px;white-space:nowrap;color:#9eb1ca;font-size:13px}
.simulate{color:#ffc380;background:#ffa64d0b;border-color:#faab4d40}
.body-grid{display:grid;gap:var(--gap);grid-template-columns:clamp(320px,26%,420px) minmax(0,1fr)}
.scope{align-self:start}
.categories{padding:0 calc(var(--pad) - 9px) 12px}
.category{width:100%;padding:19px 10px;display:flex;align-items:center;gap:13px;text-align:left;border:1px solid transparent;border-radius:9px;position:relative}
.category+.category:before{content:'';height:1px;position:absolute;left:10px;right:10px;top:-1px;background:#1c2d44}
.category:hover{background:#16304a75}
.category[aria-pressed=true]{color:var(--cyan);background:#23d5fa0c;border-color:#23d5fa40}
.category[aria-pressed=true]:before,.category[aria-pressed=true]+.category:before{opacity:0}
.category .symbol{width:40px;height:40px;border-radius:10px;display:grid;place-items:center;color:#53def9;background:#1bdfff10;border:1px solid #2edff61a;flex:none}
.caption{margin-right:auto;font-weight:550}
.caption small{display:block;color:var(--dim);font-size:12px;margin-top:6px;font-weight:400;line-height:1.5}
.count{padding:2px 8px;font-weight:600;background:color-mix(in srgb,currentColor 10%,transparent);border-radius:5px}
.details{display:flex;flex-direction:column;overflow:hidden}
.details .panel-head{height:66px;justify-content:flex-start;gap:18px;border-bottom:1px solid var(--edge)}
.seg b{font-size:13px;font-weight:600}
.empty{flex:1;min-height:280px;gap:5px}
.empty h3{color:#dbeafa;font-size:17px}
.empty p{font-size:13px;max-width:95%}
.empty button{margin-top:12px}
.sheet{display:grid;place-items:center;position:relative;width:76px;height:76px;margin-bottom:10px;color:#70d9ff;border-radius:50%;background:radial-gradient(#1d759c47,#1f699521);border:1px solid #2881a645}
.sheet:before,.sheet:after{content:'';position:absolute;width:66px;height:1px;background:linear-gradient(90deg,transparent,#2786a6);right:112%}
.sheet:after{left:112%;transform:scaleX(-1)}
.issue-list{padding:0 var(--pad)}
article{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:start;gap:14px;padding:22px 0;border-bottom:1px solid var(--edge)}
article:last-child{border:0}
.severity{display:inline-flex;align-items:center;gap:5px;font-size:12px;background:color-mix(in srgb,currentColor 10%,transparent);border-radius:5px;padding:4px 8px}
.copy{overflow-wrap:anywhere}
.copy code{color:#acc8e1;font-size:12px;background:#152942;line-height:1.7;padding:0 7px;border-radius:4px}
.copy p{font-size:13px;line-height:1.75;margin-top:7px}
article .actions{align-self:center;gap:16px}
.pager{justify-content:center;padding:10px;color:#90adc9}
@media(max-width:1180px){
.summary{display:grid;grid-template-columns:auto 1fr auto;gap:16px 22px}
.totals{grid-column:1/-1;grid-row:2;width:100%;border-top:1px solid var(--edge);padding-top:16px}
.totals div{width:33.33%;display:flex;align-items:center;justify-content:center;gap:10px}
.totals div:first-child{border:0}.totals div:last-child{border-right:0}.totals span{margin:0}
}
@media(max-width:970px){
.body-grid{grid-template-columns:100%}
.categories{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:0 10px 10px}
.category{gap:8px;padding:12px 8px}
.category+.category:before,.caption small span{display:none}
.category .symbol{width:32px;height:32px;border-radius:7px}
.category .symbol svg{width:17px}.caption{font-size:13px}.caption small{font-size:11px}
}
@media(max-width:760px){
.summary{grid-template-columns:auto 1fr;gap:14px}
.shield{width:68px}.result h3{margin-bottom:6px;font-size:19px}
.summary .actions{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,1fr);gap:7px}
.summary .btn{padding:0 6px;font-size:12px;gap:5px}
.totals{padding-top:12px}.totals div{padding:0 3px;gap:6px}.totals strong{font-size:21px}.totals span{font-size:12px}
.categories{grid-template-columns:repeat(2,minmax(0,1fr));gap:3px;padding:0 6px 8px}
.category{padding:9px 6px}
.details .panel-head{height:auto;flex-wrap:wrap;gap:12px;padding:12px var(--pad)}
.seg{order:3;width:100%}.seg button{flex:1}
article{grid-template-columns:auto minmax(0,1fr);gap:10px;padding:16px 0}
.copy h3{font-size:14px}.copy .flex{gap:5px}.copy p{font-size:12px}.severity{padding:4px 6px}
article .actions{grid-column:1/-1;justify-content:flex-end}
.empty{min-height:226px}.empty h3{font-size:15px}.empty p{font-size:12px}
.sheet{width:58px;height:58px}.sheet svg{width:32px}
}
@media(max-width:410px){
.summary .btn svg{width:13px}.totals span{font-size:11px}.totals strong{font-size:18px}
.category .symbol{width:25px;height:28px}.category{gap:6px}
.count{font-size:12px;padding:2px 4px}
}
</style>
