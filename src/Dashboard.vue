<script setup>
import { computed } from 'vue'
import { Zap, BatteryCharging, Cpu, TriangleAlert, ChevronRight, BellRing, CircleAlert, Drone, Sparkles, ScanLine, Cable, Activity, SolarPanel, Box } from 'lucide-vue-next'
import { config, pv, issues, modal, fmt, point, reading, inspect, power, energy, pending, openAlarm, tick, isView, navigate, boundCount } from './runtime'
import Scene from './Scene.vue'
import Spark from './Spark.vue'
import Distribution from './Distribution.vue'
import Trend from './Trend.vue'
import Inspection from './Inspection.vue'
const has=w=>config.value.widgets.includes(w)
const side=computed(()=>Number(has('trend'))+Number(has('distribution')))
const metrics=computed(()=>[
 [Zap,pv.value?'实时发电功率':'实时用电负荷',fmt(power.value),'kW','#25dbfa','power'],
 [BatteryCharging,pv.value?'今日发电量':'今日用电量',fmt(energy.value),'kWh','#32e4b0','energy'],
 [Cpu,'接入设备',config.value.devices.length,'台','#a78bfe','devices'],
 [TriangleAlert,'待处理告警',pending.value.length,'条','#ffb15b','alarms']
])
const rows=computed(()=>config.value.devices.slice(0,5))
function handle(id){
 if(id==='devices'||id==='alarms')modal.value=id
 else modal.value='metrics'
}
function showVal(id,k){const p=point(id,k);return p?fmt(reading(p))+' '+p.unit:'—'}
</script>
<template>
<div class="dashboard">
 <div class="stats">
  <button v-for="([icon,label,value,unit,color,id],i) in metrics" :key="id" class="panel metric" :style="{'--tone':color}" @click="handle(id)">
    <div class="emblem"><i></i><component :is="icon" :size="27" stroke-width="2.1"/></div>
    <div class="num"><div>{{label}}</div><b>{{value}}</b><small>{{unit}}</small></div>
    <Spark :type="i" :phase="tick"/>
  </button>
 </div>
 <button class="notice flex" v-if="issues.length&&!isView" @click="navigate('check')"><CircleAlert :size="18"/>组态中有 {{issues.length}} 项待检查，部分数据可能不可用<span class="push">查看校验</span><ChevronRight :size="15"/></button>
 <div class="top-grid" :class="{solo:!side}">
  <Scene :key="config.scene"/>
  <div class="aside-grid" v-if="side" :class="{double:side===2}">
    <Trend v-if="has('trend')"/>
    <Distribution v-if="has('distribution')"/>
  </div>
 </div>
 <div v-if="has('devices')||has('alarms')" class="lower-grid" :class="{solo:!has('devices')||!has('alarms')}">
  <section class="panel device-panel" v-if="has('devices')">
   <div class="panel-head"><h2>设备监测</h2><button class="more" @click="modal='devices'">全部设备<ChevronRight :size="14"/></button></div>
   <div class="table-box">
   <table>
    <thead><tr><th>设备名称</th><th>设备编号</th><th>功率</th><th>温度</th><th>{{pv?'辐照度':'电压'}}</th><th>测点状态</th></tr></thead>
    <tbody>
     <tr v-for="(d,i) in rows" :key="i" @click="inspect(d.id)">
      <td><button class="flex"><SolarPanel :size="16" class="cyan" v-if="d.type==='光伏阵列'"/><Box v-else :size="16" class="cyan"/>{{d.name}}</button></td>
      <td class="muted">{{d.id}}</td><td>{{showVal(d.id,'power')}}</td><td>{{showVal(d.id,'temperature')}}</td><td>{{showVal(d.id,pv?'irradiance':'voltage')}}</td>
      <td><span class="green" v-if="!issues.some(a=>a.target===d.id)"><i class="status-dot"></i> 已接入</span><span class="orange" v-else>待检查</span></td>
     </tr>
    </tbody>
   </table>
   <div class="empty" v-if="!rows.length">未配置设备</div>
   </div>
  </section>
  <section class="panel alerts" v-if="has('alarms')">
    <div class="panel-head"><h2>实时告警 <span v-if="pending.length">{{pending.length}}</span></h2><button class="more" @click="modal='alarms'">查看全部<ChevronRight :size="14"/></button></div>
    <div class="alerts-in">
    <button v-for="a in pending" :key="a.key" class="alarm-item" @click="openAlarm(a)">
      <span :class="a.level==='预警'?'red':'orange'" class="alarm-icon"><TriangleAlert v-if="a.level==='预警'"/><CircleAlert v-else/></span>
      <div>{{a.title}}<small>{{a.device}} · {{a.id}}</small></div>
      <time>{{a.time}}</time><ChevronRight :size="14" class="muted"/>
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
</div>
</template>
<style scoped>
.dashboard,.aside-grid{display:grid;gap:var(--gap);min-width:0}
.stats{display:grid;gap:var(--gap);grid-template-columns:repeat(4,minmax(0,1fr))}
.metric{display:flex;align-items:center;position:relative;gap:clamp(12px,1.25vw,24px);padding:0 var(--pad);height:clamp(96px,11.65vh,124px);overflow:hidden;text-align:left;background:radial-gradient(ellipse at 0% 10%,color-mix(in srgb,var(--tone) 8%,transparent),transparent 70%),linear-gradient(120deg,#0f1d32,#0b1729)}
.metric:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--tone) 46%,transparent)}
.metric>svg{color:var(--tone);min-width:0;max-width:28%;flex:1 1 0;height:42%;margin:18px 0 0 auto;mask-image:linear-gradient(to right,transparent,#000 18%);opacity:.9}
.emblem{position:relative;display:grid;place-items:center;isolation:isolate;color:var(--tone);width:clamp(40px,3.7vw,64px);height:56px;flex:none}
.emblem:before,.emblem:after,.emblem i{content:'';position:absolute;width:72%;aspect-ratio:1;border-radius:22%;transform:scaleY(.56) rotate(-45deg);bottom:0;box-shadow:0 0 0 1.5px color-mix(in srgb,var(--tone) 42%,transparent);background:color-mix(in srgb,var(--tone) 12%,transparent);z-index:-1}
.emblem:before{bottom:-5px;opacity:.44}.emblem:after{bottom:5px;background:linear-gradient(to right top,color-mix(in srgb,var(--tone) 31%,transparent),transparent);box-shadow:0 0 0 1.5px color-mix(in srgb,var(--tone) 64%,transparent),inset 0 0 10px color-mix(in srgb,var(--tone) 25%,transparent)}
.emblem svg{margin-top:-15px;fill:color-mix(in srgb,var(--tone) 15%,transparent);filter:drop-shadow(0 0 9px color-mix(in srgb,var(--tone) 60%,transparent))}
.metric:first-child .emblem svg{fill:var(--tone)}
.num{z-index:1;white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis}.num div{font-size:14px;color:#b4c5d9;margin-bottom:5px}
.num b{font:700 clamp(25px,2.08vw,38px)/1.12 var(--digits);letter-spacing:-.7px}
.num small{color:#91a5bf;font:500 13px var(--digits),sans-serif;margin-left:7px}
.top-grid,.lower-grid{display:grid;grid-template-columns:minmax(0,1.82fr) minmax(378px,1fr);gap:var(--gap)}
.top-grid{height:clamp(460px,min(36vw,56vh),610px);grid-template-rows:100%}
.aside-grid{grid-template-rows:100%}.aside-grid.double{grid-template-rows:1.13fr 1fr}
.solo{grid-template-columns:minmax(0,1fr)}
.table-box{padding:0 var(--pad) 12px}.device-panel .flex{gap:8px}
.alerts-in{padding:0 var(--pad) 12px}
.alerts h2 span{margin-left:2px;font:600 12px var(--digits);color:#ff838a;background:#ff6a7422;border-radius:5px;padding:1px 7px}
.addon{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr));grid-auto-rows:280px;gap:var(--gap)}
.fly{padding:0 var(--pad);display:flex;align-items:center;gap:20px}
.fly>div:first-child{display:grid;gap:10px;justify-items:center;font-size:14px}
.fly small{color:var(--dim)}.scan-grid{display:grid;grid-template-columns:repeat(4,1fr);flex:1;gap:3px;position:relative;overflow:hidden}
.scan-grid:before{content:'';position:absolute;height:2px;width:100%;background:var(--cyan);animation:scan 4s linear infinite;box-shadow:0 -3px 17px 2px var(--cyan);pointer-events:none}
.scan-grid button{width:100%;overflow:hidden;font-size:11px;padding:7px 2px;background:#184171;border:1px solid #286087;border-radius:3px}
.scan-grid .hot{background:radial-gradient(#d7874c,#73353b);border-color:#ffa455}
@keyframes scan{from{top:0}to{top:100%}}
@media(max-width:1270px){.metric>svg{width:20%;right:3%}.metric{padding:0 14px;gap:10px}}
@media(max-width:1130px){.metric>svg{display:none}.num b{font-size:24px}.metric{gap:13px}.top-grid,.lower-grid{grid-template-columns:minmax(0,1.6fr) minmax(350px,1fr)}.solo{grid-template-columns:minmax(0,1fr)}}
@media(max-width:960px){
.top-grid,.lower-grid{height:auto;grid-template-columns:100%;grid-template-rows:auto}.top-grid>:first-child{height:clamp(310px,55vw,500px)}
.aside-grid,.aside-grid.double{grid-template-columns:repeat(auto-fit,minmax(min(350px,100%),1fr));grid-template-rows:auto;grid-auto-rows:246px}
.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.metric{height:86px}.metric>svg{display:block;width:25%;right:6%}
}
@media(max-width:600px){.metric>svg{display:none}.metric{gap:6px;padding:0 10px;height:79px}.num b{font-size:21px}.num div{font-size:12px}.num small{font-size:10px;margin-left:4px}.emblem{width:29px;height:40px}.emblem svg{width:20px}.top-grid>:first-child{height:clamp(265px,64vw,340px)}}
@media(max-width:400px){.num b{font-size:19px}.metric{padding:0 7px;gap:5px}.emblem{width:25px}}
</style>
