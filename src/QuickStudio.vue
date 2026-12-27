<script setup>
import {ref, computed, onMounted, onBeforeUnmount} from 'vue'
import {Sparkles, ChevronRight, ChevronLeft, Box, Workflow, Cpu, SlidersHorizontal, Expand, Play, ScanLine, CircleCheck, Shrink, ArrowUpRight} from 'lucide-vue-next'
import {config, pv, modal, quickDraft, run, isView, navigate, inspect, tell, boundCount, sources, pointsById, reading, fmt} from './runtime'
import {art} from './art'
import {generate} from './engine'
import TopologyGraph from './TopologyGraph.vue'
import Equipment from './Equipment.vue'
import Trend from './Trend.vue'
const wide=ref(false)
function close(e){if(e.key==='Escape'&&!modal.value)wide.value=false}
onMounted(()=>document.addEventListener('keydown',close))
onBeforeUnmount(()=>document.removeEventListener('keydown',close))
const tab=ref(0)
const options=[['三维布局',Box],['接线拓扑',Workflow],['设备清单',Cpu],['参数配置',SlidersHorizontal]]
const presets=computed(()=>pv.value?[
 ['扩展光伏','新增两台逆变器，加入功率预测和无人机巡检。'],
 ['电弧检测','加入电弧检测、实时告警和功率预测。'],
 ['配电房','生成滨海配电房，配置 2 台变压器和 8 台出线柜，显示设备分布和负荷趋势。']
]:[
 ['馈线扩容','将出线柜数量调整为 8 台，显示设备列表、告警和负荷趋势。'],
 ['精简页面','只显示设备分布、设备监测和告警。'],
 ['光伏电站','生成云岭光伏电站，配置 4 组阵列、4 台逆变器，加入功率预测和无人机巡检。']
])
const prompt=ref(presets.value[0][1])
function create(){
 try{
  const draft=generate(prompt.value,config.value)
  quickDraft.value={origin:config.value,prompt:prompt.value,draft}
  navigate('compose')
 }catch(e){tell(e.message)}
}
function pick(delta){tab.value=(tab.value+delta+4)%4}
const params=computed(()=>sources.value.flatMap(d=>pointsById.value.get(d.id)||[]))
</script>
<template>
<aside class="studio">
 <section class="panel quick" v-if="!isView">
  <div class="panel-head"><h2><Sparkles fill="#a5e6ff"/>智能组态</h2><button class="tag" title="进入智能组态，选择模型接口" @click="navigate('compose')">本地规则 <ChevronRight :size="13"/></button></div>
  <div class="qbody">
    <label for="quick-entry">用自然语言描述需求，预览设备和接线变化</label>
    <div class="entry"><textarea id="quick-entry" v-model="prompt" aria-label="输入组态需求" placeholder="输入设备、场景和监控需求…" maxlength="300" @keydown.ctrl.enter="create"></textarea><Sparkles :size="17" fill="currentColor"/></div>
    <div class="presets"><button v-for="[label,v] in presets" :key="label" @click="prompt=v" :class="{chosen:v===prompt}">{{label}}</button><small>{{prompt.length}} / 300</small></div>
    <button class="btn primary build" @click="create" :disabled="!prompt.trim()"><Play fill="currentColor"/>生成组态方案</button>
  </div>
 </section>
 <Trend v-else-if="config.widgets.includes('trend')"/>
 <section class="panel readonly" v-else>
  <div class="panel-head"><h2><CircleCheck/>只读快照</h2></div>
  <div><strong>{{config.devices.length}}</strong> 台设备</div><div><strong>{{config.links.length}}</strong> 条连接</div><div><strong>{{boundCount}}</strong> 个绑定测点</div>
 </section>
 <div class="scrim" v-if="wide" @click="wide=false"></div>
 <section class="panel preview" :class="{'preview-wide':wide}">
  <div class="panel-head"><h2><ScanLine/>组态预览</h2><div class="flex"><span class="flag">{{run?'模拟运行':'已暂停'}}</span><button class="icon"  :title="wide?'收起预览':'放大预览'" @click="wide=!wide"><Shrink v-if="wide"/><Expand v-else/></button></div></div>
  <div class="preview-body">
   <Transition name="fade" mode="out-in">
    <div class="mini" v-if="tab===0">
      <img :src="art[config.scene]" :alt="config.name+'三维布局示意'"/>
      <button class="nav-arrow l" title="上一项" @click="pick(-1)"><ChevronLeft :size="16"/></button><button class="nav-arrow r" title="下一项" @click="pick(1)"><ChevronRight :size="16"/></button>
      <div class="dots"><button v-for="([n],i) in options" :key="n" :class="{current:tab===i}" :title="n" @click="tab=i"></button></div>
    </div>
    <TopologyGraph v-else-if="tab===1" :config="config" :compact="!wide" :running="run" @select="inspect"/>
    <div class="minilist" v-else-if="tab===2">
      <button v-for="(d,i) in config.devices" :key="i" @click="inspect(d.id)"><Equipment :type="d.type"/><span>{{d.name}}</span><small>{{d.id}}</small><ChevronRight :size="14"/></button>
      <div class="empty" v-if="!config.devices.length">尚无设备</div>
    </div>
    <div class="minilist" v-else>
      <button v-for="(p,i) in params" :key="i" @click="inspect(p.deviceId)"><span>{{p.name}}</span><small>{{fmt(reading(p),2)}} {{p.unit}}</small><ChevronRight :size="14"/></button>
      <button v-if="!isView" @click="navigate('compose')" class="cyan">编辑组态参数 <ArrowUpRight :size="15"/></button>
      <div v-if="!params.length&&isView" class="empty">暂无可用测点</div>
    </div>
   </Transition>
  </div>
  <div class="options"><button v-for="([n,icon],i) in options" :key="i" @click="tab=i" :class="{active:i===tab}"><component :is="icon" :size="15"/>{{n}}</button></div>
 </section>
</aside>
</template>
<style scoped>
.studio{display:grid;gap:var(--gap);grid-template-rows:minmax(0,.89fr) minmax(0,1fr);min-height:0;min-width:0}
.studio>section{display:flex;flex-direction:column;min-height:0;min-width:0}
.studio .panel-head{height:clamp(40px,5.45vh,65px)}
.quick .panel-head h2 svg{filter:drop-shadow(0 0 7px #878bff);color:#c5ecff}
.quick .tag{font-size:clamp(11px,.77vw,15px);gap:3px;color:#d9e3ff;background:linear-gradient(170deg,#134b96,#234087);border:1px solid #8fbffe;box-shadow:inset 0 -2px 5px #049fff80}
.qbody{padding:0 var(--pad) clamp(12px,1.55vh,20px);display:flex;flex:1;flex-direction:column;gap:clamp(7px,1.15vh,16px);min-height:0}
.qbody label{font-size:clamp(12px,.84vw,16px);color:#dbf1ff;letter-spacing:.02em}
@media(max-width:350px){.qbody label{font-size:11px}}
.entry{position:relative;flex:1;min-height:0}
.entry textarea{position:absolute;inset:0;resize:none;line-height:1.72;letter-spacing:.02em;color:white;font-size:clamp(13px,.89vw,17px);width:100%;height:100%;padding:clamp(7px,.95vh,13px) 14px;background:linear-gradient(162deg,#174569b0,#0a2c4ec9 56%,#2154818c);border:1px solid #82b5db;box-shadow:inset 0 0 16px #7ac6fe33,inset 1px 2px 4px #031b38,0 1px 2px #46b0ff52}
.entry textarea:focus{border-color:#64efff;box-shadow:inset 0 0 18px #3bcdff31,0 0 9px #15cbff5c}
.entry svg{position:absolute;right:10px;bottom:9px;pointer-events:none;color:#90fcff;filter:drop-shadow(0 0 7px #3fbaff)}
.entry:focus-within svg{display:none}
.presets,.options,.minilist button{display:flex;align-items:center;gap:6px}
.presets button{background:#18436ecc;color:#deeeff;padding:4px .7em;border:1px solid #80bbdd6b;border-radius:8px;font-size:clamp(11px,.75vw,14px);line-height:1.2;white-space:nowrap}
.presets small{margin-left:auto;color:var(--dim);font:500 clamp(10px,.74vw,14px) var(--digits)}
.presets button:hover,.presets .chosen{border-color:#57cfff;background:#1363a1}
.qbody .build{width:83%;align-self:center;height:clamp(32px,4.45vh,54px);flex:none;font-size:clamp(14px,1.04vw,19px);letter-spacing:.08em;border-radius:11px;box-shadow:inset 0 2px 4px #ccffff,inset 0 -4px 8px #19f8ff,0 1px 0 2px #035792,0 2px 0 2px #62dcff,0 3px 17px #239fffaa}
.scrim{position:fixed;inset:0;z-index:26;background:#011325d4;backdrop-filter:blur(6px)}
.preview-wide{position:fixed;z-index:27;inset:5vh 5vw;animation:rise-in .22s var(--ease)}
.preview-wide .minilist{padding:12px 4%}
.preview-wide .minilist .equipment{width:52px}
.preview-wide .minilist button{font-size:15px}
.preview-wide .options{max-width:780px;width:100%;margin:auto}
.preview-wide .nav-arrow{width:34px;height:41px}
.preview .panel-head:after{display:none}
.preview .panel-head .flex{gap:3px}
.flag{font-size:clamp(11px,.76vw,14px);color:var(--green);border-radius:14px;padding:3px 9px;border:1px solid #00e7cd73;background:#012835a3}
.preview-body{position:relative;isolation:isolate;margin:0 calc(var(--pad)*.8);flex:1;min-height:0;overflow:hidden;background:#02182e;border:1px solid #a2dafdb0;border-radius:12px;box-shadow:0 0 6px #39a4ec47,inset 0 0 25px #007fde32}
.mini{display:grid;width:100%;height:100%;position:absolute;inset:0;place-items:center}
.mini img{width:100%;height:100%;position:absolute;object-fit:contain;mix-blend-mode:screen;transform:scale(.98)}
.nav-arrow,.dots{position:absolute}
.nav-arrow{border-radius:6px;width:21px;height:27px;color:white;border:1px solid #b4e1ffb5;background:#103c64c4}
.nav-arrow:hover{background:#2081b9}
.l{left:5px}.r{right:5px}.dots{bottom:5px;display:flex;gap:1px}
.dots button{padding:4px}
.dots button:before{content:'';display:block;width:6px;height:6px;border-radius:50%;background:#8ed3ff93}
.dots button.current:before{background:var(--cyan);box-shadow:0 0 5px #009aff}
.options{height:clamp(42px,5.9vh,66px);padding:0 10px;justify-content:space-between;gap:1px}
.options button{height:58%;white-space:nowrap!important;text-align:center;display:flex;align-items:center;justify-content:center;gap:5px;padding:0 .35em;flex:1;border:1px solid transparent;border-radius:8px;font-size:clamp(11px,.8vw,15px)}
.options button.active,.options button:hover{background:linear-gradient(180deg,#146db097,#064388c7);border-color:#83d8ff;box-shadow:inset 0 -2px 7px #16d6ff96}
.minilist{height:100%;overflow:auto;padding:5px 12px}
.minilist button{width:100%;border-bottom:1px solid #427baa64;padding:7px 0;gap:9px;color:#d8edff;font-size:13px}
.minilist button:hover{color:var(--cyan)}
.minilist span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.minilist small{margin-left:auto;white-space:nowrap;color:var(--dim);font:13px var(--digits)}
.minilist .equipment{width:28px}
.readonly>div:not(.panel-head){padding:6px 22px}.readonly strong{margin-right:10px;font:600 22px var(--digits);color:var(--cyan)}
@media(max-width:1300px){.options{padding:0 6px}.options button{gap:3px}.options button svg{width:13px}.presets button{padding:4px 6px}}
@media(max-width:1130px){.options button svg{display:none}}
@media(max-height:810px) and (min-width:1101px){.entry textarea{line-height:1.5}.qbody{gap:7px}}
@media(max-width:1100px){.studio{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:255px}}
@media(max-width:700px){.studio{grid-template-columns:100%;grid-template-rows:246px 270px}.options button svg{display:block}.entry textarea{font-size:14px}.qbody .build{height:37px}.presets small{font-size:11px}}
@media(max-width:355px){.options button svg{display:none}.presets small{display:none}}
</style>
