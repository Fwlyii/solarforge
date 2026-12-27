<script setup>
import { computed, ref } from 'vue'
import { Zap, BatteryCharging, Cpu, TriangleAlert, ChevronRight, BellRing, CircleAlert, Drone, Sparkles, Layers, ShieldCheck, Activity, Workflow, Box, Folders, ChartNoAxesCombined, LayoutGrid, CircleCheck, Network } from 'lucide-vue-next'
import { config, pv, issues, modal, fmt, point, reading, inspect, power, energy, pending, openAlarm, tick, isView, navigate, boundCount } from './runtime'
import { art } from './art'
import Station from './Station.vue'
import Reading from './Reading.vue'
import QuickStudio from './QuickStudio.vue'
import Equipment from './Equipment.vue'
import Scene from './Scene.vue'
import Spark from './Spark.vue'
import Distribution from './Distribution.vue'
import Trend from './Trend.vue'
import Inspection from './Inspection.vue'
const has=w=>config.value.widgets.includes(w)
const graph=ref(false), scene=ref(null)
const autoGraph=computed(()=>!!scene.value?.autoGraph)
const columns=computed(()=>1+Number(has('trend')&&!isView)+Number(has('distribution'))+Number(has('alarms')))
const percent=computed(()=>config.value.points.length?100*boundCount.value/config.value.points.length:null)
const metrics=computed(()=>[
 [Zap,pv.value?'实时发电功率':'实时用电负荷',power.value,'kW','var(--cyan)','power'],
 [BatteryCharging,pv.value?'今日发电量':'今日用电量',energy.value,'kWh','var(--green)','energy'],
 [Cpu,'接入设备',config.value.devices.length,'台','var(--violet)','devices'],
 [TriangleAlert,'待处理告警',pending.value.length,'条','var(--orange)','alarms']
])
const shortcuts=[
 ['twin','数字孪生',Box],['graph','接线拓扑',Workflow],['compose','智能组态',Sparkles],
 ['devices','设备清单',LayoutGrid],['metrics','能效分析',ChartNoAxesCombined],
 ['check','运维诊断',ShieldCheck],['alarms','告警中心',BellRing],['projects','项目管理',Folders]
].filter(([key])=>!isView||!['compose','check','projects'].includes(key))
function action(key){
 if(key==='twin'||key==='graph') graph.value=key==='graph'
 else if(['check','compose','projects'].includes(key)) navigate(key)
 else handle(key)
}
function light(e){
 if(e.pointerType!=='mouse'||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const card=e.currentTarget, b=card.getBoundingClientRect()
 const x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height
 card.style.setProperty('--mx',x*100+'%')
 card.style.setProperty('--tilt','rotateY('+(x-.5)*5+'deg) rotateX('+(0.5-y)*5+'deg)')
}
const rows=computed(()=>config.value.devices.slice(0,5))
function handle(id){
 if(id==='devices'||id==='alarms')modal.value=id
 else modal.value='metrics'
}
function showVal(id,k){const p=point(id,k);return p?fmt(reading(p))+' '+p.unit:'—'}
</script>
<template>
<div class="dashboard">
 <div class="workbench">
  <aside class="panel rail" aria-label="工作台快捷入口">
   <div class="emitter"><img v-if="pv" :src="art.panel" alt=""/><Equipment v-else type="变压器"/></div>
   <div class="shortcuts">
    <button v-for="[id,label,icon] in shortcuts" :key="id" v-show="id!=='twin'||!autoGraph" :class="{chosen:(graph||autoGraph)?id==='graph':id==='twin'}" @click="action(id)">
     <component :is="icon"/> {{label}}
    </button>
   </div>
   <div class="crest"></div>
  </aside>
  <div class="main-deck">
   <div class="headline flex between">
    <h1><em>SolarForge</em>{{pv?'光伏电站':'配电房'}}数字孪生工作台</h1>
    <Station compact/>
   </div>
   <div class="stats">
    <button v-for="([icon,label,value,unit,color,id],i) in metrics" :key="id" class="panel metric" :style="{'--tone':color}" @click="handle(id)" @pointermove="light">
     <div class="emblem"><i></i><component :is="icon" :size="27" stroke-width="2.1"/></div>
     <div class="num"><div>{{label}}</div><b><Reading :value="value" :digits="i<2?1:0"/></b><small>{{unit}}</small></div>
     <Spark :type="i" :phase="tick"/>
    </button>
   </div>
   <Scene ref="scene" :graph="graph" @mode="graph=$event"/>
  </div>
  <QuickStudio/>
 </div>
 <div class="insights" :style="{'--columns':columns}">
  <Distribution v-if="has('distribution')"/>
  <Trend v-if="has('trend')&&!isView"/>
  <section class="panel diagnosis">
   <div class="panel-head"><h2><ShieldCheck/>运行诊断摘要</h2><button class="more" @click="isView?handle('devices'):navigate('check')">{{isView?'查看设备':'组态校验'}}<ChevronRight :size="14"/></button></div>
   <button class="health" :class="{fault:issues.length}" @click="isView?handle('devices'):navigate('check')">
    <div class="dial">
     <svg viewBox="0 0 112 112" fill="none">
       <circle cx="56" cy="56" r="49" stroke="#092639" stroke-width="9"/>
       <circle cx="56" cy="56" r="49" stroke="currentColor" class="arc" pathLength="100" :stroke-dasharray="(percent||0)+' 100'" stroke-width="7"/>
       <circle cx="56" cy="56" r="44" stroke="#dcffff8c" stroke-width=".9"/>
       <circle cx="56" cy="56" r="55" stroke="#9be9ff" stroke-width="1.4" stroke-dasharray="1 3"/>
     </svg>
     <div><ShieldCheck/><small>测点绑定率</small><b><Reading :value="percent" :digits="percent%1?1:0"/>{{percent===null?'':'%'}}</b></div>
    </div>
    <div class="health-detail">
     <span><Layers/>设备总数<b>{{config.devices.length}} 台</b></span>
     <span><Network/>拓扑连接<b>{{config.links.length}} 条</b></span>
     <span><Activity/>已绑测点<b>{{boundCount}} / {{config.points.length}}</b></span>
     <span><CircleAlert v-if="issues.length"/><CircleCheck v-else/>配置校验<b>{{issues.length?issues.length+' 项异常':'通过'}}</b></span>
    </div>
   </button>
  </section>
  <section class="panel alerts" v-if="has('alarms')">
   <div class="panel-head"><h2><BellRing/>实时告警<i v-if="pending.length">{{pending.length}}</i></h2><button class="more" @click="modal='alarms'">查看全部<ChevronRight :size="14"/></button></div>
   <div class="alerts-in">
    <button v-for="a in pending" :key="a.key" class="event" :class="{critical:a.level==='预警'}" @click="openAlarm(a)" :title="a.device+' · '+a.title">
     <TriangleAlert/><b>{{a.level}}</b><span>{{a.title}}</span><time>{{a.time}}</time>
    </button>
    <div class="empty" v-if="!pending.length">暂无待处理模拟告警</div>
   </div>
  </section>
 </div>
 <div class="addon" v-if="has('arc')||has('forecast')||has('inspection')">
  <Trend v-if="has('forecast')" forecast/>
  <Trend v-if="has('arc')" arc/>
  <section v-if="has('inspection')" class="panel inspect">
    <div class="panel-head"><h2>无人机巡检</h2><span class="tag">模拟巡检</span></div>
    <div v-if="pending.find(a=>a.id==='PV03')" style="padding:0 var(--pad)">
      <Inspection compact/>
      <button class="more cyan" @click="openAlarm(pending.find(a=>a.id==='PV03'))"><Drone :size="16"/>U-032 · PV03 疑似热斑<ChevronRight :size="14"/></button>
    </div>
    <div class="fly" v-else>
     <div><Drone :size="54" class="cyan"/><span>任务 U-032</span><small>按设备清单模拟扫描</small></div>
     <div class="scan-grid"><button v-for="(d,i) in config.devices.slice(0,24)" :key="i" :class="{hot:d.id==='PV03'}" @click="inspect(d.id)">{{d.id}}</button></div>
    </div>
  </section>
 </div>
  <section class="panel device-panel" v-if="has('devices')">
   <div class="panel-head"><h2><Activity/>设备监测</h2><button class="more" @click="modal='devices'">全部设备<ChevronRight :size="14"/></button></div>
   <div class="table-box">
   <table>
    <thead><tr><th>设备名称</th><th>设备编号</th><th>功率</th><th>温度</th><th>{{pv?'辐照度':'电压'}}</th><th>测点状态</th></tr></thead>
    <tbody>
     <tr v-for="(d,i) in rows" :key="i" @click="inspect(d.id)">
      <td><button class="flex"><Equipment :type="d.type"/>{{d.name}}</button></td>
      <td class="muted">{{d.id}}</td><td>{{showVal(d.id,'power')}}</td><td>{{showVal(d.id,'temperature')}}</td><td>{{showVal(d.id,pv?'irradiance':'voltage')}}</td>
      <td><span class="green" v-if="!issues.some(a=>a.target===d.id)"><i class="status-dot"></i> 已接入</span><span class="orange" v-else>待检查</span></td>
     </tr>
    </tbody>
   </table>
   <div class="empty" v-if="!rows.length">未配置设备</div>
   </div>
  </section>
</div>
</template>
<style scoped>
.dashboard{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:var(--gap);padding-top:clamp(19px,2.46vh,32px)}
.workbench{display:grid;grid-template-columns:clamp(127px,9.55vw,200px) minmax(0,1fr) clamp(335px,27.25vw,585px);grid-template-rows:clamp(468px,62vh,816px);gap:var(--gap)}
.main-deck{min-width:0;min-height:0;display:grid;grid-template-rows:auto auto minmax(0,1fr)}
.headline{height:clamp(50px,6.6vh,90px);padding:0 .38vw .95vh}
.headline h1{display:flex;gap:1.1vw;align-items:center;font-size:clamp(17px,1.33vw,28px);text-shadow:0 2px 7px #031837;letter-spacing:.055em}
.headline em{font:italic 700 clamp(23px,1.92vw,40px) var(--digits);transform:skew(-8deg);background:linear-gradient(#fff 18%,#81eaff 52%,#269dff 84%);background-clip:text;color:transparent;text-shadow:none;filter:drop-shadow(0 2px 4px #002947);letter-spacing:-.03em;padding-right:.06em}
.rail{display:flex;flex-direction:column;position:relative;min-height:0;align-items:stretch;isolation:isolate;background:linear-gradient(105deg,#43aaff45,#0b41735c 8%,#0f3961b3 65%,#559bca66) padding-box,var(--plate) padding-box,var(--rim) border-box;box-shadow:var(--depth),inset 4px 0 8px #9fe1ff99,inset -3px 0 5px #88bfff44;border-radius:26px 18px 24px 18px}
.rail:before{border-radius:inherit}
.emitter{height:24%;position:relative;display:grid;place-items:center;flex:none;background:radial-gradient(ellipse at 50% 60%,#0f7cf585,transparent 67%)}
.emitter img{width:100%;height:100%;position:absolute;object-fit:contain;filter:drop-shadow(0 0 11px #0abbff6b);animation:levitate 5s ease-in-out infinite alternate}
.emitter .equipment{position:absolute;width:80%;max-width:14vh;animation:levitate 5s ease-in-out infinite alternate}
@keyframes levitate{from{transform:translateY(-3%)}to{transform:translateY(2%)}}
.shortcuts{display:flex;flex-direction:column;flex:1;min-height:0;margin:0 6px clamp(34px,5.55vh,66px)}
.shortcuts button{display:flex;align-items:center;justify-content:center;gap:.83em;font-size:clamp(13px,.9vw,18px);font-weight:550;letter-spacing:.04em;white-space:nowrap;flex:1;position:relative;border:1px solid transparent;text-shadow:0 2px 5px #041c3d;border-radius:10px}
.shortcuts button:not(.chosen):after{content:"";position:absolute;left:6%;right:6%;height:1px;bottom:-1px;background:linear-gradient(90deg,transparent,#6bb2e963,transparent)}
.shortcuts button:not(.chosen):hover{background:#0d7bea33;color:var(--cyan)}
.shortcuts .chosen{margin:0 -9px;z-index:2}
.shortcuts svg{width:1.37em;height:1.37em;filter:drop-shadow(0 1px 4px #091932)}
.shortcuts .chosen svg{color:#adffff;fill:#168cff;filter:drop-shadow(0 1px 5px #1acaff)}
.crest{position:absolute;left:-3%;bottom:0;width:104%;height:7%;border-radius:100% 4% 22px 2%;background:linear-gradient(155deg,#073987 7%,#82e5ff 35%,#e3ffff 38%,#288caf87 41%,#326eafd1 68%,#bbecff 98%);border-top:2px solid #68f4ff;transform:skewY(-7deg);box-shadow:0 -3px 9px #027aff,0 5px 9px #04162b91;pointer-events:none}
.stats{display:grid;gap:clamp(7px,.65vw,13px);grid-template-columns:repeat(4,minmax(0,1fr))}
.metric{display:flex;position:relative;align-items:center;gap:clamp(8px,.85vw,18px);padding:0 6%;height:clamp(67px,8.7vh,115px);overflow:hidden;text-align:left;animation:rise-in .4s var(--ease) backwards}
.metric:nth-child(2){animation-delay:.06s}.metric:nth-child(3){animation-delay:.12s}.metric:nth-child(4){animation-delay:.18s}
.metric:hover{transform:perspective(900px) translateY(-3px) var(--tilt,rotateX(0deg));border-color:var(--tone)}
.metric:before{background:radial-gradient(ellipse at var(--mx,12%) 0%,color-mix(in srgb,var(--tone) 20%,transparent),transparent 74%)}
.metric:after{background:linear-gradient(90deg,transparent,var(--tone),white,var(--tone),transparent);animation:travel 6s ease-in-out infinite alternate;max-width:50%}
@keyframes travel{from{transform:translateX(-12%)}to{transform:translateX(64%)}}
.metric>svg{color:var(--tone);position:absolute;right:5%;bottom:17%;height:33%;width:26%;mask-image:linear-gradient(to right,transparent,#000 25%);opacity:.9}
.metric:nth-child(-n+2)>svg{display:none}
.emblem{position:relative;display:grid;place-items:center;isolation:isolate;color:var(--tone);width:clamp(31px,2.65vw,58px);height:61%;flex:none}
.emblem:before,.emblem:after,.emblem i{content:'';position:absolute;width:72%;aspect-ratio:1;border-radius:22%;transform:scaleY(.56) rotate(-45deg);bottom:0;box-shadow:0 0 0 1.5px color-mix(in srgb,var(--tone) 42%,transparent);background:color-mix(in srgb,var(--tone) 12%,transparent);z-index:-1}
.emblem:before{bottom:-5px;opacity:.44}.emblem:after{bottom:5px;background:linear-gradient(to right top,color-mix(in srgb,var(--tone) 31%,transparent),transparent);box-shadow:0 0 0 1.5px color-mix(in srgb,var(--tone) 64%,transparent),inset 0 0 10px color-mix(in srgb,var(--tone) 25%,transparent)}
.emblem svg{margin-top:-15px;fill:color-mix(in srgb,var(--tone) 15%,transparent);filter:drop-shadow(0 0 9px color-mix(in srgb,var(--tone) 60%,transparent))}
.metric:first-child .emblem svg{fill:var(--tone)}
.emblem svg{width:73%;height:auto;max-height:68%}
.num{z-index:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.num div{font-size:clamp(12px,.87vw,17px);letter-spacing:.04em;color:#d8eeff;font-weight:550;margin-bottom:4px}
.num b{font-variant-numeric:tabular-nums;font:700 clamp(20px,1.6vw,34px)/1.1 var(--digits);letter-spacing:-.035em;text-shadow:0 1px 4px #08122a}
.num small{margin-left:.35em;font:600 clamp(11px,.86vw,17px) var(--digits),sans-serif;color:#deeeff}
.insights{display:grid;grid-template-columns:repeat(var(--columns),minmax(0,1fr));gap:var(--gap);grid-auto-rows:clamp(175px,22.7vh,284px);margin-bottom:clamp(29px,4.6vh,70px)}
.insights>.panel{min-height:0;animation:rise-in .55s .18s var(--ease) backwards;--pad:clamp(13px,1.05vw,22px)}
.insights>.panel:nth-child(2){animation-delay:.24s}.insights>.panel:nth-child(3){animation-delay:.3s}.insights>.panel:nth-child(4){animation-delay:.36s}
.insights :deep(.panel-head){height:clamp(43px,5.45vh,63px);padding-bottom:5px}
.insights :deep(.panel-head:after){bottom:3px}
.diagnosis,.alerts{display:flex;flex-direction:column}
.health,.alerts-in{flex:1;min-height:0;padding:5px var(--pad) 1.45vh}
.health{display:flex;align-items:center;justify-content:space-around;gap:4%;--status:var(--green)}
.health.fault{--status:var(--orange)}
.dial{position:relative;height:100%;width:43%;color:var(--status);background:radial-gradient(ellipse,#06beaf1f,transparent 64%)}
.dial>svg{width:100%;height:100%;transform:rotate(-90deg)}
.arc{filter:drop-shadow(0 0 3px currentColor);animation:charge 1.3s var(--ease) backwards;transition:stroke-dasharray .6s}
@keyframes charge{from{stroke-dasharray:0 100}}
.dial div{position:absolute;inset:0;display:grid;justify-items:center;align-content:center;gap:3px}
.dial div svg{height:clamp(18px,2.8vh,30px);width:auto;filter:drop-shadow(0 0 6px currentColor)}
.dial small{font-size:clamp(11px,.8vw,16px);color:white}
.dial b{color:white;font:700 clamp(19px,1.48vw,32px)/1.1 var(--digits)}
.health-detail{flex:1;display:grid;gap:clamp(7px,1.1vh,15px)}
.health-detail span{display:flex;gap:6px;align-items:center;white-space:nowrap;font-size:clamp(12px,.84vw,17px)}
.health-detail svg{width:1.18em;height:1.18em;color:var(--cyan)}
.health-detail b{margin-left:auto;font-weight:550}
.health-detail span:last-child :is(b,svg){color:var(--status)}
.alerts h2 i{font:600 12px/18px var(--digits);width:18px;background:#ff485a;border-radius:50%;text-align:center;box-shadow:0 0 9px #ff526260}
.alerts-in{display:grid;grid-template-rows:repeat(3,1fr);row-gap:clamp(5px,.78vh,9px)}
.event{display:flex;align-items:center;gap:clamp(7px,.7vw,17px);background:linear-gradient(119deg,#3182b247,#114370a6);border:1px solid #5998c49e;border-radius:8px;padding:0 3%;font-size:clamp(12px,.85vw,17px);--level:var(--orange);animation:rise-in .4s var(--ease)}
.event.critical{--level:var(--red);background:linear-gradient(119deg,#9e465452,#14487aa6 60%);border-color:#af78899c}
.event:hover{border-color:var(--level);transform:translateX(-2px)}
.event svg{width:1.34em;color:var(--level);fill:color-mix(in srgb,var(--level) 28%,transparent);filter:drop-shadow(0 0 5px color-mix(in srgb,var(--level) 50%,transparent))}
.event b{border-radius:5px;padding:2px .53em;white-space:nowrap;color:var(--level);background:color-mix(in srgb,var(--level) 17%,transparent);font-size:.92em}
.event span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.event time{margin-left:auto;font:500 .94em var(--digits);color:#d8edff}
.alerts-in .empty{grid-row:1/-1}
.device-panel .equipment{width:35px}
.table-box{padding:0 var(--pad) 12px}.device-panel .flex{gap:8px}
.addon{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr));grid-auto-rows:280px;gap:var(--gap)}
.fly{padding:0 var(--pad);display:flex;align-items:center;gap:20px}
.fly>div:first-child{display:grid;gap:10px;justify-items:center;font-size:14px}
.fly small{color:var(--dim)}.scan-grid{display:grid;grid-template-columns:repeat(4,1fr);flex:1;gap:3px;position:relative;overflow:hidden}
.scan-grid:before{content:'';position:absolute;height:2px;width:100%;background:var(--cyan);animation:scan 4s linear infinite;box-shadow:0 -3px 17px 2px var(--cyan);pointer-events:none}
.scan-grid button{width:100%;overflow:hidden;font-size:11px;padding:7px 2px;background:#184171;border:1px solid #286087;border-radius:3px}
.scan-grid .hot{background:radial-gradient(#d7874c,#73353b);border-color:#ffa455}
@keyframes scan{from{top:0}to{top:100%}}
@media(max-width:1350px){
 .headline h1{font-size:16px;gap:8px}.headline em{font-size:21px}
 .metric{padding:0 4%;gap:7px}.metric>svg{width:21%}.num b{font-size:19px}
 .health-detail span{font-size:11.5px;gap:4px}.health{gap:2%}
}
@media(min-width:1101px) and (max-width:1240px){
 .headline :deep(.weather){display:none}.metric .emblem{width:26px}.metric>svg{display:none}.num b{font-size:17px}
 .insights :deep(.panel-head h2){font-size:14px;gap:6px}.insights :deep(.more){font-size:12px;gap:1px}
 .insights>.panel{--pad:10px}.event{gap:6px}.event time{font-size:10px}
}
@media(max-width:1100px){
 .workbench{grid-template-columns:132px minmax(0,1fr);grid-template-rows:clamp(450px,57vw,600px) auto}
 .workbench :deep(.studio){grid-column:1/-1}
 .insights{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:220px;margin-bottom:2px}
 .insights :deep(.panel-head){height:51px}
 .health,.alerts-in{padding:6px 16px 16px}.health-detail{gap:11px}
 .headline{height:54px;padding-bottom:9px}
 .metric{height:72px}.crest{height:6%}
}
@media(max-width:830px){
 .headline em{display:none}.num b{font-size:17px}.metric>svg{display:none}
 .emblem{width:26px}.health-detail span{font-size:12px}
}
@media(max-width:745px){
 .workbench{display:flex;flex-direction:column}
 .rail{border-radius:9px}.emitter,.crest{display:none}.shortcuts{flex-direction:row;overflow:auto;margin:0;scrollbar-width:none}
 .shortcuts button{font-size:12px;gap:5px;height:38px;padding:0 12px}.shortcuts .chosen{margin:0}.shortcuts button:after{display:none}
 .main-deck{grid-template-rows:auto auto clamp(260px,60vw,420px)}
 .headline h1{font-size:17px}.headline{height:auto;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap}
 .insights{grid-template-columns:1fr;grid-auto-rows:222px}.health-detail{max-width:245px}
 .stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
 .metric{padding:0 8%;gap:12px}.num b{font-size:21px}.emblem{width:32px}
 .health,.alerts-in{padding:6px 5% 15px}.event{font-size:14px}
 .dashboard{padding-top:14px}.rail{order:0}
}
@media(max-width:535px){
 .headline{align-items:stretch;gap:8px}.headline h1{width:100%;justify-content:center;gap:8px;font-size:clamp(15px,4.4vw,22px)}
 .headline em{display:inline;font-size:1.23em}.headline :deep(.site-info){width:100%;justify-content:space-between}
 .metric{height:65px;padding:0 5%;gap:9px}.num b{font-size:20px}.emblem{width:30px}
}
@media(max-width:385px){.metric{padding:0 4%;gap:5px}.emblem{width:24px}.num b{font-size:18px}.num small{font-size:10px}.event{gap:7px;font-size:12px}.headline em{font-size:1.1em}}
</style>
