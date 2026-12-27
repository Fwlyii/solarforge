<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { X, ArrowRight, Copy, ChevronRight, Download, ExternalLink, Code2, Link2, Cpu, Workflow, TriangleAlert, Check, Sparkles, Radio, ClipboardCheck, Info, FolderOpen } from 'lucide-vue-next'
import { config, modal, isView, inspect, currentDevice, pointsById, fmt, reading, locate, alarms, pending, openAlarm, activeAlarm, advance, statusSteps, shareUrl, exportProject, copy, navigate, sources, issues, boundCount, pv, power, energy } from './runtime'
import Trend from './Trend.vue'
import Inspection from './Inspection.vue'

const titles={share:'分享页面',device:'设备详情',devices:'全部设备',alarms:'告警与工单',alarm:'告警详情',metrics:'电量与功率',help:'演示指南'}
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
watch(modal,()=>{if(dialog.value)dialog.value.scrollTop=0})
</script>
<template>
<dialog ref="dialog" @cancel.prevent="close" @click.self="close" :aria-label="titles[modal]">
 <div class="modal-panel">
 <div class="panel-head"><h2>{{titles[modal]}}</h2><button class="icon" aria-label="关闭" @click="close"><X/></button></div>
 <div class="body">
  <template v-if="modal==='share'">
   <h3>{{config.name}}</h3>
   <p>{{config.devices.length}} 台设备 · {{config.links.length}} 条连接 · {{config.points.length}} 个测点</p>
   <div v-if="shareUrl">
    <div class="seg tabs"><button :class="{on:kind===0}" @click="kind=0"><Link2 :size="15"/>独立链接</button><button :class="{on:kind===1}" @click="kind=1"><Code2 :size="15"/>嵌入代码</button></div>
    <textarea readonly rows="4" class="code" @click="$event.target.select()" :value="snippet" aria-label="分享内容"></textarea>
    <p class="muted">链接包含当前设备、连接和测点初值，持有链接的人均能读取。请只分享可公开的数据。快照独立运行模拟，后续修改和本机工单不会同步。</p>
    <div class="flex end wrap"><a class="btn" :href="shareUrl" target="_blank" rel="noopener noreferrer"><ExternalLink/>打开预览</a><button class="btn primary" @click="copy(snippet)"><Copy/>复制{{kind?'代码':'链接'}}</button></div>
   </div>
   <div class="stack" v-else><p class="orange">配置超出链接容量，请导出 JSON 后在另一台设备上导入。</p><button class="btn" @click="exportProject"><Download/>导出项目</button></div>
  </template>
  <template v-if="modal==='device' && currentDevice">
    <div class="flex"><span class="symbol"><Cpu/></span><div><h3>{{currentDevice.name}}</h3><p class="muted">{{currentDevice.type}} · {{currentDevice.id}}</p></div><span class="tag push">模拟测点</span></div>
    <div class="reading flex" v-for="(p,i) in pointsById.get(currentDevice.id)" :key="i">
     <div>{{p.name}}<p class="muted">{{p.id}}</p></div>
     <b v-if="p.bound" class="cyan push">{{fmt(reading(p),2)}} <small>{{p.unit}}</small></b><span v-else class="orange push">未绑定</span>
    </div>
    <p v-if="!pointsById.get(currentDevice.id)?.length">该设备缺少测点</p>
    <h3 style="margin:18px 0 10px">关联连接</h3>
    <div class="flex wrap"><div class="tag" v-for="(e,i) in related" :key="i"><button @click="inspect(e.from)">{{e.from}}</button><ArrowRight :size="14"/><button @click="inspect(e.to)">{{e.to}}</button></div><span class="muted" v-if="!related.length">无连接</span></div>
    <div class="flex end"><button class="btn" @click="modal='devices'">全部设备</button><button class="btn primary" v-if="!isView" @click="locate(currentDevice.id)"><Workflow/>在拓扑中定位</button></div>
  </template>
  <template v-if="modal==='devices'">
   <input v-model="search" placeholder="搜索设备名称、编号或类型"/>
   <p class="muted">共 {{list.length}} 台设备 · {{boundCount}} 个已绑定测点</p>
   <button class="alarm-item" v-for="(d,i) in list" :key="i" @click="inspect(d.id)"><Cpu class="cyan" :size="18"/><div>{{d.name}}<small>{{d.id}} · {{d.type}}</small></div><span class="push muted">{{pointsById.get(d.id)?.length||0}} 个测点</span><ChevronRight :size="15"/></button>
   <div class="empty" v-if="!list.length">没有匹配的设备</div>
  </template>
  <template v-if="modal==='alarms'">
    <div class="flex between wrap"><span class="muted">模拟事件 · {{pending.length}} 项待处理</span>
    <div class="seg tiny"><button :class="{on:!filter}" @click="filter=false">全部</button><button :class="{on:filter}" @click="filter=true">未关闭</button></div></div>
    <button class="alarm-item" v-for="a in (filter?pending:alarms)" :key="a.key" @click="openAlarm(a)">
     <TriangleAlert :class="a.level==='预警'?'red':'orange'" :size="20"/><div>{{a.title}}<small>{{a.device}} · {{a.time}}</small></div>
     <span class="tag push">{{statusSteps[a.step]}}</span><ChevronRight :size="15"/>
    </button>
    <div class="empty" v-if="!(filter?pending:alarms).length">暂无模拟事件</div>
  </template>
  <template v-if="modal==='alarm'&&alarm">
   <div class="flex"><h3>{{alarm.title}}</h3><span class="tag orange">{{alarm.level}}</span><span class="push muted">模拟事件 · {{alarm.time}}</span></div>
   <p>{{alarm.detail}}</p>
   <button class="more cyan" @click="inspect(alarm.id)"><Cpu :size="15"/>{{alarm.device}} · {{alarm.id}}<ChevronRight :size="14"/></button>
   <Trend arc v-if="alarm.id==='CB01'"/>
   <Inspection v-if="alarm.id==='PV03'" style="margin-top:16px"/>
   <Trend v-if="alarm.id==='INV02'||alarm.id==='TR01'" style="margin-top:16px"/>
   <div class="workflow">
     <div class="flex between"><h3>模拟工单</h3><span class="muted">{{alarm.number}}</span></div>
     <div class="steps flex between"><div v-for="(s,i) in statusSteps" :key="s" :class="{done:i<=alarm.step}"><span><Check :size="14" v-if="i<alarm.step"/><template v-else>{{i+1}}</template></span>{{s}}</div></div>
     <p class="muted">仅在本机演示状态变化，不会向现场派单或下发设备指令。</p>
   </div>
   <div class="flex end"><button class="btn" @click="modal='alarms'">全部告警</button><button v-if="!isView&&alarm.step<3" class="btn primary" @click="advance(alarm)">{{['模拟派单','提交验收','验收并关闭'][alarm.step]}}<ArrowRight/></button></div>
  </template>
  <template v-if="modal==='metrics'">
   <div class="flex between"><h3>{{fmt(power)}} kW</h3><b class="cyan">{{fmt(energy)}} kWh</b></div>
   <p>优先汇总{{pv?'并网柜':'进线柜'}}已绑定的标准功率与电量测点。所有趋势均为依据模拟快照构造的示意序列。</p>
   <Trend/>
   <div class="flex wrap"><button class="btn slim" v-for="d in sources" :key="d.id" @click="inspect(d.id)"><Radio/>{{d.name}}</button></div>
  </template>
  <template v-if="modal==='help'">
    <p>按顺序演示输入、生成、运行和检查。两套场景均使用模拟运行数据，场景插画用于示意，实际设备数量和连接以拓扑为准。</p>
    <button v-for="([title,body,to],i) in steps" :key="i" class="alarm-item" @click="navigate(to)"><span class="symbol">{{i+1}}</span><div>{{title}}<p class="muted">{{body}}</p></div><ChevronRight :size="17"/></button>
  </template>
 </div>
 </div>
</dialog>
</template>
<style scoped>
dialog{background:transparent;border-radius:16px;border:0;padding:0;max-height:86dvh;max-width:94vw;width:565px;color:var(--fg);overscroll-behavior:contain}
dialog[open]{animation:pop .23s ease-out}
@keyframes pop{from{transform:translateY(14px);opacity:.4}}
dialog::backdrop{background:#020916b8;backdrop-filter:blur(5px)}
.modal-panel{border:1px solid #304963;border-radius:15px;background:linear-gradient(130deg,#101f34,#0a1626);overflow-wrap:anywhere}
.panel-head{position:sticky;top:0;background:#102037;border-bottom:1px solid var(--edge);z-index:2;border-radius:15px 15px 0 0}
.body{padding:var(--pad)}
.body p{margin:8px 0 14px;font-size:13px}
.end{justify-content:flex-end;margin-top:20px}.end a:hover{text-decoration:none}
.symbol{width:42px;height:42px;flex:none;display:grid;place-items:center;color:#4de4fb;background:#13374d;border-radius:10px;font:600 17px var(--digits)}
.alarm-item p,.flex p{margin:4px 0}
.reading{padding:15px 0;border-bottom:1px solid var(--edge)}
.reading b{font:600 19px var(--digits);white-space:nowrap}.reading small{font-size:12px;color:var(--dim)}
.tabs{width:fit-content;margin:16px 0 12px}
.workflow{background:#071425;border:1px solid var(--edge);border-radius:12px;padding:16px;margin-top:20px}
.steps{margin:20px 0;font-size:13px;color:var(--dim)}
.steps div{text-align:center}.steps span{display:grid;place-items:center;margin:0 auto 7px;width:25px;height:25px;border:1px solid currentColor;border-radius:50%}
.done{color:var(--green)}.trend{height:243px;margin:16px 0}
</style>
