<script setup>
import { computed, ref, useId } from 'vue'
import { ChartSpline } from 'lucide-vue-next'
import { power, pv, fmt, tick } from './runtime'

const props=defineProps({forecast:Boolean, arc:Boolean})
const range=ref(0), x=ref(-1), uid=useId()
const mode=computed(()=>props.forecast?3:props.arc?4:range.value)
const labels=computed(()=>[
 ['06:00','08:00','10:00','12:00','14:00','16:00','18:00'],
 ['-60分','-50','-40','-30','-20','-10','现在'],
 ['周一','周二','周三','周四','周五','周六','周日'],
 ['现在','+10','+20','+30','+40','+50','+60分'],
 ['0 ms','20','40','60','80','100','120']
][mode.value])
const data=computed(()=>{
 const v=power.value||0
 const daily=[.04,.07,.17,.24,.25,.32,.48,.54,.52,.61,.72,.77,.75,.83,.97,.93,1.02,1.04,1.09,1.02,1,.89,.85,.91,.86,.68,.62,.59,.46,.42,.30,.29,.2,.17,.07,.06,.02]
 const room=[.45,.43,.5,.68,.72,.64,.8,.92,.86,.94,.81,.82,.77,.8,.72,.84,.7,.88,.9,.82,1,.97,.91,.96,.87,.92,.88,.87,.96,1.04,1.1,.9,.92,.85,.78,.68,.66]
 const N=[36,60,6,12,216][mode.value]
 return Array.from({length:N+1},(_,i)=>{
  let real,base
  const angle=i+Math.floor(tick.value/2)
  switch(mode.value){
   case 0: real=(pv.value?daily:room)[i];base=pv.value?.045+1.11*Math.pow(Math.sin(Math.PI*i/N),1.45):.73-.24*Math.cos(Math.PI*i/12)+.18*i/N;break
   case 1: real=i===N?1:.94+Math.sin(angle/5)*.12+.075*Math.cos(angle*1.4)+.042*Math.sin(angle*3.7);base=1.06+.05*Math.cos(angle/9);break
   case 2: real=[.82,.77,1.04,.84,1.1,.93,1][i];base=[.9,.92,1.1,1.02,1.13,1.06,1.09][i];break
   case 3: real=1-.018*i-.08*Math.sin(i*.7);base=1.08-.018*i;break
   case 4: return {real:6*Math.sin(i/5.73)+Math.sin(i*1.36)*((i>95&&i<137)?3:.15)+.26*Math.sin(angle),base:0}
  }
  return {real:real*v,base:base*v}
 })
})
const ceiling=computed(()=>{
 if(props.arc) return 10
 const m=Math.max(1,...data.value.flatMap(d=>[d.real,d.base]))*1.02
 const unit=10**(Math.floor(Math.log10(m))-1)
 return Math.ceil(m/(4*unit))*4*unit
})
const Y=v=>100-100*(props.arc?(v+10)/20:v/ceiling.value)
function path(which){
 const p=data.value.map((d,i)=>[i*480/(data.value.length-1),Y(d[which])])
 return 'M'+p[0]+p.slice(1).map(([a,b],i)=>{const [c,d]=p[i],m=(a+c)/2;return ' C'+m+' '+d+' '+m+' '+b+' '+a+' '+b}).join('')
}
const actual=computed(()=>path('real')), baseline=computed(()=>path('base'))
const index=computed(()=>Math.round(Math.max(0,x.value)*(data.value.length-1)))
const timeLabel=computed(()=>{
 const minutes=360+Math.round(index.value*720/(data.value.length-1))
 return [Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0'),(index.value-60)+' min',labels.value[index.value], '+'+index.value*5+' min', Math.round(index.value/1.8)+' ms'][mode.value]
})
function hover(e){const b=e.currentTarget.getBoundingClientRect(); x.value=Math.min(1,Math.max(0,(e.clientX-b.left)/b.width))}
</script>
<template>
<section class="panel trend">
 <div class="panel-head">
  <h2><ChartSpline/>{{arc?'电弧检测':forecast?'功率预测':pv?'发电功率趋势':'用电负荷趋势'}}</h2>
  <div class="seg tiny" v-if="!forecast&&!arc"><button v-for="(r,i) in ['日内','实时','本周']" :key="i" :class="{on:range===i}" @click="range=i;x=-1">{{r}}</button></div>
  <span v-else class="tag">模拟{{arc?'波形':'推演'}}</span>
 </div>
 <div v-if="power==null && !arc" class="empty">请绑定以 kW 为单位的功率测点</div>
 <template v-else>
 <div class="chart-desc flex"><span class="muted">{{arc?'A':'kW'}}</span><span class="key">{{arc?'直流侧电流分量':forecast?'模拟预测':range===2?'日峰值':'实际功率'}}</span><span class="key base" v-if="!arc">正常基线</span></div>
 <div class="plot" @pointermove="hover" @pointerleave="x=-1">
   <div v-for="n in 5" :key="n" class="tick" :style="{top:(n-1)*25+'%'}"><span>{{+(ceiling*(1-(n-1)*(arc?.5:.25))).toPrecision(4)}}</span></div>
   <svg viewBox="0 0 480 100" preserveAspectRatio="none" aria-label="模拟运行曲线" :key="mode">
    <defs><linearGradient :id="uid" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#0be9fc" stop-opacity=".48"/><stop offset="1" stop-color="#00d5ff" stop-opacity="0"/></linearGradient></defs>
    <path :d="actual+' L480,100 L0,100 Z'" :fill="'url(#'+uid+')'" v-if="!arc"/>
    <path :d="baseline" stroke="#b49cff" stroke-width="1.8" stroke-dasharray="5 5" vector-effect="non-scaling-stroke" fill="none"/>
    <path class="trace" pathLength="1" :d="actual" stroke="#22e6fc" stroke-width="2.2" vector-effect="non-scaling-stroke" fill="none"/>
   </svg>
   <div class="axis flex"><span v-for="l in labels" :key="l">{{l}}</span></div>
   <div v-if="x>=0" class="cross-y" :style="{top:Y(data[index].real)+'%'}"></div>
   <div v-if="x>=0" class="cross" :style="{left:index*100/(data.length-1)+'%'}">
    <i :style="{top:Y(data[index].real)+'%'}"></i>
    <div class="tooltip" :class="{flipped:x>.53}">{{timeLabel}}<b class="cyan">{{fmt(data[index].real)}} {{arc?'A':'kW'}}</b><span v-if="!arc">基线 {{fmt(data[index].base)}}</span></div>
   </div>
 </div>
 </template>
</section>
</template>

<style scoped>
.trend{display:flex;flex-direction:column;min-height:212px}
.chart-desc{margin:0 var(--pad) 8px;font-size:12px;color:#d1e9ff;gap:12px;line-height:18px}
.chart-desc span:first-child{margin-right:auto}
.key:before{content:"";display:inline-block;width:16px;border-top:2px solid #22e6fc;vertical-align:middle;margin:0 7px 2px 0}
.base:before{border-color:#977aff;border-top-style:dashed}
.plot{position:relative;flex:1;margin:0 calc(var(--pad) + 9px) 31px calc(var(--pad) + 35px);min-height:50px;cursor:crosshair}
.plot svg{width:100%;height:100%;position:absolute;inset:0;overflow:visible}
.tick{position:absolute;width:100%;border-top:1px dashed #6db4d840}
.tick span,.axis{font:500 11px var(--digits);color:#abcee9}
.tick span{position:absolute;transform:translate(-100%,-55%);padding-right:11px}
.axis{position:absolute;bottom:-23px;left:-10px;right:-11px;justify-content:space-between}
.plot svg{animation:trace .78s var(--ease)}
.cross-y{position:absolute;left:0;right:0;border-top:1px dashed #a4dfff8c;pointer-events:none}
.trend{container-type:inline-size}
.trend .seg button{font-size:12px;padding:0 .56em}
@container (max-width:360px){.trend .seg button{font-size:11px;padding:0 5px}.trend .panel-head h2{font-size:14px;gap:5px;white-space:nowrap}.trend .seg{gap:1px}.axis{font-size:10px}.trend .panel-head{gap:4px}}
@container (max-width:303px){.trend .panel-head h2 svg{display:none}.trend .panel-head h2{font-size:13px;letter-spacing:0}.axis span:nth-child(even){display:none}}
.trace{filter:drop-shadow(0 1px 4px #00dbff83)}
@keyframes trace{from{clip-path:inset(-5% 100% -5% -2%)}to{clip-path:inset(-5% -2% -5% -2%)}}
.cross{pointer-events:none;position:absolute;height:100%;width:1px;background:#6ebcdb80}
.cross i{position:absolute;width:9px;aspect-ratio:1;border:2px solid #fff;background:#04cce1;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 10px #22e6fc}
.tooltip{position:absolute;top:0;left:10px;background:#09192df5;box-shadow:0 8px 28px #0005;border:1px solid #275061;border-radius:8px;white-space:nowrap;font-size:12px;padding:8px 14px;line-height:1.7;z-index:2}
.tooltip b{display:block}.flipped{left:auto;right:10px}
</style>
