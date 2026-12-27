<script setup>
import { computed,ref } from 'vue'
import { config,groups,inspect } from './runtime'
const palette=['#25dfff','#4987ff','#9370ff','#2bdcaa','#ffb960','#ed719f']
const hover=ref(-1)
const parts=computed(()=>{
 let progress=0
 return groups.value.map(({type,items},i)=>{
  const count=items.length, rate=count/config.value.devices.length*100, offset=progress
  progress+=rate
  return {type,count,color:palette[i%palette.length],offset,rate,items}
 })
})
</script>
<template>
<section class="panel dist">
 <div class="panel-head"><h2>设备分布</h2><span class="muted">{{groups.length}} 种类型</span></div>
 <div class="dist-body" v-if="parts.length">
  <div class="donut">
   <svg viewBox="0 0 160 160">
    <circle cx="80" cy="80" r="76" fill="none" stroke="#3e536a" stroke-dasharray="1.1 4.88" stroke-width="3"/>
    <circle v-for="(p,i) in parts" :key="p.type" pathLength="100" cx="80" cy="80" r="61" :stroke="p.color" :stroke-width="hover===i?18:13" :opacity="hover===-1||hover===i?1:.32" :stroke-dasharray="Math.max(p.rate*.72,p.rate-1.2)+' 100'" :stroke-dashoffset="-p.offset" fill="none" @pointerenter="hover=i" @pointerleave="hover=-1"/>
   </svg>
   <div><b>{{parts[hover]?.count??config.devices.length}}</b><small>{{parts[hover]?.type??'设备总数'}}</small></div>
  </div>
  <div class="legend">
    <button v-for="(p,i) in parts" :key="p.type" @pointerenter="hover=i" @pointerleave="hover=-1" @click="inspect(p.items[0].id)">
      <i :style="{background:p.color}"></i><span>{{p.type}}</span><b>{{p.count}} 台</b><em>{{p.rate.toFixed(1)}}%</em>
    </button>
  </div>
 </div>
 <div v-else class="empty">未配置设备</div>
</section>
</template>
<style scoped>
.dist{display:flex;flex-direction:column;min-height:204px}
.dist-body{display:flex;align-items:center;gap:7%;padding:0 calc(var(--pad) * 1.25) 16px;flex:1;min-height:0;justify-content:space-around}
.donut{position:relative;width:39%;max-width:184px;height:100%;display:grid;place-items:center}
.donut svg{position:absolute;height:100%;max-width:100%;width:100%;transform:rotate(-90deg);overflow:visible;filter:drop-shadow(0 1px 6px #17ceff1e)}
.donut circle{transition:all .3s}.donut div{text-align:center;pointer-events:none;z-index:1}
.donut b{font:700 clamp(23px,2.2vw,34px) var(--digits)}
.donut small{display:block;font-size:12px;color:var(--dim);max-width:88px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.legend{flex:1;max-height:100%;overflow:auto;min-width:0}
.legend button{display:grid;grid-template-columns:8px 1fr 38px 49px;gap:8px;align-items:center;width:100%;color:#c7d5e6;font-size:13px;min-height:26px;height:clamp(26px,3.2vh,36px);text-align:left}
.legend button:hover{color:white;background:#23416257}
.legend i{width:8px;height:8px;border-radius:2px}
.legend span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.legend b,.legend em{text-align:right;font:500 13px var(--digits),sans-serif;color:#edf5ff}.legend em{color:var(--dim)}
@media(max-width:1250px){.dist-body{gap:4%;padding:0 16px 14px}.legend button{font-size:12px;gap:5px}}
</style>
