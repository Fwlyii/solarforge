<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { X, ArrowRight, Copy, ChevronRight, Download, ExternalLink, Code2, Link2, Cpu, Workflow, TriangleAlert, Check, Radio, ClipboardCheck, Info, BatteryCharging, LockKeyhole, Share2, Boxes, BellRing, Activity, Compass, Search, Zap } from 'lucide-vue-next'
import { config, modal, isView, inspect, currentDevice, pointsById, fmt, reading, locate, alarms, pending, openAlarm, activeAlarm, advance, statusSteps, shareUrl, exportProject, copy, navigate, sources, toast, boundCount, pv, power, energy } from './runtime'
import Equipment from './Equipment.vue'
import Trend from './Trend.vue'
import Inspection from './Inspection.vue'

const titles={share:'分享页面',device:'设备详情',devices:'全部设备',alarms:'告警与工单',alarm:'告警详情',metrics:'电量与功率',help:'演示指南'}
const icons={share:Share2,device:Cpu,devices:Boxes,alarms:BellRing,alarm:TriangleAlert,metrics:Activity,help:Compass}
const offline=location.protocol==='file:'
const devicePoints=computed(()=>pointsById.value.get(currentDevice.value?.id)||[])
const content=ref(null)
const search=ref(''), filter=ref(false), kind=ref(0), dialog=ref(null)
const list=computed(()=>config.value.devices.filter(d=>[d.type,d.name,d.id].some(t=>t.toLowerCase().includes(search.value.trim().toLowerCase()))))
const alarm=computed(()=>alarms.value.find(a=>a.key===activeAlarm.value))
const related=computed(()=>config.value.links.filter(l=>l.from===currentDevice.value?.id||l.to===currentDevice.value?.id))
const snippet=computed(()=>kind.value?'<iframe title="SolarForge" src="'+shareUrl.value+'" width="100%" height="960" style="border:0" allowfullscreen></iframe>':shareUrl.value)
const steps=[
 ['智能组态','点“扩展光伏监测”填入指令，或导入三张工程表。默认在本地按规则生成。选择 AI 模型时需自行配置可用接口。','compose'],
 ['核对设备与绑定','在生成预览中切换拓扑、JSON 和绑定表。点击“应用并运行”后，查看设备的模拟测点。','topology'],
 ['制造并修复错误','在组态校验页注入异常，检查错误设备引用、测点绑定和单位，再按项修复或批量修复。','check'],
 ['跨场景复用','打开配电房示例或从历史版本还原项目。点击分享页面，获取可独立访问的只读快照。','projects']
]
function close(){modal.value=''}
const original=document.activeElement
onMounted(()=>{dialog.value?.showModal()})
onUnmounted(()=>{original?.focus?.({preventScroll:true})})
watch([modal,currentDevice],()=>{if(content.value)content.value.scrollTop=0},{flush:'post'})
</script>
<template>
  <dialog ref="dialog" @cancel.prevent="close" @click.self="close" :aria-label="titles[modal]">
    <div class="modal-panel">
      <div class="panel-head">
        <h2><component :is="icons[modal]"/>{{ titles[modal] }}</h2>
        <button class="icon close" aria-label="关闭" @click="close"><X/></button>
      </div>
      <div class="body" ref="content">
        <template v-if="modal === 'share' && !isView">
          <div class="project-summary flex">
            <div><h3>{{ config.name }}</h3>
              <p>{{ config.devices.length }} 台设备 · {{ config.links.length }} 条连接 · {{ config.points.length }} 个测点</p>
            </div>
            <span class="tag push"><LockKeyhole :size="13"/>只读快照</span>
          </div>
          <template v-if="shareUrl">
            <div class="seg tabs">
              <button :class="{on:kind===0}" @click="kind=0"><Link2 :size="15"/>独立链接</button>
              <button :class="{on:kind===1}" @click="kind=1"><Code2 :size="15"/>嵌入代码</button>
            </div>
            <textarea readonly rows="4" class="code" @click="$event.target.select()" :value="snippet" aria-label="分享内容"></textarea>
            <p v-if="offline" class="offline"><ExternalLink :size="14"/>从离线版分享时，链接将在站点的线上版本中打开这份配置。</p>
            <p class="muted note"><Info :size="15"/>链接包含当前设备、连接和测点初值，持有链接的人均能读取。请只分享可公开的数据。快照独立运行模拟，后续修改和本机工单不会同步。</p>
            <div class="flex end wrap">
              <a class="btn" :href="shareUrl" target="_blank" rel="noopener noreferrer"><ExternalLink/>打开预览</a>
              <button class="btn primary" @click="copy(snippet)"><Copy/>复制{{ kind ? '代码' : '链接' }}</button>
            </div>
          </template>
          <div class="stack" v-else>
            <p class="orange">配置超出链接容量，请导出 JSON 后在另一台设备上导入。</p>
            <button class="btn" @click="exportProject"><Download/>导出项目</button>
          </div>
        </template>

        <template v-if="modal === 'device' && currentDevice">
          <div class="device-hero flex" :key="currentDevice.id">
            <div class="pedestal"><Equipment :type="currentDevice.type"/></div>
            <div><h3>{{ currentDevice.name }}</h3><p>{{ currentDevice.type }} · {{ currentDevice.id }}</p></div>
            <span class="tag push">模拟测点</span>
          </div>
          <div class="section-title flex between">
            <h3><Activity/>测点读数</h3>
            <span class="muted">{{ devicePoints.filter(p=>p.bound).length }} / {{ devicePoints.length }} 已绑定</span>
          </div>
          <div class="readings">
            <div class="reading flex" v-for="(p,i) in devicePoints" :key="i">
              <div>{{ p.name }}<small>{{ p.id }}</small></div>
              <b v-if="p.bound" class="cyan push">{{ fmt(reading(p),2) }} <span>{{ p.unit }}</span></b>
              <span v-else class="orange push">未绑定</span>
            </div>
            <p v-if="!devicePoints.length">该设备缺少测点</p>
          </div>
          <div class="section-title"><h3><Workflow/>关联连接</h3></div>
          <div class="flex wrap relations">
            <div class="tag" v-for="(e,i) in related" :key="i">
              <button :class="{ active:e.from === currentDevice.id }" @click="inspect(e.from)">{{ e.from || '空' }}</button>
              <ArrowRight :size="14"/>
              <button :class="{ active:e.to === currentDevice.id }" @click="inspect(e.to)">{{ e.to || '空' }}</button>
            </div>
            <span class="muted" v-if="!related.length">无连接</span>
          </div>
          <div class="flex end">
            <button class="btn" @click="modal='devices'">全部设备</button>
            <button class="btn primary" v-if="!isView" @click="locate(currentDevice.id)"><Workflow/>在拓扑中定位</button>
          </div>
        </template>

        <template v-if="modal === 'devices'">
          <label class="search"><Search :size="16"/><input type="search" aria-label="搜索设备" v-model="search" placeholder="搜索设备名称、编号或类型"/></label>
          <p class="muted">共 {{ list.length }} 台设备 · {{ boundCount }} 个已绑定测点</p>
          <button class="alarm-item device-row" v-for="(d,i) in list" :key="i" @click="inspect(d.id)">
            <Equipment :type="d.type"/>
            <div>{{ d.name }}<small>{{ d.id }} · {{ d.type }}</small></div>
            <span class="push muted">{{ pointsById.get(d.id)?.length || 0 }} 个测点</span>
            <ChevronRight :size="15"/>
          </button>
          <div class="empty" v-if="!list.length">没有匹配的设备</div>
        </template>

        <template v-if="modal === 'alarms'">
          <div class="flex between wrap event-head">
            <span class="muted">模拟事件 · <b>{{ pending.length }}</b> 项待处理</span>
            <div class="seg tiny">
              <button :class="{on:!filter}" @click="filter=false">全部</button>
              <button :class="{on:filter}" @click="filter=true">未关闭</button>
            </div>
          </div>
          <button class="alarm-item" v-for="a in (filter?pending:alarms)" :key="a.key" @click="openAlarm(a)">
            <span class="symbol" :class="a.level==='预警'?'red':'orange'"><TriangleAlert :size="19"/></span>
            <div>{{ a.title }}<small>{{ a.device }} · {{ a.time }}</small></div>
            <span class="tag push" :class="{green:a.step === 3}">{{ statusSteps[a.step] }}</span>
            <ChevronRight :size="15"/>
          </button>
          <div class="empty" v-if="!(filter?pending:alarms).length">暂无模拟事件</div>
        </template>
        <template v-if="modal === 'alarm' && alarm">
          <div class="event-summary" :class="{ critical:alarm.level === '预警' }">
            <div class="flex wrap">
              <h3>{{ alarm.title }}</h3><span class="tag">{{ alarm.level }}</span>
              <span class="push muted">模拟事件 · {{ alarm.time }}</span>
            </div>
            <p>{{ alarm.detail }}</p>
            <button class="more cyan" @click="inspect(alarm.id)"><Cpu :size="15"/>{{ alarm.device }} · {{ alarm.id }}<ChevronRight :size="14"/></button>
          </div>
          <Trend arc v-if="alarm.id==='CB01'"/>
          <Inspection v-if="alarm.id==='PV03'"/>
          <Trend v-if="alarm.id==='INV02'||alarm.id==='TR01'"/>
          <div class="workflow">
            <div class="flex between">
              <h3><ClipboardCheck/>模拟工单</h3><span class="muted">{{ alarm.number }}</span>
            </div>
            <div class="steps" aria-live="polite">
              <div v-for="(s,i) in statusSteps" :key="s"
                   :class="{done:i<alarm.step || alarm.step===3,current:i===alarm.step}"
                   :aria-current="i===alarm.step?'step':undefined">
                <span><Check :size="14" v-if="i<alarm.step || alarm.step===3"/><template v-else>{{ i+1 }}</template></span>{{ s }}
              </div>
            </div>
            <p class="muted">{{ isView ? '只读快照仅展示模拟工单，无法操作或同步本机进度。' : '仅在本机演示状态变化，不会向现场派单或下发设备指令。' }}</p>
          </div>
          <div class="flex end">
            <button class="btn" @click="modal='alarms'">全部告警</button>
            <button v-if="!isView && alarm.step<3" class="btn primary" @click="advance(alarm)">
              {{ ['模拟派单','提交验收','验收并关闭'][alarm.step] }}<ArrowRight/>
            </button>
          </div>
        </template>

        <template v-if="modal === 'metrics'">
          <div class="metrics">
            <div><small><Zap :size="15"/>实时功率</small><b>{{ fmt(power) }}</b> kW</div>
            <div><small><BatteryCharging :size="16"/>今日电量</small><b>{{ fmt(energy) }}</b> kWh</div>
          </div>
          <p>优先汇总{{ pv?'并网柜':'进线柜' }}已绑定的标准功率与电量测点。所有趋势均为依据模拟快照构造的示意序列。</p>
          <Trend/>
          <div class="flex wrap"><button class="btn slim" v-for="d in sources" :key="d.id" @click="inspect(d.id)"><Radio/>{{ d.name }}</button></div>
        </template>

        <template v-if="modal === 'help' && !isView">
          <p class="guide-intro">按顺序演示输入、生成、运行和检查。两套场景均使用模拟运行数据，实际设备数量和连接以拓扑为准。</p>
          <button v-for="([title,body,to],i) in steps" :key="i" class="alarm-item guide" @click="navigate(to)">
            <span class="symbol">0{{ i+1 }}</span>
            <div>{{ title }}<p class="muted">{{ body }}</p></div>
            <ChevronRight class="push" :size="17"/>
          </button>
        </template>
      </div>
      <div v-if="toast" class="feedback" role="status">{{ toast }}</div>
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  background:transparent;overflow:visible;overscroll-behavior:contain;
  border:0;padding:0;max-height:90dvh;max-width:94vw;
  width:clamp(548px,39vw,670px);color:var(--fg);border-radius:var(--facet);
}
dialog::backdrop{background:linear-gradient(135deg,#00112999,#020c1cbb);backdrop-filter:blur(6px) saturate(.82)}
.modal-panel{display:flex;flex-direction:column;max-height:90dvh;overflow-wrap:anywhere}
.modal-panel:after{
  position:absolute;content:'';height:2px;bottom:0;inset-inline:10%;
  background:linear-gradient(90deg,transparent,#21ccff 18%,#efffff 26%,#1a86ff 70%,transparent);
  box-shadow:0 1px 8px #11aaff99;pointer-events:none
}
.modal-panel>.panel-head{height:56px}
.close{border:1px solid var(--edge);background:#10305172;width:30px;height:30px}
.body{overflow:auto;overscroll-behavior:contain;min-height:0;padding:10px var(--pad) var(--pad)}
.body p{margin:9px 0 14px;font-size:13px;line-height:1.72;color:var(--dim)}
.body small{color:var(--dim)}
.end{justify-content:flex-end;margin-top:18px;gap:11px;flex-wrap:wrap}
.end a:hover{text-decoration:none}
.feedback{font-size:12px;background:#03203bf5;max-width:90%;box-shadow:0 5px 15px #0004;position:absolute;bottom:67px;left:50%;transform:translateX(-50%);width:max-content;pointer-events:none;padding:9px 15px;border:1px solid #4386a8;border-radius:8px;z-index:3;color:#baf5ff}
.project-summary,.device-hero,.workflow,.metrics>div,.event-summary{
  background:linear-gradient(120deg,#319cce25,#11335468 40%,#031a3096);
  border:1px solid var(--edge);border-radius:11px;box-shadow:inset 0 1px #fff1,inset 0 -2px 7px #02243c44;
  padding:15px 17px;
}
.project-summary p,.device-hero p{margin:5px 0 0}
.project-summary h3,.device-hero h3{font-size:17px}
.device-hero{position:relative;isolation:isolate;overflow:hidden;gap:18px}
.device-hero:before{content:'';position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse 27% 100% at 10% 0%,#58d7ff33,transparent),linear-gradient(117deg,transparent 60%,#e6fbff0d 77%,transparent 77%)}
.pedestal{position:relative;flex:none;width:76px;min-height:65px;display:grid;place-items:center}
.pedestal:before,.pedestal:after{content:'';position:absolute;z-index:-1;inset:auto 1% -2px;height:22px;border:1px solid #83ebffc4;border-radius:50%;box-shadow:0 3px 9px #0af6,inset 0 -4px 10px #0bf6;background:#0354886b}
.pedestal:before{bottom:-7px;opacity:.3}
.pedestal .equipment{width:70px;margin-top:-6px}
.section-title{margin:18px 0 10px}
.section-title h3,.workflow h3{display:flex;align-items:center;gap:7px;font-size:14px}
.section-title svg,.workflow h3 svg{width:17px;height:17px;color:var(--cyan)}
.readings{padding:0 14px;border-radius:10px;background:#02172a59}
.reading{padding:11px 0;border-bottom:1px solid #8bbbdb2e}
.reading:last-child{border:none}
.reading small{display:block;font:12px var(--digits);margin-top:3px}
.reading b{font:600 19px var(--digits);text-align:right;font-variant-numeric:tabular-nums}
.reading b span{font-size:12px;color:var(--dim)}
.relations{gap:7px}
.relations .tag{border-color:#569ace77;background:#0a2f4ca1;padding:3px 8px;white-space:normal;max-width:100%}
.relations button{font:500 13px var(--digits);padding:4px 2px;overflow-wrap:anywhere;color:#def0ff}
.relations button.active{color:var(--cyan)}
.relations button:hover{text-decoration:underline}
.search{position:relative;display:block}
.search svg{position:absolute;top:50%;left:12px;transform:translateY(-50%);color:var(--dim)}
.search input{padding:9px 10px 9px 37px}
.alarm-item{border-color:#6aa9d338;padding:13px 8px;gap:11px;border-radius:7px}
.alarm-item:hover{background:#2987cc21;color:#cefbff}
.device-row{content-visibility:auto;contain-intrinsic-size:auto 46px}
.device-row .equipment{width:39px;filter:none}
.device-row .push{white-space:nowrap}
.alarm-item small{font-size:12px}
.symbol{width:39px;height:39px;flex:none;display:grid;place-items:center;color:var(--cyan);background:color-mix(in srgb,currentColor 10%,transparent);border:1px solid color-mix(in srgb,currentColor 22%,transparent);box-shadow:inset 0 1px #fff2;border-radius:10px;font:600 16px var(--digits)}
.event-head{margin-bottom:9px}
.event-head b{color:var(--orange);font:600 15px var(--digits)}
.event-summary{--accent:var(--orange);border-left:3px solid var(--accent);margin-bottom:13px}
.event-summary.critical{--accent:var(--red)}
.event-summary .tag{background:color-mix(in srgb,var(--accent) 11%,transparent);border-color:color-mix(in srgb,var(--accent) 35%,transparent);color:var(--accent)}
.event-summary p{margin:8px 0}
.workflow{margin-top:15px;padding:14px;background:#0319309e}
.steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:17px 0 11px;font-size:13px;color:var(--dim)}
.steps>div{text-align:center;position:relative}
.steps span{display:grid;place-items:center;margin:0 auto 7px;width:26px;height:26px;border:1px solid currentColor;border-radius:50%;font:600 13px var(--digits);transition:color .25s,background .25s}
.steps>div:not(:first-child):before{content:'';position:absolute;top:12px;width:calc(100% - 38px);right:calc(50% + 19px);height:2px;background:var(--edge);transition:background .25s}
.steps>.current:before,.steps>.done:before{background:linear-gradient(90deg,var(--green),currentColor)!important}
.current{color:var(--cyan)}
.current span{background:#1edaff22;box-shadow:0 0 11px #00c5ff40}
.done{color:var(--green)}.done span{background:#1aeeb21f}
.workflow p{margin:0;text-align:center;font-size:12px}
.trend{height:clamp(218px,30vh,280px);margin:15px 0 19px;box-shadow:inset 0 1px 3px #6bdfff2e}
.tabs{width:fit-content;margin:16px 0 12px}
.note,.offline{display:flex;align-items:baseline;gap:8px}
.note svg,.offline svg{align-self:flex-start;margin-top:4px;color:var(--cyan)}
.body .offline{color:#89e7ff}
.metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.metrics>div{font-size:12px;color:var(--dim)}
.metrics small{display:flex;align-items:center;gap:7px;font-size:13px;margin-bottom:7px}
.metrics svg,.metrics b{color:var(--cyan)}
.metrics b{font:650 clamp(20px,1.9vw,30px) var(--digits);margin-right:3px}
.metrics>div:last-child :is(svg,b){color:var(--green)}
.body .guide-intro{margin-top:0}
.guide{align-items:flex-start}
.guide p{margin:4px 0 0}
.guide svg{align-self:center}
@media(max-width:580px){
 .modal-panel>.panel-head{height:49px}
 .body{padding-top:8px}
 .project-summary,.device-hero,.workflow,.event-summary,.metrics>div{padding:12px}
 .project-summary,.device-hero{flex-wrap:wrap;gap:10px}
 .project-summary h3,.device-hero h3{font-size:15px}
 .project-summary .tag,.device-hero .tag{padding:4px 6px;font-size:11px}
 .device-hero>div:nth-child(2){min-width:100px;flex:1}
 .pedestal{width:56px;min-height:51px}.pedestal .equipment{width:52px}
 .reading b{font-size:17px}
 .alarm-item{font-size:13px;gap:8px;padding:11px 3px}
 .alarm-item small{font-size:11px}
 .event-summary .muted{font-size:11px}
 .symbol{width:32px;height:32px;font-size:14px}
 .steps{font-size:12px}
 .body p{font-size:12px}
 .trend{--pad:10px}
 .trend :deep(.axis){white-space:nowrap;gap:2px;font-size:10px}
 .trend :deep(.panel-head){flex-wrap:wrap;gap:4px;height:auto;min-height:49px;padding:9px 9px 13px}
 .trend :deep(.panel-head h2){font-size:13px}
 .trend :deep(.seg button){padding:0 6px}
}
@media(max-width:385px){
 .tag{font-size:11px;padding:4px 6px}
 .end .btn{padding:0 9px;font-size:12px}
 .end{gap:7px}
 .project-summary .tag{margin-left:0}
 .event-head{gap:6px}.event-head .seg button{padding:0 6px}
 .trend{height:255px}
 .trend :deep(.axis span:nth-child(even):not(:last-child)){display:none}
}
</style>
