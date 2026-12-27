<script setup>
import { ref, computed, nextTick, onBeforeUnmount } from 'vue'
import {
  Save, FileUp, Download, History, Search, RotateCcw, CirclePlus, ArrowUpRight,
  PencilLine, SolarPanel, CircuitBoard, Cpu, Workflow, Radio, ArrowRight, Layers,
  HardDrive, LoaderCircle, X, Check, CheckCheck,
} from 'lucide-vue-next'
import {
  config, storeVersion, versions, exportProject, apply, tell, toast, download, navigate, editJSON, run,
} from './runtime'
import { sample, normalize } from './engine'
import { art } from './art'

const query = ref(''), note = ref('')
const picker = ref(null), timeline = ref(null), savedAt = ref(0), loading = ref(false)
const confirmation = ref(null), target = ref(null)
const scenes = ['pv', 'room'].map(sample)
const icon = scene => scene === 'pv' ? SolarPanel : CircuitBoard
const cover = scene => scene === 'pv' ? art.pvTwin : art.roomTwin
const dateFormat = new Intl.DateTimeFormat('zh-CN', {
  year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false,
})
const history = computed(() => {
  const value = query.value.trim().toLowerCase()
  return versions.value.filter(v => [v.note, v.config.name].some(label => label.toLowerCase().includes(value)))
})
const dimensions = [
  ['devices','设备',Cpu], ['links','连线',Workflow], ['points','测点',Radio], ['widgets','组件',Layers],
]
const matchesCurrent = computed(() => target.value &&
  JSON.stringify(target.value.config) === JSON.stringify(config.value))

function save() {
  if (!storeVersion(note.value.trim() || '手动保存')) return
  savedAt.value = versions.value[0].time
  note.value = query.value = ''
  nextTick(() => { if (timeline.value) timeline.value.scrollTop = 0 })
  tell('版本已保存在本机')
}
async function loadFile(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  loading.value = true
  try {
    if (file.size > 3000000) throw Error('文件不能超过 3 MB')
    const next = normalize(JSON.parse((await file.text()).trim()))
    if (!disposed && apply(next, '导入项目', 'check') && !toast.value.includes('本机存储不可用')) {
      tell('项目已导入，请核对校验结果')
    }
  } catch (err) {
    if (!disposed) tell('导入失败 · ' + err.message)
  } finally { loading.value = false }
}
async function review(version) {
  target.value = version
  await nextTick()
  confirmation.value?.showModal()
}
function restore() {
  const version = target.value
  confirmation.value.close()
  if (apply(version.config, '还原版本') && !toast.value.includes('本机存储不可用')) {
    tell('已还原「' + version.config.name + '」 · ' + dateFormat.format(version.time))
  }
}

// 只有封面参与视差，所有操作区保持固定。触控和减少动态效果模式不启用。
let frame = 0, disposed = false
function tilt(e) {
  if (e.pointerType !== 'mouse' || !run.value || !matchMedia('(prefers-reduced-motion:no-preference)').matches) return
  const { currentTarget:card, clientX, clientY } = e
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    const box = card.getBoundingClientRect()
    card.style.setProperty('--x', String((clientX - box.left) / box.width - .5))
    card.style.setProperty('--y', String((clientY - box.top) / box.height - .5))
  })
}
function level(e) {
  cancelAnimationFrame(frame)
  e.currentTarget.style.removeProperty('--x')
  e.currentTarget.style.removeProperty('--y')
}
onBeforeUnmount(() => { disposed = true; cancelAnimationFrame(frame) })
</script>

<template>
<div class="projects stack" :class="{still:!run}">
  <section class="panel current" :class="config.scene" @pointermove="tilt" @pointerleave="level">
    <div class="cover" aria-hidden="true">
      <img :src="cover(config.scene)" alt="" draggable="false"/>
    </div>
    <div class="info">
      <span class="flex local"><HardDrive :size="15"/>当前项目 <i></i> 本机自动保存</span>
      <h3 :title="config.name">{{config.name}}</h3>
      <div class="counts flex">
        <span v-for="[key,label,Icon] in dimensions" :key="key" class="flex">
          <component :is="Icon" :size="15"/><b>{{config[key].length}}</b>{{label}}
        </span>
      </div>
    </div>
    <div class="actions">
      <button class="btn" @click="editJSON"><PencilLine/>编辑 JSON</button>
      <button class="btn" @click="exportProject"><Download/>导出项目</button>
      <button class="btn primary" @click="picker.click()" :disabled="loading" :aria-busy="loading">
        <LoaderCircle class="busy" v-if="loading"/><FileUp v-else/>{{loading?'正在导入':'导入项目'}}
      </button>
      <input ref="picker" type="file" accept=".json" aria-label="项目 JSON 文件" @change="loadFile"/>
    </div>
  </section>

  <div class="project-grid">
    <section class="panel history">
      <div class="panel-head">
        <h2>本地版本 <span class="quota">{{versions.length}} / 20</span></h2>
        <label class="search flex" v-if="versions.length">
          <Search :size="16"/><input type="search" v-model="query" aria-label="搜索版本" placeholder="按项目名或备注查找"/>
        </label>
      </div>
      <form class="flex save" @submit.prevent="save">
        <input aria-label="版本备注" v-model="note" maxlength="48" placeholder="版本备注，如「答辩前 · 双场景联调」"/>
        <button class="btn primary"><Save/>保存版本</button>
      </form>
      <p class="muted">修改配置前自动保存快照。此浏览器仅保留最近 20 个版本，换设备前请导出项目。</p>

      <div v-if="!history.length" class="empty">
        <div class="archive"><History :size="41"/></div>
        <h3>{{versions.length?'未找到匹配的版本':'尚未保存版本'}}</h3>
        <button v-if="versions.length" class="more cyan" @click="query=''">清除搜索<ArrowRight :size="14"/></button>
        <p v-else>保存当前配置，之后可在这里比较和还原版本。</p>
      </div>
      <div v-else ref="timeline" class="timeline" aria-label="历史版本">
        <article v-for="v in history" :key="v.time" class="entry" :class="[v.config.scene,{newest:savedAt===v.time}]">
          <div class="stamp" :title="v.config.scene==='pv'?'光伏电站':'配电房'">
            <component :is="icon(v.config.scene)" :size="19"/>
          </div>
          <div class="entry-copy">
            <div class="flex title">
              <h3 :title="v.config.name">{{v.config.name}}</h3>
              <span :title="v.note">{{v.note}}</span>
              <Check v-if="savedAt===v.time" class="green" :size="17" aria-label="已保存"/>
            </div>
            <div class="metadata muted">
              <time :datetime="new Date(v.time).toISOString()">{{dateFormat.format(v.time)}}</time>
              <span>{{v.config.devices.length}} 台设备 · {{v.config.points.length}} 个测点</span>
            </div>
          </div>
          <div class="actions">
            <button class="icon" title="下载该版本" aria-label="下载该版本" @click="download(v.config.name+'-'+v.time+'.json',JSON.stringify(v.config,null,2))">
              <Download/>
            </button>
            <button class="btn slim" @click="review(v)"><RotateCcw/>还原</button>
          </div>
        </article>
      </div>
    </section>

    <section class="panel examples">
      <div class="panel-head"><h2>示例项目</h2><button class="more" @click="navigate('compose')"><CirclePlus :size="15"/>智能组态</button></div>
      <div class="example-list">
        <button v-for="s in scenes" :key="s.scene" class="example" :class="s.scene" @click="apply(s,'载入示例')"
          @pointermove="tilt" @pointerleave="level" @pointercancel="level">
          <span class="cover"><img :src="cover(s.scene)" alt="" draggable="false"/></span>
          <span class="open"><span>载入示例</span><ArrowUpRight :size="17"/></span>
          <span class="example-copy">
            <strong class="flex"><component :is="icon(s.scene)" :size="17"/>{{s.name}}</strong>
            <small>{{s.devices.length}} 台设备 · {{s.links.length}} 条连线 · {{s.points.length}} 个测点</small>
          </span>
        </button>
      </div>
    </section>
  </div>

  <dialog ref="confirmation" aria-labelledby="restore-title" @click.self="confirmation.close()">
    <div v-if="target" class="panel review">
      <div class="panel-head">
        <h2 id="restore-title">还原历史版本</h2>
        <button class="icon" aria-label="关闭" @click="confirmation.close()"><X/></button>
      </div>
      <div class="review-body">
        <div class="version flex" :class="target.config.scene">
          <img :src="cover(target.config.scene)" alt=""/>
          <div>
            <h3>{{target.note}}</h3>
            <time>{{dateFormat.format(target.time)}}</time>
          </div>
        </div>
        <div class="compare">
          <div class="names"><span>项目</span><span>当前配置</span><span>还原后</span></div>
          <div><span>名称</span><b>{{config.name}}</b><b>{{target.config.name}}</b></div>
          <div v-for="[key,label] in dimensions" :key="key">
            <span>{{label}}</span>
            <b>{{config[key].length}}</b>
            <b :class="{cyan:config[key].length!==target.config[key].length}">{{target.config[key].length}}</b>
          </div>
        </div>
        <p class="muted flex" v-if="matchesCurrent"><CheckCheck class="green" :size="17"/>此版本与当前配置相同。</p>
        <p class="muted" v-else>还原将替换当前配置，并自动保存还原前的快照。{{versions.length===20?'已达 20 个版本上限，最早的快照将被移出。':''}}</p>
        <div class="actions">
          <button class="btn" autofocus @click="confirmation.close()">取消</button>
          <button class="btn primary" @click="restore"><RotateCcw/>确认还原</button>
        </div>
      </div>
    </div>
  </dialog>
</div>
</template>

<style scoped>
.projects{--cover-height:clamp(170px,min(23.5vh,14vw),274px)}
.pv{--accent:var(--cyan)}
.room{--accent:var(--violet)}
.current{position:relative;display:grid;grid-template-columns:clamp(260px,24vw,460px) minmax(0,1fr) auto;gap:var(--pad);align-items:center;isolation:isolate;overflow:hidden;padding:0 var(--pad) 0 0}
.current:before,.example:before{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(ellipse 42% 135% at 12% 78%,color-mix(in srgb,var(--accent) 17%,transparent),transparent),linear-gradient(117deg,transparent 51%,#b8deff07 51.3%,transparent 73%)}
.cover{position:relative;isolation:isolate;display:grid;place-items:center;pointer-events:none;perspective:800px}
.current .cover{height:clamp(127px,10.6vw,206px);margin:8px 2px 8px 8px}
.cover:before,.cover:after{content:'';position:absolute;z-index:-1}
.cover:before{inset:-54% -16% -34%;background-image:linear-gradient(#8fd7ff2b 1px,transparent 1px),linear-gradient(90deg,#8fd7ff2b 1px,transparent 1px);background-size:24px 24px;mask-image:radial-gradient(ellipse at 50% 55%,#000,transparent 67%);transform:rotateX(65deg) rotateZ(-21deg) translateY(16%)}
.cover:after{width:78%;height:29%;bottom:5%;background:radial-gradient(ellipse at 50% 55%,#03162b 2%,color-mix(in srgb,var(--accent) 20%,transparent) 41%,transparent 71%);filter:blur(4px)}
.cover img{position:absolute;width:100%;height:100%;object-fit:contain;user-select:none;filter:drop-shadow(0 8px 8px #0005);transform:translate3d(calc(var(--x,0) * 12px),calc(var(--y,0) * 8px),0) rotateY(calc(var(--x,0) * 5deg)) rotateX(calc(var(--y,0) * -4deg));transition:transform .32s ease-out,scale .36s ease-out}
.info{min-width:0;padding:15px 0}
.local{font-size:12px;letter-spacing:.05em;color:var(--dim);gap:7px}
.local svg{color:var(--cyan)}
.local i{width:3px;height:3px;border-radius:50%;background:currentColor}
.info h3{font-size:clamp(22px,1.74vw,32px);margin:8px 0 13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.26}
.counts{color:var(--dim);gap:clamp(14px,1.5vw,34px);font-size:13px;flex-wrap:wrap}
.counts span{gap:5px;flex:none}
.counts b{font:650 16px var(--digits);color:var(--fg)}
.counts svg{color:var(--cyan)}
.current .actions{flex-wrap:wrap;justify-content:flex-end}
.busy{animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.project-grid{display:grid;gap:var(--gap);grid-template-columns:minmax(0,1.42fr) minmax(330px,1fr);align-items:stretch}
.examples,.history{padding-bottom:var(--pad)}
.example-list{display:grid;gap:var(--gap);padding:0 var(--pad)}
.example{position:relative;isolation:isolate;display:block;overflow:hidden;text-align:left;border:1px solid color-mix(in srgb,var(--accent) 28%,var(--edge));border-radius:12px;height:var(--cover-height);background:linear-gradient(157deg,#071c35d4,#0a274aaa 60%,#071b32);box-shadow:inset 0 1px #e2fcff30,inset 0 -1px 8px #090e1c40,0 4px 12px #020a1622}
.example:before{background:radial-gradient(ellipse 64% 95% at 65% 50%,color-mix(in srgb,var(--accent) 20%,transparent),transparent 82%),linear-gradient(117deg,transparent 26%,#91caff0d 26.5%,transparent 58%)}
.example:after{content:'';position:absolute;width:60%;height:1px;top:0;left:18%;background:linear-gradient(90deg,transparent,var(--accent),transparent);opacity:.7;transition:transform .4s}
.example:hover,.example:focus-visible{transform:translateY(-2px);border-color:color-mix(in srgb,var(--accent) 70%,white 7%);box-shadow:inset 0 1px #e2fcff30,0 6px 25px color-mix(in srgb,var(--accent) 12%,transparent)}
.example:hover:after,.example:focus-visible:after{transform:translateX(21%)}
.example .cover{position:absolute;inset:2% 0 11% 9%}
.example .cover:before{inset:-65% -42% -40%}
.example:hover img,.example:focus-visible img{scale:1.035}
.example-copy{position:absolute;inset:auto 0 0;padding:23px 17px 13px;background:linear-gradient(0deg,#04172df7,#04172de0 30%,transparent 97%);text-shadow:0 1px 5px #001022}
.example-copy strong{font-size:clamp(15px,1.05vw,20px);gap:6px;line-height:1.4}
.example-copy svg{color:var(--accent)}
.example-copy small{display:block;font-size:12px;color:#bdd1e6;margin-top:5px}
.open{position:absolute;top:12px;right:12px;display:flex;align-items:center;justify-content:center;padding:6px;border-radius:8px;color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 30%,transparent);background:#041d37cc;box-shadow:inset 0 1px #cff0ff1c;backdrop-filter:blur(7px)}
.open span{font-size:12px;max-width:0;opacity:0;white-space:nowrap;overflow:hidden;transition:max-width .27s,opacity .24s}
.example:hover .open span,.example:focus-visible .open span{max-width:6em;opacity:1}
.history{display:flex;flex-direction:column;min-height:0}
.history .panel-head{gap:12px}
.quota{font:550 13px var(--digits);letter-spacing:0;color:var(--dim);white-space:nowrap}
.search{position:relative;width:min(42%,300px)}
.search svg{position:absolute;left:12px;color:var(--dim)}
.search input{font-size:13px;padding:7px 10px 7px 36px;height:34px}
.save{margin:0 var(--pad) 9px}
.save input{flex:1;min-width:0;height:38px;font-size:13px}
.save .btn{flex:none}
.history>p{font-size:12px;line-height:1.7;margin:0 var(--pad) 10px}
.empty{flex:1;gap:5px;min-height:178px}
.empty h3{font-size:16px;color:var(--fg)}
.empty p{font-size:13px}
.archive{height:85px;width:115px;display:grid;place-items:center;position:relative;isolation:isolate;color:var(--cyan);margin-bottom:12px}
.archive:before,.archive:after{content:'';position:absolute;width:82%;height:80%;border-radius:15px;z-index:-1;transform:perspective(210px) rotateY(-15deg) rotateX(16deg);background:linear-gradient(148deg,#407faaa6,#092c54 53%,#114b79);border:1px solid #4fcaec8a;box-shadow:inset 2px 1px 2px #cdffff47,0 9px 16px #040b2369}
.archive:before{transform:translate(-9px,8px) perspective(210px) rotateY(-15deg) rotateX(16deg);opacity:.6}
.archive svg{filter:drop-shadow(0 0 7px #28deff77);transform:perspective(210px) rotateY(-15deg) rotateX(16deg)}
.timeline{flex:1 0 0;min-height:206px;overflow-y:auto;padding:0 9px 0 var(--pad);margin-right:calc(var(--pad) - 9px);scrollbar-gutter:stable}
.entry{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:14px;align-items:center;padding:16px 10px;position:relative;isolation:isolate;border-radius:10px;transition:background-color .24s}
.entry:before{content:'';position:absolute;top:0;bottom:0;left:28px;width:1px;z-index:-1;background:linear-gradient(transparent 5%,color-mix(in srgb,var(--accent) 50%,var(--edge)) 45%,var(--edge))}
.entry:first-child:before{top:50%}
.entry:last-child:before{bottom:50%}
.entry:hover,.entry:focus-within{background:#28598538}
.entry.newest{animation:saved 1.6s ease-out}
@keyframes saved{from{background:#2ffcc328;transform:translateY(-4px)}}
.stamp{display:grid;place-items:center;border-radius:11px;width:36px;height:36px;color:var(--accent);border:1px solid color-mix(in srgb,currentColor 28%,transparent);background:linear-gradient(145deg,color-mix(in srgb,currentColor 21%,#0d233f),#102c4b);box-shadow:inset 0 1px #f1ffff32,0 4px 10px #00112481}
.entry-copy{min-width:0}
.title h3{font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:60px}
.title span{padding:3px 8px;font-size:12px;color:var(--accent);background:color-mix(in srgb,currentColor 9%,transparent);border-radius:5px;max-width:54%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.metadata{display:flex;gap:3px 14px;flex-wrap:wrap;margin-top:6px;font-size:12px}
time{font-family:var(--digits);font-variant-numeric:tabular-nums}
.entry .actions{gap:7px}
.entry .icon{color:var(--dim)}
.entry:hover .actions button,.entry:focus-within .actions button{color:var(--cyan)}
dialog{width:min(92vw,525px);max-width:100%;max-height:88dvh;border:0;padding:0;overscroll-behavior:contain;overflow:auto;border-radius:16px;background:transparent;color:var(--fg);opacity:0;transform:translateY(7px) scale(.98);transition:opacity .2s,transform .2s,display .2s allow-discrete,overlay .2s allow-discrete}
dialog::backdrop{background:#010b19b8;backdrop-filter:blur(6px)}
dialog[open]{opacity:1;transform:none}
@starting-style{dialog[open]{opacity:0;transform:translateY(8px) scale(.98)}}
.review{background-color:#0c223cee;overflow-wrap:anywhere}
.review .panel-head{position:sticky;top:0;background:#0b2746;z-index:1;border-bottom:1px solid var(--edge)}
.review-body{padding:var(--pad);display:grid;gap:16px}
.version img{width:105px;height:60px;object-fit:contain;filter:drop-shadow(0 3px 9px color-mix(in srgb,var(--accent) 20%,transparent))}
.version time{display:block;font-size:13px;color:var(--dim);margin-top:5px}
.compare{display:grid;border:1px solid var(--edge);border-radius:10px;background:#04162c70;font-size:13px}
.compare>div{display:grid;grid-template-columns:48px minmax(0,1fr) minmax(0,1fr);gap:10px;align-items:center;padding:8px 12px}
.compare .names{background:#6594d11a}
.compare span{color:var(--dim)}
.compare b{font-weight:500;line-height:1.5}
.review-body .actions{justify-content:flex-end}
@media(max-width:1160px){
.current{grid-template-columns:220px minmax(0,1fr) auto}
.current .btn{padding-inline:11px}
.counts{gap:12px}.counts span{font-size:12px;gap:4px}.counts svg{width:13px}
.entry{padding-inline:6px;gap:10px}.entry:before{left:24px}
}
@media(max-width:1000px){
.current{grid-template-columns:clamp(185px,33vw,295px) minmax(0,1fr);gap:0 20px}
.current .cover{grid-row:1/3;height:143px}
.info{padding:13px 0 8px}
.info h3{margin:4px 0 7px}
.current .actions{justify-content:flex-start;padding-bottom:14px;gap:7px}
.current .btn{font-size:13px;padding:0 11px;height:34px}
.project-grid{grid-template-columns:100%}
.timeline{flex-basis:auto;max-height:420px;min-height:0}
.example-list{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:630px){
.current{padding:10px var(--pad) var(--pad);grid-template-columns:100%;gap:7px}
.current .cover{height:clamp(118px,36vw,160px);margin:0 0 -10px;grid-row:auto}
.current:before{background:radial-gradient(ellipse 66% 68% at 50% 17%,color-mix(in srgb,var(--accent) 20%,transparent),transparent)}
.current .actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:0}
.current .btn{font-size:12px;gap:4px;padding:0 5px}
.current .btn svg{width:13px}
.info h3{font-size:20px;margin:6px 0 8px}
.counts{justify-content:space-between;gap:8px}
.counts svg{display:none}
.history .panel-head{height:auto;padding-block:12px;flex-wrap:wrap}
.search{flex:1;min-width:135px}.search input{font-size:12px}
.quota{font-size:12px}
.save{gap:6px}.save input{font-size:12px;padding-inline:9px;height:34px}
.entry{grid-template-columns:auto minmax(0,1fr);gap:5px 9px}
.entry .actions{grid-column:2;justify-content:flex-end}
.metadata{gap:3px 7px}.timeline{padding-left:7px;margin-right:4px;padding-right:2px}
.example-list{grid-template-columns:100%}.example{height:clamp(160px,45vw,225px)}
.example-copy{padding-left:12px}
.version img{width:75px}
.compare>div{padding:7px 10px;gap:7px;grid-template-columns:34px minmax(0,1fr) minmax(0,1fr)}
.empty p{font-size:12px}
}
@media(max-width:390px){
.history .panel-head{gap:8px}.save button,.current .btn{font-size:12px;padding-inline:6px}
.current .btn svg{display:none}
.metadata{font-size:11px}
}
@media(hover:none){
.open span{max-width:6em;opacity:1}
}
@media(prefers-reduced-motion:reduce){
.example:hover img,.example:focus-visible img{scale:1}
.cover img{transform:none}
}
</style>
