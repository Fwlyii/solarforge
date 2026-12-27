<script setup>
import { ref, shallowRef, computed, watch, onMounted, onBeforeUnmount, useId } from 'vue'
import { Plus, Minus, Rotate3D, RotateCcw, LoaderCircle, Mouse } from 'lucide-vue-next'
import { clamp } from './plant/optics.js'
import { art } from './art'
import { config, inspect, modal, run } from './runtime'

const props=defineProps({model:Object, labels:Boolean, active:String, expanded:Boolean})
const emit=defineEmits(['hover','select','failed'])
const room=config.value.scene==='room'
const canvas=ref(null), frame=shallowRef(null), dragging=ref(false), pointer=ref(''), turning=ref(false)
const uid=useId(), pointers=new Map()
let plant, closed=false, hitFrame=0, turnFrame=0, lastTime, moved=false, start=null, watcher
const visible=ref(!document.hidden)
const zoom=computed(()=>frame.value?.view.zoom||1)
const hoverDevice=computed(()=>props.model.nodes.find(n=>n.id===pointer.value))
const showCaptions=computed(()=>props.labels && zoom.value<=1.19)
const ports=computed(()=>frame.value?.ports||new Map())
const nodes=computed(()=>props.model.nodes.filter(d=>ports.value.has(d.id)))
const arcs=computed(()=>props.model.links.flatMap(edge=>{
  const a=ports.value.get(edge.from),b=ports.value.get(edge.to)
  if(!a||!b)return []
  const route=frame.value.routes?.[edge.key]
  if(route?.length)return [{...edge,d:'M'+route.map(p=>p.join(',')).join(' L'),routed:true}]
  const [x,y]=a, [u,v]=b
  const lift=Math.min(24,Math.hypot(u-x,v-y)*.10)
  const d='M'+x+' '+y+' Q'+(3*x+u)/4+' '+((y*3+v)/4-lift)+' '+(x+u)/2+' '+((y+v)/2-lift)+' T'+u+' '+v
  return [{...edge,d}]
}))
const captions=computed(()=>{
  const f=frame.value
  if(!f||!showCaptions.value)return []
  const mobile=f.w<600, position=[]
  for(const top of [true,false]){
    const items=props.model.labels.filter(item=>room?top:(item.tag[1]<50)===top).map(item=>{
      const device=item.group.find(n=>n.id===props.active)||item.group[0]
      const [px,py]=f.ports.get(device.id)
      return {item,device,px,py}
    }).sort((a,b)=>a.px-b.px)
    items.forEach((a,i)=>{
      const target=(i+.5)/items.length
      const x=items.length===1?clamp(a.px,f.w*.16,f.w*.84):f.w*(.5+(target-.5)*(room?1:top?1.04:1.35))
      const y=top?(mobile?7:14):f.h-(mobile?82:Math.min(118,f.h*.255))
      const startY=y+(top?(mobile?29:48):4)
      const stem='M'+x+' '+startY+' L'+x+' '+(startY*.71+a.py*.29)+' L'+a.px+' '+a.py
      position.push({...a,x,y,top,stem})
    })
  }
  return position
})

function clearHover(){
  pointer.value=''
  emit('hover','')
}
function mark(id){
  if(pointer.value===id)return
  pointer.value=id
  emit('hover',id)
}
function atPoint(x,y){
  if(!frame.value)return ''
  let best='', distance=10
  if(props.labels)for(const [id,[px,py]] of frame.value.ports){
    const d=Math.hypot(px-x,py-y)
    if(d<distance){best=id;distance=d}
  }
  return best||plant.pick(x,y)
}
function choose(id){
  clearHover()
  emit('select',id)
  if(id)inspect(id)
}
function relative(e){
  const r=canvas.value.getBoundingClientRect()
  return {x:e.clientX-r.left,y:e.clientY-r.top}
}
function press(e){
  if(!plant||e.button>2)return
  stopTurn()
  cancelAnimationFrame(hitFrame)
  const pos=relative(e)
  if(!pointers.size){
    start={...pos,pan:e.shiftKey||e.button!==0,button:e.button}
    moved=false
  }else moved=true
  pointers.set(e.pointerId,pos)
  canvas.value.setPointerCapture(e.pointerId)
}
function move(e){
  if(!plant)return
  const before=pointers.get(e.pointerId), next=relative(e)
  if(!before){
    if(e.pointerType!=='mouse'||pointers.size||turning.value)return
    cancelAnimationFrame(hitFrame)
    hitFrame=requestAnimationFrame(()=>{if(!closed&&plant)mark(atPoint(next.x,next.y))})
    return
  }
  if(!moved&&Math.hypot(next.x-start.x,next.y-start.y)<5)return
  if(!moved||!dragging.value)clearHover()
  moved=true;dragging.value=true
  const dx=next.x-before.x, dy=next.y-before.y
  if(pointers.size===1){
    if(start.pan)plant.pan(dx,dy)
    else plant.orbit(dx,dy)
  }else if(pointers.size===2){
    const b=Array.from(pointers.values()).find(p=>p!==before)
    const distance=p=>Math.max(8,Math.hypot(b.x-p.x,b.y-p.y))
    plant.zoom(distance(next)/distance(before),(b.x+before.x)/2,(b.y+before.y)/2)
    plant.pan(dx/2,dy/2)
  }
  pointers.set(e.pointerId,next)
}
function release(e){
  if(!pointers.delete(e.pointerId))return
  if(pointers.size)return
  dragging.value=false
  if(moved||e.type!=='pointerup'||start.button!==0)return
  const {x,y}=relative(e)
  if(Math.hypot(x-start.x,y-start.y)<5)choose(atPoint(x,y))
}
function leave(){
  cancelAnimationFrame(hitFrame)
  if(!pointers.size)clearHover()
}
function wheel(e){
  if(!plant)return
  stopTurn();leave()
  const {x,y}=relative(e)
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.value.clientHeight:1)
  plant.zoom(Math.exp(-clamp(delta,-210,210)*.0017),x,y)
}
function control(command){
  if(!plant)return
  stopTurn();leave()
  if(command==='home')plant.home()
  else plant.zoom(command)
}
function key(e){
  const keys={ArrowLeft:[-28,0],ArrowRight:[28,0],ArrowUp:[0,18],ArrowDown:[0,-18]}
  if(keys[e.key]){stopTurn();plant?.orbit(...keys[e.key])}
  else if(['+','=','-','Home','0'].includes(e.key))control(e.key==='-'?.8:['Home','0'].includes(e.key)?'home':1.25)
  else return
  e.preventDefault()
}
function stopTurn(){turning.value=false}
function autorotate(time){
  if(lastTime)plant.orbit(-Math.min(time-lastTime,50)*canvas.value.clientWidth*.000025,0)
  lastTime=time
  turnFrame=requestAnimationFrame(autorotate)
}
function animate(){
  cancelAnimationFrame(turnFrame);lastTime=0
  if(turning.value&&plant&&run.value&&visible.value&&!document.hidden&&!modal.value)turnFrame=requestAnimationFrame(autorotate)
}
watch([turning,run,visible,modal],animate)
watch(()=>props.active,id=>plant?.highlight(id))
function fail(e){
  if(closed)return
  console.warn('三维视图不可用',e?.message)
  emit('failed')
}
onMounted(async()=>{
  try{
    const [{createPlant},world]=await Promise.all([
      import('./plant/model.js'),room?import('./plant/room.js'):import('./plant/solar.js')
    ])
    if(closed)return
    plant=createPlant(canvas.value,config.value,world,next=>{frame.value=next},fail)
    if('IntersectionObserver' in window){
      watcher=new IntersectionObserver(entries=>{visible.value=entries[0].isIntersecting})
      watcher.observe(canvas.value)
    }
    document.addEventListener('visibilitychange',animate)
  }catch(e){fail(e)}
})
onBeforeUnmount(()=>{
  closed=true
  document.removeEventListener('visibilitychange',animate)
  watcher?.disconnect()
  cancelAnimationFrame(hitFrame);cancelAnimationFrame(turnFrame)
  plant?.destroy()
})
</script>

<template>
 <div class="plant" :data-room="room?'room':undefined" :class="{room,dragging,ready:frame,'has-hit':pointer}" :data-zoom="zoom.toFixed(3)" :data-yaw="frame?.view.yaw.toFixed(3)">
  <div v-if="expanded" class="distant" :style="{backgroundImage:'url('+art.alps+')'}" aria-hidden="true"></div>
  <div class="platform-light" aria-hidden="true"></div>
  <canvas ref="canvas" class="orbit-canvas" tabindex="0" :aria-label="(room?'三维配电房':'三维光伏电站')+'。拖动或方向键旋转，滚轮或加减键缩放，右键拖动平移，Home 复位'" @keydown="key" @contextmenu.prevent @pointerdown="press" @pointermove="move" @pointerup="release" @pointercancel="release" @lostpointercapture="release" @pointerleave="leave" @wheel.prevent="wheel"></canvas>
  <div class="poster" v-if="!frame">
    <img :src="room?art.roomTwin:art.pvTwin" :alt="config.name+'预览'"/>
    <span role="status"><LoaderCircle :size="14"/>加载三维{{room?'配电房':'电站'}}</span>
  </div>
  <template v-else>
    <svg v-show="labels" class="power-traces" :viewBox="'0 0 '+frame.w+' '+frame.h" preserveAspectRatio="none" aria-hidden="true">
     <defs>
      <marker :id="uid+'dir'" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 6 3 0 6 1 3Z" fill="#d4ffff"/></marker>
     </defs>
     <g v-for="l in arcs" :key="l.key" class="physical-edge" :class="{routed:l.routed,fault:l.fault,lit:active===l.from||active===l.to,quiet:active&&active!==l.from&&active!==l.to}" :data-from="l.from" :data-to="l.to">
      <path :d="l.d" stroke="#022347" stroke-width="3.3" opacity=".55"/>
      <path :d="l.d" :marker-mid="l.routed?null:'url(#'+uid+'dir)'"/>
      <path :d="l.d" pathLength="100" class="flow-current" :style="{animationDelay:-l.key*.29+'s'}"/>
     </g>
     <g v-for="p in captions" :key="p.item.type" class="beam">
      <path :d="p.stem" stroke="#00dbff" stroke-width="4.5" opacity=".38"/>
      <path :d="p.stem" stroke="#b5fcff" stroke-width="1.4"/>
      <path :d="p.stem" class="flow-current" pathLength="100"/>
     </g>
    </svg>
    <button v-for="d in nodes" :key="d.id" v-show="labels" class="site-node" :class="{active:active===d.id,fault:d.fault}" :style="{left:ports.get(d.id)[0]+'px',top:ports.get(d.id)[1]+'px'}" :data-site="d.id" :aria-label="d.name" @focus="mark(d.id)" @blur="clearHover" @click="choose(d.id)"><i class="radiate"></i></button>
    <button v-for="p in captions" :key="p.item.type" class="plaque" :class="{active:p.device.id===active,fault:p.item.group.some(n=>n.fault)}" :style="{left:p.x+'px',top:p.y+'px'}" @pointerenter="mark(p.device.id)" @pointerleave="clearHover" @click="choose(p.device.id)">
      <slot :item="p.item"/>
    </button>
    <div v-if="hoverDevice && ports.has(hoverDevice.id)" class="hover-label" :style="{left:clamp(ports.get(hoverDevice.id)[0],86,frame.w-86)+'px',top:clamp(ports.get(hoverDevice.id)[1]-41,4,frame.h-39)+'px'}">{{hoverDevice.name}} · {{hoverDevice.id}}</div>
    <div class="orbit-tools">
      <button class="icon" title="缩小" :disabled="zoom<=.72" @click="control(.8)"><Minus/></button>
      <button class="percent" title="恢复初始视角" @click="control('home')">{{Math.round(zoom*100)}}%</button>
      <button class="icon" title="放大" :disabled="zoom>=4.4" @click="control(1.25)"><Plus/></button>
      <button class="icon" title="重置视角" @click="control('home')"><RotateCcw/></button>
      <button class="icon" :class="{cyan:turning}" :title="turning?'停止环绕':'自动环绕'" :aria-pressed="turning" :disabled="!run&&!turning" @click="turning=!turning"><Rotate3D/></button>
    </div>
    <span class="instructions" v-if="!dragging&&zoom<=1&&!turning"><Mouse :size="14"/>拖动旋转 · 滚轮缩放<span v-if="expanded"> · 右键平移 · 点击设备查看详情</span></span>
  </template>
 </div>
</template>
<style scoped>
.plant,.orbit-canvas,.power-traces,.poster{position:absolute;inset:0;width:100%;height:100%}
.plant{container-type:size;isolation:isolate;overflow:hidden;touch-action:none;user-select:none;outline:none}
.distant{position:absolute;inset:0;background-size:cover;background-position:center;opacity:.74;z-index:-2;border-radius:22px;filter:saturate(.92)}
.platform-light{position:absolute;inset:58% 3% 6%;border:1px solid #39daffa1;border-radius:50%;background:radial-gradient(ellipse,#0166a695 10%,transparent 70%);box-shadow:0 0 15px #00b7ff60,inset 0 -6px 14px #0095ff7d;z-index:-1}
.orbit-canvas{cursor:grab;touch-action:none;opacity:0;transition:opacity .32s}
.ready .orbit-canvas{opacity:1;filter:contrast(1.1) saturate(1.13) drop-shadow(0 11px 9px #000d21a3)}
.has-hit .orbit-canvas{cursor:pointer}
.dragging .orbit-canvas{cursor:grabbing}
.dragging :is(.beam,.plaque){opacity:.5}
.plaque,.beam{transition:opacity .18s}
.orbit-canvas:focus-visible{outline:1px solid var(--cyan);outline-offset:-2px}
.poster{display:flex;align-items:end;justify-content:center;pointer-events:none}
.poster img{max-height:88%;max-width:100%}
.poster span,.hover-label,.orbit-tools,.instructions{position:absolute;display:flex;align-items:center;background:#042444db;border:1px solid #56acf18a;border-radius:9px;backdrop-filter:blur(8px);color:#e1f6ff}
.poster span{top:10%;padding:6px 12px;gap:6px;font-size:12px}
.poster svg{animation:spinner 1s infinite linear}
@keyframes spinner{to{transform:rotate(1turn)}}
.power-traces{fill:none;pointer-events:none}
.physical-edge{stroke:#24eaff;stroke-width:1.3;opacity:.79;transition:opacity .18s}
.physical-edge.quiet{opacity:.13}
.physical-edge.lit{opacity:1;stroke-width:2.5;filter:drop-shadow(0 0 4px #00dbff)}
.physical-edge.routed:not(.lit):not(.fault) path:not(.flow-current){opacity:.12}
.physical-edge.routed:not(.lit) .flow-current{stroke-width:1.7;stroke-dasharray:3 97}
.physical-edge.fault{stroke:var(--orange)}
.flow-current{stroke:#fff;stroke-width:2.1;stroke-dasharray:4 46;stroke-linecap:round;animation:flow 2.7s linear infinite}
@keyframes flow{to{stroke-dashoffset:-100}}
.beam{filter:drop-shadow(0 0 4px #00caff)}
.site-node{position:absolute;transform:translate(-50%,-50%);color:#21f2ff;display:grid;place-items:center;width:20px;height:20px;pointer-events:none}
.site-node i{width:7px;height:7px;background:#fff;border-radius:100%;box-shadow:0 0 0 1px currentColor,0 0 8px 3px currentColor}
.site-node i:before{content:"";position:absolute;inset:4px 2px;border:1.2px solid currentColor;transform:scaleY(.65);border-radius:100%;animation:pulse 3s infinite}
@keyframes pulse{0%{scale:.85}55%,100%{scale:1.9;opacity:0}}
.site-node.fault{color:var(--orange)}
.site-node.active{color:var(--green);scale:1.12}
.hover-label{transform:translateX(-50%);z-index:4;pointer-events:none;padding:6px 10px;font-size:12px;white-space:nowrap;border-color:#27f5ff99;box-shadow:0 2px 8px #001d33bd}
.plaque{position:absolute;transform:translateX(-50%);padding:clamp(6px,.83vh,11px) clamp(10px,1vw,19px);display:flex;align-items:center;justify-content:center;gap:clamp(6px,.6vw,12px);text-align:left;min-width:min(17%,182px);max-width:27%;white-space:nowrap;line-height:1.3;z-index:2;filter:drop-shadow(0 3px 4px #001635aa)}
.plaque:before,.plaque:after{position:absolute;inset:0;content:"";z-index:-2;background:linear-gradient(130deg,#ecffff,#15c5ff 18%,#9ae7ff 35%,#399ef1 58%,#2ce8ff 84%,white);clip-path:polygon(11px 0,calc(100% - 8px) 0,100% 8px,100% calc(100% - 10px),calc(100% - 10px) 100%,9px 100%,0 calc(100% - 9px),0 11px)}
.plaque:after{inset:1.3px;z-index:-1;background:linear-gradient(146deg,#52cefd78,transparent 21%,#0e69a026 72%,#31d8ff37),linear-gradient(177deg,#145280,#05223ffa 65%,#05416a);box-shadow:inset 0 -2px 6px #00dbff83,inset 0 2px 4px #d9faff60,inset 3px 0 1px #56ecff}
.plaque.active,.plaque:hover{filter:drop-shadow(0 0 8px #18dcffb8)}
.plaque.fault:before{background:var(--orange)}
.plaque :deep(svg){width:clamp(18px,1.9vw,36px);height:auto;stroke:#adfaff;filter:drop-shadow(0 0 4px #0ce3ff)}
.plaque :deep(span){min-width:0}
.plaque :deep(b),.plaque :deep(strong){display:block;overflow:hidden;text-overflow:ellipsis}
.plaque :deep(b){font-size:clamp(12px,.94vw,18px);font-weight:650}
.plaque :deep(small){font:.82em var(--digits);color:#acdfff}
.plaque :deep(strong){font:600 clamp(12px,.88vw,17px)/1.3 var(--digits),sans-serif;color:#d0f7ff;margin-top:2px}
.orbit-tools,.instructions{bottom:1%;height:33px;z-index:3;gap:2px}
.orbit-tools{left:0;padding:2px}
.orbit-tools .icon{width:28px;height:27px}
.orbit-tools svg{width:16px}
.orbit-tools button[aria-pressed=true]{background:#158fe954}
.percent{font:600 12px var(--digits);width:41px;height:100%}
.instructions{pointer-events:none;right:108px;padding:0 9px;gap:4px;color:#d6edff;font-size:12px}
@container(max-width:730px){.instructions{display:none}.plaque{padding:6px 8px;gap:6px}.plaque :deep(svg){width:18px}.plaque :deep(b){font-size:12px}.plaque :deep(strong){font-size:11px}}
@container(max-width:600px){
 .plaque{padding:5px 8px;min-width:23%;max-width:30%;text-align:center}
 .plaque :deep(svg),.plaque :deep(small){display:none}.plaque :deep(b){font-size:11px}.plaque :deep(strong){font-size:10px}
 .orbit-tools{height:29px;bottom:0}.orbit-tools .icon{width:25px;height:23px}.orbit-tools svg{width:14px}
 .site-node i{width:5px;height:5px}.physical-edge{stroke-width:1}
}
@container(max-width:365px){.plaque :deep(b){font-size:10px}.plaque :deep(strong){font-size:9px}}
.room .plaque{max-width:23%}
@container(max-width:600px){.room .plaque{padding-inline:4px}}
</style>
