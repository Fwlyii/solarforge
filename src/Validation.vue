<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import {
  ArrowRight, ChevronLeft, ChevronRight, CircleCheck, CircleX, Cpu, Download,
  FileCheck2, FilePenLine, FlaskConical, Link2, LocateFixed, RefreshCw, Ruler,
  CheckCheck, TriangleAlert, Workflow, Wrench,
} from 'lucide-vue-next'
import { check, inject, repair } from './engine'
import { apply, boundCount, config, download, editJSON, focusedIssueId, issues, locate, navigate, run, tell } from './runtime'
import TopologyGraph from './TopologyGraph.vue'

const report = shallowRef([])
const checkedAt = ref(new Date())
const category = ref('all'), level = ref('all'), page = ref(1)
const resolved = ref(0)
const size = 8
function refresh(result) {
  resolved.value = 0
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
function findIssue(item) {
  // 传递具体检查项，同一台设备可能同时存在连线和测点问题。
  focusedIssueId.value = item.id
  locate(item.target)
}

function change(issue, demo = false) {
  try {
    const next = demo ? inject(config.value) : repair(config.value, issue?.id)
    const before = report.value.length
    if (JSON.stringify(next) === JSON.stringify(config.value)) return tell('当前配置没有可变更的项目')
    if (!apply(next, demo ? '注入异常' : '修复组态', 'check')) return
    const after = report.value.length
    if (!demo) resolved.value = Math.max(0, before - after)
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
<div class="validation stack" :style="{'--tone':tone}" :class="{still:!run}">
  <section class="summary panel pad">
    <div class="ambient" aria-hidden="true"></div>
    <svg class="shield" viewBox="0 0 180 150" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="v-rim" x2=".95" y2=".8">
          <stop stop-color="#fff"/><stop offset=".28" stop-color="currentColor"/>
          <stop offset=".5" stop-color="#f4ffff"/><stop offset=".7" stop-color="currentColor"/>
          <stop offset="1" stop-color="currentColor" stop-opacity=".42"/>
        </linearGradient>
        <linearGradient id="v-glass" x2=".45" y2="1">
          <stop stop-color="currentColor" stop-opacity=".88"/><stop offset=".6" stop-color="currentColor" stop-opacity=".22"/>
          <stop offset="1" stop-color="currentColor" stop-opacity=".66"/>
        </linearGradient>
        <linearGradient id="v-cylinder">
          <stop stop-color="currentColor"/><stop offset=".08" stop-color="#123956"/>
          <stop offset=".32" stop-color="currentColor" stop-opacity=".44"/>
          <stop offset=".52" stop-color="#143758"/><stop offset=".93" stop-color="#154568"/>
          <stop offset="1" stop-color="currentColor"/>
        </linearGradient>
        <radialGradient id="v-light">
          <stop stop-color="#fff"/><stop offset=".34" stop-color="currentColor" stop-opacity=".8"/>
          <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
        </radialGradient>
        <path id="v-silhouette" d="M90 9Q111 24 137 29V57Q137 92 90 116Q43 92 43 57V29Q69 24 90 9Z"/>
      </defs>
      <g stroke="currentColor">
        <ellipse cx="90" cy="127" rx="86" ry="21" stroke-dasharray="1.4 4" opacity=".5"/>
        <path d="M17 121v8a73 16 0 0 0 146 0v-8" fill="url(#v-cylinder)" stroke-opacity=".5"/>
        <ellipse cx="90" cy="121" rx="73" ry="16" fill="#0c2c4a" stroke="url(#v-rim)" stroke-width="1.6"/>
        <ellipse cx="90" cy="120" rx="62" ry="12" stroke-dasharray="51 13" stroke-opacity=".8"/>
        <ellipse cx="90" cy="120" rx="53" ry="10" fill="url(#v-light)" stroke-opacity=".4"/>
      </g>
      <g class="float">
        <use href="#v-silhouette" transform="translate(0 4)" fill="#07182d" stroke="currentColor" stroke-width="2"/>
        <use href="#v-silhouette" fill="url(#v-glass)" stroke="url(#v-rim)" stroke-width="3" stroke-linejoin="round"/>
        <path d="M90 17V108Q50 87 50 57V35Q73 29 90 17" fill="#fff" opacity=".1"/>
        <use href="#v-silhouette" transform="translate(12 9) scale(.867)" stroke="currentColor" stroke-width="1.3"/>
        <path d="M49 34Q72 31 90 17Q110 31 131 34L49 61Z" fill="white" opacity=".13"/>
        <path :key="checkedAt.getTime()" class="mark" :d="report.length ? 'M90 42V65 M90 78v.5' : 'M69 59L84 74L112 45'"
          stroke="#f1ffff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </svg>
    <div class="result" aria-live="polite">
      <div class="flex result-state"><i></i>组态诊断</div>
      <h3>{{report.length ? '发现 ' + report.length + ' 项组态问题' : '组态校验通过'}}</h3>
      <div class="flex muted">最近校验 <time>{{checkedAt.toLocaleTimeString('zh-CN',{hour12:false})}}</time></div>
    </div>
    <div class="totals">
      <div><strong :key="errors" :class="{red:errors}">{{errors}}</strong><span><CircleX :size="15" class="red"/>错误</span></div>
      <div><strong :key="report.length-errors" :class="{orange:report.length-errors}">{{report.length-errors}}</strong><span><TriangleAlert :size="15" class="orange"/>警告</span></div>
      <div><strong :key="fixable" :class="{cyan:fixable}">{{fixable}}</strong><span><Wrench :size="15" class="cyan"/>可自动修复</span></div>
    </div>
    <div class="actions">
      <button class="btn simulate" @click="change(null,true)" :disabled="!config.devices.length" title="在当前项目中加入模拟组态错误"><FlaskConical/>注入异常</button>
      <button class="btn" @click="exportReport" title="下载所有校验结果的 JSON 报告"><Download/>导出报告</button>
      <button class="btn primary" @click="rerun"><RefreshCw :key="checkedAt.getTime()"/>重新校验</button>
    </div>
  </section>

  <div class="body-grid">
    <section class="panel scope">
      <div class="panel-head">
        <h2>校验范围</h2>
        <button v-if="selected" class="more" @click="reset">查看全部<ChevronRight :size="15"/></button>
        <span v-else class="scope-count muted"><b>{{categories.filter(g=>!g.total).length}}</b> / {{categories.length}} 通过</span>
      </div>
      <div class="categories">
        <button v-for="group in categories" :key="group.id" :class="['category',group.id,{fault:group.total}]" :aria-pressed="category===group.id"
          @click="selectCategory(group.id)">
          <span class="symbol"><component :is="group.icon" :size="20"/></span>
          <span class="caption">{{group.name}}<small>{{group.count}}<span> · {{group.detail}}</span></small></span>
          <span v-if="group.total" class="count" :class="group.error?'red':'orange'">{{group.total}}</span>
          <CircleCheck v-else class="green" :size="17" aria-label="通过"/>
          <i :key="checkedAt.getTime()" class="sweep" aria-hidden="true"></i>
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
      <div v-if="resolved" class="repair-note flex" role="status" :key="checkedAt.getTime()">
        <CheckCheck :size="17"/>已修复 {{resolved}} 项问题，{{report.length ? '剩余 '+report.length+' 项待处理' : '全部校验通过'}}
      </div>
      <div v-if="!report.length" class="verified">
        <div class="verified-head flex">
          <span v-if="!resolved" class="green flex"><CircleCheck :size="17"/>未发现组态问题</span>
          <span class="muted">选择节点查看设备属性</span>
          <button class="more cyan push" @click="navigate('overview')">查看运行总览<ArrowRight :size="15"/></button>
        </div>
        <div class="net"><TopologyGraph :config="config" compact :running="run" @select="locate"/></div>
      </div>
      <div v-else-if="!rows.length" class="empty">
        <div class="sheet"><FileCheck2 :size="43" stroke-width="1.5"/></div>
        <h3>当前筛选条件下没有问题</h3>
        <button class="more" @click="reset">查看全部 {{report.length}} 项问题<ArrowRight :size="15"/></button>
      </div>
      <div v-else class="issue-list">
        <article v-for="(item,i) in rows" :key="item.id" :class="item.level" :style="{'--i':i}">
          <span class="severity" :class="item.level==='error'?'red':'orange'">
            <CircleX v-if="item.level==='error'" :size="15"/><TriangleAlert v-else :size="15"/>
            {{item.level==='error'?'错误':'警告'}}
          </span>
          <div class="copy">
            <div class="flex wrap"><h3>{{item.title}}</h3><code v-if="item.target">{{item.target}}</code></div>
            <p>{{item.detail}}</p>
          </div>
          <div class="actions">
            <button v-if="item.target" class="more" :title="'定位 '+item.target+' 的'+item.title" @click="findIssue(item)"><LocateFixed :size="15"/>定位</button>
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
.summary{display:flex;align-items:center;gap:clamp(12px,1.4vw,32px);position:relative;isolation:isolate;overflow:hidden;padding-block:clamp(10px,.92vw,20px)}
.ambient{position:absolute;inset:0;z-index:-1;pointer-events:none;color:var(--tone);background:radial-gradient(ellipse 27% 175% at 5% 78%,color-mix(in srgb,currentColor 16%,transparent),transparent),linear-gradient(115deg,transparent 51%,#7ed1ff0a 51%,transparent 70%);transition:color .45s}
.ambient:before{content:'';position:absolute;inset:-16% 58% -20% -15%;background-image:linear-gradient(#85d9ff21 1px,transparent 1px),linear-gradient(90deg,#85d9ff21 1px,transparent 1px);background-size:27px 27px;mask-image:radial-gradient(ellipse at 38% 55%,black,transparent 68%);transform:perspective(220px) rotateX(55deg) translateY(22%)}
.ambient:after{content:'';position:absolute;top:0;bottom:0;left:7%;width:35%;background:linear-gradient(117deg,transparent 1%,color-mix(in srgb,currentColor 6%,transparent) 23%,transparent 23.3%);mask-image:linear-gradient(black,transparent);pointer-events:none}
.shield{width:clamp(126px,10.75vw,198px);flex:none;color:var(--tone);filter:drop-shadow(0 3px 10px color-mix(in srgb,currentColor 32%,transparent));transition:color .58s}
.float{animation:float 5s ease-in-out infinite}
.mark{stroke-dasharray:72;animation:trace .6s ease-out}
.summary .primary svg{animation:turn .64s ease-out}
@keyframes turn{from{transform:rotate(-270deg)}}
@keyframes trace{from{stroke-dashoffset:72}to{stroke-dashoffset:0}}
@keyframes float{50%{transform:translateY(-4px)}}
.result h3{font-size:clamp(22px,1.71vw,32px);margin:6px 0 8px;line-height:1.4;letter-spacing:.015em}
.result-state{color:var(--tone);font-size:12px;letter-spacing:.14em;font-weight:600;gap:7px;transition:color .45s}
.result-state i{height:6px;width:6px;background:currentColor;border-radius:50%;box-shadow:0 0 9px currentColor}
.result .muted{gap:7px;white-space:nowrap}
time,.count,.pager,.seg b{font-family:var(--digits);font-variant-numeric:tabular-nums}
.totals{display:flex;align-items:center;margin:auto}
.totals div{text-align:center;min-width:clamp(86px,8.55vw,172px);padding:3px 14px;border-left:1px solid var(--edge);box-shadow:inset 1px 0 #c7edff06}
.totals div:last-child{border-right:1px solid var(--edge)}
.totals strong{display:block;font:650 clamp(27px,2.17vw,38px)/1.1 var(--digits);animation:tick .35s ease-out}
@keyframes tick{from{transform:translateY(4px) scale(.96);opacity:.6}}
.totals span{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:6px;white-space:nowrap;color:var(--dim);font-size:13px}
.simulate:not(:hover){color:#ffcc89;background:linear-gradient(#ad70412c,#8e462916);border-color:#faab4d54}
.body-grid{display:grid;gap:var(--gap);grid-template-columns:clamp(326px,28%,470px) minmax(0,1fr)}
.scope{align-self:start}
.scope-count b{font:650 16px var(--digits);color:var(--fg)}
.categories{display:grid;gap:11px;padding:7px var(--pad) var(--pad)}
.category{--accent:var(--cyan);width:100%;min-height:clamp(76px,9.3vh,112px);padding:14px clamp(10px,1.15vw,24px);display:flex;align-items:center;gap:clamp(10px,1vw,17px);text-align:left;border:1px solid var(--edge);border-radius:11px;position:relative;overflow:hidden;isolation:isolate;background:linear-gradient(108deg,color-mix(in srgb,var(--accent) 8%,transparent),transparent 76%),#071c317d;box-shadow:inset 0 1px #e4f7ff0e,0 4px 12px #020b171a}
.category.devices{--accent:#56bcff}.category.points{--accent:var(--violet)}.category.units{--accent:var(--green)}
.category:before{content:'';position:absolute;inset:0;background:linear-gradient(140deg,transparent 38%,#fff1 56%,transparent 75%);opacity:0;transition:opacity .22s;pointer-events:none}
.category:hover:before{opacity:.45}
.category:hover,.category[aria-pressed=true]{border-color:color-mix(in srgb,var(--accent) 53%,transparent);box-shadow:inset 0 1px #e4f7ff20,inset 0 0 22px color-mix(in srgb,var(--accent) 8%,transparent)}
.category[aria-pressed=true]{color:var(--accent);background:linear-gradient(100deg,color-mix(in srgb,var(--accent) 17%,transparent),#05375239)}
.category:hover:not(:active){transform:translateY(-2px)}
.symbol{position:relative;width:42px;height:44px;display:grid;place-items:center;color:var(--accent);flex:none;isolation:isolate}
.symbol svg{width:24px;height:24px;filter:drop-shadow(0 0 6px currentColor);transition:transform .25s}
.symbol:before,.symbol:after{content:'';position:absolute;width:98%;aspect-ratio:1;border-radius:27%;border:1px solid color-mix(in srgb,currentColor 40%,transparent);background:linear-gradient(130deg,color-mix(in srgb,currentColor 23%,transparent),#0d2641de);transform:perspective(100px) rotateX(10deg) rotateY(-16deg);z-index:-1;box-shadow:inset 0 1px #edffff59,0 4px 12px #0003}
.symbol:before{transform:translate(-3px,3px) perspective(100px) rotateX(10deg) rotateY(-16deg);opacity:.56}
.category:hover .symbol svg{transform:translateY(-2px)}
.caption{margin-right:auto;font-size:15px;font-weight:600}
.caption small{display:block;color:var(--dim);font-size:12px;margin-top:6px;font-weight:400;line-height:1.5}
.count{padding:2px 8px;font-weight:600;background:color-mix(in srgb,currentColor 10%,transparent);border-radius:5px}
.category>.green{filter:drop-shadow(0 0 5px #2bffc450)}
.sweep{pointer-events:none;position:absolute;inset:0;transform:translateX(120%);background:linear-gradient(110deg,transparent 25%,color-mix(in srgb,var(--accent) 12%,transparent) 54%,transparent 75%);animation:scan .72s ease-out}
.category:nth-child(2) .sweep{animation-delay:.06s}.category:nth-child(3) .sweep{animation-delay:.12s}.category:nth-child(4) .sweep{animation-delay:.18s}
@keyframes scan{from{transform:translateX(-100%)}}
.details{display:flex;flex-direction:column;overflow:hidden}
.details .panel-head{min-height:62px;justify-content:flex-start;gap:18px;border-bottom:1px solid var(--edge)}
.seg b{font-size:13px;font-weight:600}
.repair-note{color:var(--green);font-size:13px;padding:10px var(--pad);background:linear-gradient(100deg,#22edaf19,transparent);animation:tick .35s ease-out}
.verified{display:flex;flex-direction:column;flex:1;padding:0 var(--pad) var(--pad);animation:tick .4s ease-out}
.verified-head{padding:14px 0;gap:16px;font-size:13px}
.verified-head .flex{gap:6px}.verified-head button{flex:none}
.net{min-height:clamp(264px,33vh,420px);position:relative;flex:1;border-radius:11px;overflow:hidden;border:1px solid var(--edge)}
.net>:deep(:first-child){position:absolute;inset:0}
.empty{flex:1;min-height:280px;gap:10px}
.empty h3{color:var(--fg);font-size:17px}
.sheet{display:grid;place-items:center;position:relative;width:76px;height:76px;margin-bottom:10px;color:var(--cyan);border-radius:50%;background:radial-gradient(#1d759c47,#1f699521);border:1px solid #2881a645}
.sheet:before,.sheet:after{content:'';position:absolute;width:66px;height:1px;background:linear-gradient(90deg,transparent,#2786a6);right:112%}
.sheet:after{left:112%;transform:scaleX(-1)}
.issue-list{padding:var(--pad);display:grid;gap:12px;flex:1;align-content:start}
article{--severity:var(--red);display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:start;gap:14px;padding:clamp(16px,1.38vw,25px);border:1px solid color-mix(in srgb,var(--severity) 20%,var(--edge));border-radius:11px;background:linear-gradient(102deg,color-mix(in srgb,var(--severity) 9%,transparent),transparent 55%),#0615255e;box-shadow:inset 0 1px #fff1;animation:tick .4s calc(var(--i)*45ms) ease-out backwards;transition:border-color .2s,background-color .2s}
article.warning{--severity:var(--orange)}
article:hover,article:focus-within{border-color:color-mix(in srgb,var(--severity) 54%,transparent);background-color:#10335669}
.severity{display:inline-flex;align-items:center;gap:5px;font-size:12px;background:color-mix(in srgb,currentColor 12%,transparent);border:1px solid color-mix(in srgb,currentColor 23%,transparent);border-radius:6px;padding:4px 8px}
.copy{overflow-wrap:anywhere}
.copy code{color:#b1d0ee;font-size:12px;background:#183853a3;line-height:1.7;padding:0 7px;border-radius:4px}
.copy p{font-size:13px;line-height:1.75;margin-top:7px}
article .actions{align-self:center;gap:16px}
article .more{color:#c2dcf5}article .more:hover{color:var(--cyan)}
.pager{justify-content:center;padding:3px;color:var(--dim)}
.still .mark,.still .sweep,.still .float,.still article{animation:none}
@media(max-width:1200px){
.totals div{padding:3px 9px;min-width:82px}.summary .btn{padding:0 11px}
}
@media(max-width:1060px){
.summary{display:grid;grid-template-columns:auto 1fr auto;gap:10px 18px}
.totals{grid-column:1/-1;grid-row:2;width:100%;border-top:1px solid var(--edge);padding-top:12px}
.totals div{width:33.33%;display:flex;align-items:center;justify-content:center;gap:10px}
.totals div:first-child{border:0}.totals div:last-child{border-right:0}.totals span{margin:0}
}
@media(max-width:970px){
.body-grid{grid-template-columns:100%}
.categories{grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;padding:0 12px 12px}
.category{gap:8px;padding:12px 8px;min-height:70px}
.caption small span{display:none}
.symbol{width:32px;height:32px}
.symbol svg{width:18px}.caption{font-size:13px}.caption small{font-size:11px}
}
@media(max-width:800px){
.summary{grid-template-columns:auto minmax(0,1fr);gap:12px}
.shield{width:95px}.result h3{margin:3px 0 4px;font-size:19px}
.summary .actions{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
.summary .btn{padding:0 6px;font-size:12px;gap:5px}
.totals{padding-top:10px}.totals div{padding:0 2px;gap:6px}.totals strong{font-size:21px}.totals span{font-size:12px}
.categories{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;padding:0 10px 10px}
.category{padding:10px 8px}
.details .panel-head{height:auto;flex-wrap:wrap;gap:12px;padding:12px var(--pad)}
.seg{order:3;width:100%}.seg button{flex:1}
.verified-head .muted{display:none}.net{min-height:310px}
article{grid-template-columns:auto minmax(0,1fr);gap:10px;padding:14px 12px}
.copy h3{font-size:14px}.copy .flex{gap:5px}.copy p{font-size:12px}.severity{padding:4px 6px}
article .actions{grid-column:1/-1;justify-content:flex-end}
.empty{min-height:226px}.empty h3{font-size:15px}
.sheet{width:58px;height:58px}.sheet svg{width:32px}
}
@media(max-width:440px){
.shield{width:82px}.result h3{font-size:17px}.summary .btn svg{width:13px}.totals span{font-size:11px}.totals strong{font-size:18px}
.totals span svg{display:none}
.category .symbol{width:25px;height:28px}.category{gap:6px;min-height:62px;padding:8px 7px}
.count{font-size:12px;padding:2px 4px}
.verified-head{gap:5px;font-size:12px}.verified-head button{font-size:12px}
}
@media(max-width:355px){
.shield{width:68px}.category .symbol{display:none}
}
</style>
