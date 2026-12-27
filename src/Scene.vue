<script setup>
import { computed, ref, onBeforeUnmount, onMounted, watch, useId } from 'vue'
import { Box, Workflow, Expand, Shrink, Layers, Zap, SolarPanel, Cpu, UtilityPole, Cable, CircuitBoard, ChevronRight } from 'lucide-vue-next'
import { config, pv, run, inspect, point, reading, fmt, issues, locate, isView, modal } from './runtime'
import SolarModel from './SolarModel.vue'
import TopologyGraph from './TopologyGraph.vue'
import { art } from './art'
import { projectScene } from './sceneLayout'

const props=defineProps({graph:Boolean})
const emit=defineEmits(['mode'])
const expanded=ref(false), labels=ref(true), hover=ref(''), scene=ref(null), focus=ref(''), id=useId()
const symbols={'光伏阵列':SolarPanel,'逆变器':Cpu,'汇流箱':Cable,'升压变压器':CircuitBoard,'并网柜':UtilityPole,'变压器':Zap,'母线':Cable,'进线柜':UtilityPole,'出线柜':CircuitBoard}
const model=computed(()=>projectScene(config.value,issues.value))
const showGraph=computed(()=>props.graph||model.value.useGraph)
defineExpose({autoGraph:computed(()=>model.value.useGraph)})
const failed=ref(false), revision=ref(0)
const use3D=computed(()=>pv.value&&!failed.value&&!model.value.useGraph)
watch(config,()=>{revision.value++;hover.value='';focus.value=''})
const active=computed(()=>hover.value||focus.value)
const related=computed(()=>{
 const ids=new Set([active.value])
 for(const e of model.value.links){
  if(e.from===active.value) ids.add(e.to)
  if(e.to===active.value) ids.add(e.from)
 }
 return ids
})
function choose(item){return item.group.find(d=>d.id===active.value)||item.group[0]}
function read(item){
 const n=choose(item), specific=n.id===active.value
 const group=specific?[n]:item.group
 const candidates=[['并网柜','进线柜'].includes(n.type)?'voltage':'power','power','temperature','current','load','voltage']
 for(const k of candidates){
  const points=group.map(d=>point(d.id,k))
  if(points.some(p=>!p||p.unit!==points[0].unit)) continue
  const sum=points.reduce((s,p)=>s+reading(p),0)
  return fmt(k==='power'?sum:sum/points.length,1)+' '+points[0].unit
 }
 return '暂无读数'
}
function open(d){focus.value=d.id;inspect(d.id)}
function clear(){focus.value='';hover.value=''}
function esc(e){if(e.key==='Escape'&&!modal.value){expanded.value=false;clear()}}
watch(showGraph,()=>{hover.value=''})
let anim
function aim(e){
 if(e.pointerType!=='mouse'||!run.value||matchMedia('(prefers-reduced-motion:reduce)').matches)return
 const {currentTarget:el,clientX:x,clientY:y}=e
 cancelAnimationFrame(anim)
 anim=requestAnimationFrame(()=>{
  const b=el.getBoundingClientRect()
  el.style.setProperty('--mx',String((x-b.x)/b.width-.5))
  el.style.setProperty('--my',String((y-b.y)/b.height-.5))
 })
}
function reset(e){cancelAnimationFrame(anim);e.currentTarget.style.cssText='';hover.value=''}
function tagPoint(item){const n=choose(item);return [n.x,120+n.y]}
function leader(item){
 const [x,y]=tagPoint(item), [tx,ty]=item.tag
 const start=ty<50?ty*5.5+66:ty*5.5+4
 return 'M'+tx*10+' '+start+' L'+tx*10+' '+(start*.7+y*.3)+' L'+x+' '+y
}
onMounted(()=>document.addEventListener('keydown',esc))
onBeforeUnmount(()=>{document.removeEventListener('keydown',esc);cancelAnimationFrame(anim)})
</script>
<template>
<section ref="scene" class="twin" :class="{expanded,'as-graph':showGraph,'auto-graph':model.useGraph}" :aria-label="pv?'电站全景':'配电房全景'">
 <SolarModel v-if="use3D" v-show="!showGraph" :key="revision" :model="model" :labels="labels" :expanded="expanded" :active="active"
   @hover="hover=$event" @select="focus=$event" @failed="failed=true">
   <template #default="{item}">
    <component :is="symbols[item.type]" :size="26" stroke-width="1.65"/>
    <span><b>{{choose(item).id===active?choose(item).name:item.type}}<small v-if="item.group.length>1&&choose(item).id!==active"> × {{item.group.length}}</small></b>
    <strong>{{read(item)}}</strong></span>
   </template>
 </SolarModel>
 <Transition name="shift" mode="out-in">
  <div class="terrain" v-if="!showGraph&&!use3D" @pointermove="aim" @pointerleave="reset" @click.self="clear">
   <div class="halo"><i class="orbit"></i><i></i></div>
   <div class="spatial">
    <img class="island" :src="pv?art.pvTwin:art.roomTwin" :alt="config.name+'分层场景示意'" draggable="false"/>
    <div class="glint" :style="{'--cut':'url('+(pv?art.pvTwin:art.roomTwin)+')'}"></div>
    <svg class="conduits" viewBox="0 0 1000 550" preserveAspectRatio="none" aria-hidden="true">
      <defs>
       <marker :id="id+'dir'" markerUnits="userSpaceOnUse" refX="3" refY="3" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 6 3 0 6Z" fill="#d4ffff"/></marker>
       <linearGradient :id="id+'lead'" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#65dcff"/><stop offset="1" stop-color="#efffff"/></linearGradient>
      </defs>
      <g transform="translate(0,120)">
       <g v-for="l in model.links" :key="l.key" class="physical-edge" :class="{fault:l.fault,connected:l.from===active||l.to===active,quiet:active&&l.from!==active&&l.to!==active}" :data-from="l.from" :data-to="l.to">
        <path :d="l.path" class="wire-under"/>
        <path :d="l.path" class="wire-core" :marker-mid="'url(#'+id+'dir)'"/>
        <path :d="l.path" class="flow-current" pathLength="100" :style="{animationDelay:-l.key*.29+'s'}"/>
       </g>
      </g>
      <g v-if="labels">
       <g v-for="item in model.labels" :key="item.type" class="leader">
        <path :d="leader(item)" fill="none" stroke="#00d5ff" stroke-width="4.5" opacity=".55"/>
        <path :d="leader(item)" fill="none" :stroke="'url(#'+id+'lead)'" stroke-width="1.7"/>
        <path :d="leader(item)" pathLength="100" stroke="#fff" stroke-width="2.5" class="flow-current" fill="none"/>
        <ellipse :cx="tagPoint(item)[0]" :cy="tagPoint(item)[1]" rx="12" ry="4.8" stroke="#69ffff" stroke-width="1.6" fill="#00faff80"/>
       </g>
      </g>
    </svg>
    <button v-for="n in model.nodes" :key="n.id" class="site-node" :style="{left:n.x/10+'%',top:(n.y+120)/5.5+'%'}" :class="{alert:n.fault,picked:n.id===active,near:active&&related.has(n.id)}" :title="n.name+' · '+n.id" :aria-label="n.name" :data-site="n.id" @pointerenter="hover=n.id" @pointerleave="hover=''" @focus="hover=n.id" @blur="hover=''" @click="open(n)"><i class="radiate"></i></button>
    <TransitionGroup name="pins">
    <button v-for="item in (labels?model.labels:[])" :key="item.type" class="pin" :class="{picked:item.group.some(d=>d.id===active),fault:item.group.some(d=>d.fault),low:item.tag[1]>50}" :style="{left:item.tag[0]+'%',top:item.tag[1]+'%'}" :title="'查看 '+choose(item).name" @pointerenter="hover=choose(item).id" @pointerleave="hover=''" @click="open(choose(item))">
      <component :is="symbols[item.type]" :size="26" stroke-width="1.65"/>
      <span><b>{{choose(item).id===active?choose(item).name:item.type}}<small v-if="item.group.length>1&&choose(item).id!==active"> × {{item.group.length}}</small></b>
      <strong>{{read(item)}}</strong></span>
    </button>
    </TransitionGroup>
   </div>
  </div>
  <div v-else-if="showGraph" class="actual-graph">
   <TopologyGraph :config="config" :running="run" :selected-id="focus" compact @select="id=>{focus=id;inspect(id)}"/>
   <span v-if="model.useGraph" class="diagram-hint">按设备清单自动布局</span>
  </div>
 </Transition>
 <div v-if="failed&&pv&&!showGraph" class="fallback">三维视图不可用 · 平面示意 <button @click="failed=false">重试</button></div>
 <div class="scene-switch">
  <button v-if="!model.useGraph" class="icon" :title="showGraph?'场景视图':'拓扑视图'" @click="emit('mode',!showGraph)"><Box v-if="showGraph"/><Workflow v-else/></button>
  <button v-if="!showGraph" class="icon" title="切换设备标记" :class="{cyan:labels}" @click="labels=!labels"><Layers/></button>
  <button class="icon" :title="expanded?'收起场景':'放大场景'" @click="expanded=!expanded"><Shrink v-if="expanded"/><Expand v-else/></button>
 </div>
 <button v-if="issues.length&&!isView" class="problem" @click="locate(issues[0].target)">{{issues.length}} 项组态问题 <ChevronRight :size="13"/></button>
</section>
</template>
<style scoped>
.twin{position:relative;min-height:0;min-width:0;height:100%;isolation:isolate}
.twin.expanded{position:fixed;inset:4vh 3vw;height:92vh;z-index:25;box-shadow:0 0 0 100vmax #020e1ceb,0 0 0 1px #85daffad;background:radial-gradient(ellipse at 45% 45%,#1c5994,#041327 85%);border-radius:22px}
.terrain,.actual-graph{position:absolute;inset:0;container-type:size}
.actual-graph{border:1px solid #88d5ffd6;border-radius:14px;background:#03192edb;box-shadow:var(--depth);overflow:hidden;inset:8px 0}
.diagram-hint{position:absolute;bottom:12px;left:15px;font-size:12px;color:#aeddf6;pointer-events:none}
.spatial{position:absolute;left:50%;bottom:0;transform:translateX(-50%) translate3d(calc(var(--mx,0)*-7px),calc(var(--my,0)*-5px),0);width:min(101%,218cqh);height:min(100%,59cqw);transition:transform .48s var(--ease);pointer-events:none}
.island,.glint{position:absolute;width:100%;height:78.182%;inset:auto 0 0;pointer-events:none}
.island{filter:drop-shadow(0 14px 11px #000918ad) drop-shadow(0 0 8px #229cf760)}
.glint{mask:var(--cut) center/100% 100% no-repeat;overflow:hidden;mix-blend-mode:screen}
.glint:before{content:"";position:absolute;top:0;bottom:0;left:-15%;width:13%;background:linear-gradient(95deg,transparent,#6cefff69 46%,transparent 60%);transform:skew(-26deg);animation:scan 12s linear infinite}
@keyframes scan{0%,50%{translate:0}72%,100%{translate:1100%}}
.halo{position:absolute;inset:52% 2% 6%;pointer-events:none;transform:translate3d(calc(var(--mx,0)*5px),calc(var(--my,0)*4px),0);transition:transform .6s;filter:drop-shadow(0 0 6px #00d5ff);opacity:.89}
.halo i{position:absolute;inset:0;border:1px solid #36dafa77;border-radius:50%;box-shadow:0 0 13px #00d5ff55,inset 0 -3px 15px #00baff66}
.halo i:first-child{inset:5% -1%;border-color:#58efff;mask-image:linear-gradient(110deg,transparent,#fff 10%,transparent 26%,transparent 70%,#fff 88%,transparent);animation:glow 6s infinite alternate}
@keyframes glow{to{transform:scale(.95);opacity:.4}}
.conduits{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.physical-edge{fill:none;stroke:#1ceeff;transition:opacity .2s;opacity:.84}
.wire-under{stroke:#002848;opacity:.66;stroke-width:4}
.wire-core{stroke-width:1.5;opacity:.96}
.flow-current{stroke:#efffff;stroke-width:2.5;stroke-dasharray:4 46;stroke-linecap:round;animation:flow 2.6s linear infinite}
@keyframes flow{to{stroke-dashoffset:-100}}
.physical-edge.quiet{opacity:.17}
.physical-edge.connected{opacity:1;filter:drop-shadow(0 0 4px #05ffff)}
.connected .wire-core,.fault .wire-core{stroke-width:3}
.physical-edge.fault{stroke:var(--orange);opacity:1}
.leader{filter:drop-shadow(0 0 5px #00baff)}
.site-node{position:absolute;pointer-events:auto;width:23px;height:23px;transform:translate(-50%,-50%);display:grid;place-items:center;z-index:2;color:#13edff;transition:opacity .2s}
.site-node i{width:7px;height:7px;background:#fff;box-shadow:0 0 0 2px currentColor,0 0 10px 4px currentColor;border-radius:100%}
.site-node i:before{content:"";position:absolute;inset:4px;border-radius:50%;border:1px solid currentColor;animation:pulse-pins 3s linear infinite;transform:scaleY(.55)}
@keyframes pulse-pins{0%{opacity:1;scale:.7}to{opacity:0;scale:2.4}}
.site-node.alert{color:var(--orange)}.site-node.picked,.site-node.near{color:var(--green);scale:1.13}
.pin{pointer-events:auto;position:absolute;display:flex;align-items:center;text-align:left;gap:clamp(6px,.6vw,12px);transform:translateX(-50%);padding:clamp(6px,.83vh,11px) clamp(10px,1vw,19px);min-width:min(17%,182px);max-width:27%;color:#f4fcff;white-space:nowrap;z-index:3;filter:drop-shadow(1px 4px 6px #001e479c) drop-shadow(0 0 6px #07bdff45);line-height:1.3;transition:translate .25s,filter .25s,opacity .25s;--hue:#30e6ff}
.pin:after,.pin:before{content:"";position:absolute;inset:0;z-index:-2;background:linear-gradient(132deg,white,#04c1ff 12%,#91feff 25%,#4186be 52%,#22eaff 77%,#c7ffff);clip-path:polygon(11px 0,calc(100% - 8px) 0,100% 8px,100% calc(100% - 10px),calc(100% - 10px) 100%,9px 100%,0 calc(100% - 9px),0 11px)}
.pin:after{inset:1.25px;background:linear-gradient(130deg,#52cefd6b,transparent 20%,#0e69a02b 70%,#31d8ff37),linear-gradient(177deg,#145280,#05223fee 65%,#05416a);z-index:-1;box-shadow:inset 0 -2px 6px #00dbff83,inset 0 2px 4px #d9faff60,inset 3px 0 1px #56ecff}
.pin{justify-content:center}
.pin.picked,.pin:hover{z-index:4;translate:0 -3px;filter:drop-shadow(0 0 12px #18dcffb8)}
.pin.fault:before{background:var(--orange)}.pin.fault{--hue:var(--orange)}
.pin svg{width:clamp(21px,1.9vw,36px);height:auto;color:var(--hue);stroke:#adfaff;filter:drop-shadow(0 0 4px #0ce3ff)}
.pin span{min-width:0}.pin b{font-size:clamp(13px,.94vw,18px);font-weight:650;display:block;text-overflow:ellipsis;overflow:hidden}
.pin small{font-size:.82em;color:#acdfff;font-family:var(--digits)}
.pin strong{font:600 clamp(12px,.88vw,17px)/1.3 var(--digits),sans-serif;color:#d0f7ff;display:block;margin-top:2px;overflow:hidden;text-overflow:ellipsis}
.pins-enter-active,.pins-leave-active,.shift-enter-active,.shift-leave-active{transition:opacity .2s,translate .25s}
.pins-enter-from,.pins-leave-to,.shift-enter-from,.shift-leave-to{opacity:0;translate:0 5px}
.fallback{position:absolute;bottom:4px;left:0;background:#041932e8;border-radius:6px;padding:6px 8px;font-size:11px}.fallback button{color:var(--cyan);margin-left:5px}
.scene-switch{position:absolute;right:0;bottom:1%;display:flex;align-items:center;padding:2px;border-radius:10px;border:1px solid #4388b69c;background:#032441b8;backdrop-filter:blur(10px);z-index:4}
.scene-switch .icon{height:27px;width:30px}
.scene-switch svg{width:16px}
.expanded .scene-switch{bottom:1%;right:0}.as-graph .scene-switch{top:16px;bottom:auto;right:10px}
.problem{position:absolute;left:50%;transform:translateX(-50%);bottom:38px;color:#ffca87;font-size:13px;padding:6px 10px;border:1px solid #ffa94970;background:#211e29db;border-radius:6px;z-index:4}
@media(max-width:1200px){.pin{padding:6px 10px;gap:6px}.pin b,.pin strong{font-size:12px}.pin svg{width:19px}}
@media(max-width:740px){.spatial{height:90%;width:100%;bottom:8%}.pin{padding:6px 9px;max-width:32%;min-width:21%;text-align:center}.pin b{font-size:11px}.pin svg{display:none}.pin strong{font-size:10px}.low{margin-top:3px}.site-node{width:16px;height:16px}.site-node i{height:5px;width:5px}.scene-switch{bottom:-2px}.scene-switch .icon{height:23px;width:25px}.scene-switch svg{width:14px}.pin:nth-of-type(odd),.pin:nth-of-type(even){rotate:none}.expanded .spatial{height:56cqw;bottom:35%}}
@media(max-width:425px){.pin{padding:5px 7px}.pin small{display:none}.pin strong{font-size:9px}.pin b{font-size:10px}.site-node{width:14px;height:14px}}
</style>
