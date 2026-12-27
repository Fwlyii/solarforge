<script setup>
import { computed,ref,onBeforeUnmount,onMounted } from 'vue'
import {Box,Workflow,Expand,Shrink,Layers, Zap, SolarPanel, Cpu, UtilityPole, Bolt, Cable, MapPin, MousePointer2, Radio, ScanLine} from 'lucide-vue-next'
import { config, pv, run, inspect, groups, boundCount } from './runtime'
import TopologyGraph from './TopologyGraph.vue'
import { art } from './art'

const graph=ref(false),expanded=ref(false),labels=ref(true)
const markers=computed(()=>{
 const layout=pv.value?[
  ['光伏阵列',20,38,SolarPanel],['逆变器',54,46,Cpu],['升压变压器',73,43,Zap],['汇流箱',35,70,Cable]
 ]:[['进线柜',14,52,UtilityPole],['变压器',41,49,Zap],['母线',58,32,Cable],['出线柜',79,50,Bolt]]
 return layout.map(([type,x,y,icon])=>({type,x,y,icon,items:groups.value.find(g=>g.type===type)?.items})).filter(g=>g.items?.length)
})
function esc(e){if(e.key==='Escape')expanded.value=false}
onMounted(()=>document.addEventListener('keydown',esc))
onBeforeUnmount(()=>document.removeEventListener('keydown',esc))
</script>
<template>
<section class="panel scene" :class="{expanded}">
 <div class="panel-head">
  <h2>{{pv?'电站全景':'配电房全景'}}</h2>
  <div class="flex">
   <div class="seg">
    <button :class="{on:!graph}" @click="graph=false"><Box :size="15"/>场景视图</button>
    <button :class="{on:graph}" @click="graph=true"><Workflow :size="15"/>拓扑视图</button>
   </div>
   <button class="icon" :title="expanded?'收起场景':'放大场景'" @click="expanded=!expanded"><Shrink v-if="expanded"/><Expand v-else/></button>
  </div>
 </div>
 <div class="stage" v-if="!graph">
  <div class="picture" :key="config.scene">
   <img :src="art[config.scene]" :alt="config.name+'场景示意图'" draggable="false"/>
   <svg class="wires" viewBox="0 0 1881 836">
    <g v-if="pv">
     <path d="M467 260 755 364 806 360 1100 462 1203 443 1228 419 1344 389"/>
     <path d="M666 557 675 542 721 538 884 482 937 481 984 472 1020 490 1074 497 1143 536 1195 542 1242 545 1223 515 1285 495 1230 450"/>
     <path d="M718 253 865 333 888 347 874 363 930 391M1030 295 1079 322 1227 403 1301 382"/>
    </g>
    <g v-else>
     <path d="M122 329 162 323 210 318 359 306 528 282 708 271 973 241 1186 220 1276 214 1324 226"/>
     <path d="M499 513 533 560 518 595 578 627 692 614 988 584 1086 600 1387 563 1435 524"/>
    </g>
   </svg>
   <i class="particle" v-for="i in 22" :key="i" :style="{left:(i*39.8%95+2)+'%',top:(i*132.5%77+10)+'%',animationDelay:(-i*.7)+'s'}"></i>
   <template v-if="labels">
    <button class="pin" v-for="m in markers" :key="m.type" :style="{left:m.x+'%',top:m.y+'%'}" @click="inspect(m.items[0].id)" :title="'查看'+m.items[0].name">
      <span><component :is="m.icon" :size="14"/>{{m.type}}<b v-if="m.items.length>1">×{{m.items.length}}</b></span><i></i>
    </button>
   </template>
  </div>
  <div class="scene-corner"><span class="status-dot"></span>{{config.devices.length}} 台设备<span class="sep"></span>{{boundCount}} 个已绑定测点</div>
  <button class="icon layers" title="切换设备标记" :class="{cyan:labels}" @click="labels=!labels"><Layers :size="17"/></button>
 </div>
 <div v-else class="graph"><TopologyGraph :config="config" :running="run" compact @select="inspect"/></div>
</section>
</template>
<style scoped>
.scene{position:relative;overflow:hidden;display:flex;flex-direction:column;isolation:isolate;background:linear-gradient(175deg,#0d1c31,#041225 40%,#041225 75%,#09172a)}
.scene.expanded{position:fixed;inset:3vh 3vw;height:94vh;z-index:10;box-shadow:0 0 0 100vmax #020712da}
.stage,.graph{min-height:0;flex:1;position:relative}
.stage{display:grid;place-items:center;container-type:size}
.picture{position:absolute;width:min(100%,233cqh);aspect-ratio:2.25;max-width:100%;top:48%;left:50%;transform:translate(-50%,-50%);animation:surface .7s ease-out}
@keyframes surface{from{opacity:.2;transform:translate(-50%,-46%) scale(.96)}}
.picture img,.wires{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.picture img{mask-image:linear-gradient(180deg,transparent,#000 12%,#000 94%,transparent),linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent);mask-composite:intersect}
.wires path{fill:none;stroke:#c6ffff;stroke-width:3;stroke-dasharray:9 260;stroke-linecap:round;filter:drop-shadow(0 0 5px cyan);animation:send 3s linear infinite}
.wires path:nth-child(2){animation-duration:4.5s;stroke-dasharray:10 380}
@keyframes send{to{stroke-dashoffset:-538}}
.pin{position:absolute;display:flex;flex-direction:column;align-items:center;color:#d5f7ff;transform:translate(-50%,-100%);font-size:12px;z-index:1;filter:drop-shadow(0 2px 5px #001026a6);--line:clamp(18px,4cqw,54px)}
.pin span{display:flex;align-items:center;white-space:nowrap;gap:6px;line-height:1;background:linear-gradient(110deg,#073356f5,#061d35e8);border:1px solid #55deff94;border-radius:6px;padding:7px 10px;box-shadow:inset 0 0 10px #25dfff16,0 0 16px #00cfff1a;transition:.24s}
.pin svg,.pin b{color:#53f1ff}
.pin b{font:600 12px var(--digits)}
.pin:after{content:'';background:linear-gradient(#39caff,#93ffff);height:var(--line);width:1px}
.pin i,.pin i:before,.pin i:after{position:absolute;bottom:0;border:1px solid #5cfbff;border-radius:50%;width:7px;height:7px;background:#efffff;box-shadow:0 0 6px #1ddfff,0 0 10px #00d5ff}
.pin i:before,.pin i:after{content:'';inset:-1px;background:transparent;animation:pulse 2.8s ease-out infinite}
.pin i:after{animation-delay:-1.4s}
.pin:hover{z-index:2}.pin:hover span,.pin:focus-visible span{transform:translateY(-3px);background:#115378;border-color:#63f9ff}
@keyframes pulse{to{transform:scale(3.8);opacity:0}}
.particle{position:absolute;border-radius:50%;width:2px;height:2px;background:#adfaff;box-shadow:0 0 5px #08defc;animation:float 6s linear infinite;pointer-events:none}
@keyframes float{0%,100%{opacity:0}55%{opacity:.85}100%{transform:translate(-4px,-54px)}}
.scene-corner,.layers{position:absolute;bottom:13px;background:#08182bd4;border:1px solid #293e54;color:#b4cce1;z-index:1;border-radius:7px;display:flex;align-items:center}
.scene-corner{left:var(--pad);font-size:12px;gap:9px;padding:7px 11px}
.sep{width:1px;height:12px;background:#41546a}
.layers{right:var(--pad)}
@media(max-width:640px){.pin span{padding:5px 6px;font-size:10px;gap:3px}.pin span svg{display:none}.pin b{font-size:10px}.pin{--line:16px}.scene-corner{font-size:10px;padding:5px 8px;bottom:9px}.layers{bottom:7px;width:28px;height:28px}.panel-head>.flex{gap:4px}.picture{top:45%}}
</style>
