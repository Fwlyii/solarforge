<script>
let savedDraft
</script>
<script setup>
import { ref, shallowRef, computed, onBeforeUnmount } from 'vue'
import { Sparkles, SlidersHorizontal, Upload, Download, Boxes, Network, Radio, FileJson, Play, Check, CheckCheck, Workflow, Braces, RotateCcw, ShieldCheck, ChevronRight, Cpu, ArrowRight, CircleAlert, X, LoaderCircle, Database, Table2, Bolt } from 'lucide-vue-next'
import { config, run, widgetNames, download, apply, jsonRequested } from './runtime'
import { sample, generate, normalize, check, parseTable, importTables } from './engine'
import { generateWithModel } from './model'
import TopologyGraph from './TopologyGraph.vue'

const origin=config.value
const saved=!jsonRequested.value&&savedDraft?.origin===origin?savedDraft:null
const prompt=ref(saved?.prompt||''), tab=ref(jsonRequested.value?1:saved?.tab||0), endpoint=ref('http://localhost:11434/v1/chat/completions'), model=ref(''), useModel=ref(false)
jsonRequested.value=false
const status=ref(saved?'已恢复本次会话的草稿':''), problem=ref(''), busy=ref(false), selected=ref(''), uploads=ref(saved?.uploads||{}), plan=ref('')
const draft=shallowRef(saved?.draft||origin), text=ref(saved?.text??serialize(origin)), dirty=computed(()=>text.value!==serialize(draft.value))
const changes=computed(()=>serialize(config.value)!==serialize(draft.value))
const errors=computed(()=>check(draft.value))
const tables=[['devices','设备清单',Boxes],['links','连接关系',Network],['points','数据点表',Radio]]
const presets=[
 ['扩展光伏监测','生成云岭光伏电站，配置 4 组光伏阵列、4 台汇流箱、4 台逆变器，加入功率预测、无人机巡检和电弧检测。'],
 ['生成配电房','生成滨海配电房，配置 2 台变压器和 8 台出线柜，只显示负荷趋势、设备分布、设备列表和告警。'],
 ['调整布局','只显示功率趋势、实时告警和设备列表。']
]
let controller
onBeforeUnmount(()=>{
 controller?.abort()
 savedDraft=(changes.value||dirty.value||prompt.value||Object.keys(uploads.value).length)?
  {origin,draft:draft.value,text:text.value,prompt:prompt.value,tab:tab.value,uploads:uploads.value}:null
})
function serialize(v){return JSON.stringify(v,null,2)}
function accept(data,msg){
 const result=normalize(data)
 draft.value=result
 text.value=serialize(result)
 status.value=msg
 problem.value=''
 selected.value=''
}
function base(){return dirty.value?normalize(JSON.parse(text.value)):draft.value}
function syncText(){
 try{accept(base(),'已解析 JSON，更改将在运行后生效');return true}
 catch(e){problem.value='JSON 配置错误 · '+e.message; tab.value=1;return false}
}
function changeTab(t){
 if(dirty.value&&!syncText()) return
 tab.value=t
}
function toggle(w){
 if(dirty.value&&!syncText())return
 const ws=draft.value.widgets
 accept({...draft.value,widgets:ws.includes(w)?ws.filter(v=>v!==w):[...ws,w]},'已更新页面组件')
}
function reset(){
 uploads.value={};plan.value='';prompt.value=''
 accept(config.value,'草稿已恢复为当前运行版本')
}
async function upload(key,e){
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 if(file.size>3_000_000){problem.value='文件不能超过 3 MB';return}
 try{
  const rows=parseTable(await file.text(),key)
  const current=base()
  const previous=Object.fromEntries(Object.keys(uploads.value).map(k=>[k,current[k]]))
  const next=importTables(current,{...previous,[key]:rows})
  accept(next,(current.scene!==next.scene?'已按设备类型切换场景，':'')+'已载入 '+rows.length+' 行，点击生成或直接运行')
  uploads.value[key]=file.name
 }catch(err){problem.value='表格未导入 · '+err.message}
}
function template(k){
 const data=sample(draft.value.scene)[k], columns=Object.keys(data[0])
 download(k+'.csv','\uFEFF'+[columns.join(','),...data.map(x=>columns.map(c=>x[c]).join(','))].join('\r\n'),'text/csv;charset=utf-8')
}
async function create(){
 if(busy.value||(!prompt.value.trim()&&!dirty.value&&!Object.keys(uploads.value).length)){problem.value='请先输入需求或选择下方示例';return}
 busy.value=true;problem.value='';plan.value=''
 try{
  const previous=base()
  let result
  if(useModel.value){
    controller=new AbortController()
    const out=await generateWithModel({prompt:prompt.value,base:previous,endpoint:endpoint.value,model:model.value,signal:controller.signal})
    result=out.config
    plan.value=JSON.stringify(out.plan)
  }else result=generate(prompt.value,previous)
  if(result.scene!==previous.scene&&Object.keys(uploads.value).length)throw Error('切换场景会替换导入表，请先重置草稿、切换场景，再导入对应的表。')
  const same=serialize(previous)===serialize(result)
  const summary=tables.map(([k,l])=>[l,result[k].length-previous[k].length]).filter(([,n])=>n).map(([l,n])=>l+' '+(n>0?'+':'')+n)
  accept(result,same?(Object.keys(uploads.value).length?'已按导入表生成，请核对下方结构。':'配置无变化，请核对需求或调整数量。'):'已生成 · '+(summary.join(' / ')||'名称、连接、测点或组件已更新'))
  tab.value=0
 }catch(err){problem.value=err.name==='AbortError'?'已取消模型请求':err.message}
 finally{busy.value=false}
}
function start(next){
 if(dirty.value&&!syncText())return
 if(!draft.value.devices.length){problem.value='请先添加设备';return}
 apply(draft.value,'应用草稿',next)
}
</script>
<template>
<div class="composer">
 <div class="stack">
  <section class="panel">
   <div class="panel-head"><h2>组态需求</h2><div class="seg tiny"><button :class="{on:!useModel}" @click="useModel=false" :disabled="busy">本地规则</button><button :class="{on:useModel}" @click="useModel=true" :disabled="busy">AI 模型</button></div></div>
   <div class="form-body">
    <div class="stack setup" v-if="useModel">
     <label>兼容接口地址<input v-model.trim="endpoint" autocomplete="off" spellcheck="false" placeholder="https://…/v1/chat/completions"/></label>
     <label>模型名称<input v-model.trim="model" placeholder="填写服务端已部署的模型名称" autocomplete="off"/></label>
     <p>生成时向指定接口发送需求原文、当前场景、标准设备数量及组件。仅使用可信的免密代理或本机服务，请勿填入密钥。</p>
    </div>
    <div class="prompt">
     <textarea v-model="prompt" maxlength="4000" rows="4" placeholder="描述要生成的电气监控页面，例如，新增 2 台逆变器，显示功率预测和设备列表…" @keydown.ctrl.enter="create" :disabled="busy"></textarea>
     <div class="flex between"><span>Ctrl + Enter</span><span>{{prompt.length}} / 4000</span></div>
    </div>
    <div class="presets flex wrap"><button v-for="[l,v] in presets" :key="l" @click="prompt=v" :disabled="busy">{{l}} <ArrowRight :size="12"/></button></div>
    <button class="btn primary generate" v-if="!busy" @click="create"><Sparkles/>{{useModel?'调用模型生成':'生成组态'}}</button>
    <button class="btn generate" v-else @click="controller?.abort()"><LoaderCircle class="spin"/>生成中 · 取消</button>
    <p v-if="!useModel">本地解析支持修改数量、名称、连线、绑定及组件。生成后可继续输入修改指令。</p>
    <p class="red" role="alert" v-if="problem">{{problem}}</p>
    <p v-else-if="status" role="status" class="cyan">{{status}}</p>
    <code v-if="plan">模型计划 {{plan}}</code>
   </div>
  </section>
  <section class="panel">
   <div class="panel-head"><h2>工程资料</h2><span class="muted">CSV / JSON</span></div>
   <div class="form-body">
    <div class="upload-row flex" v-for="[key,label,icon] in tables" :key="key">
      <component :is="icon" :size="19" class="cyan"/>
      <div class="file">{{label}}<small>{{uploads[key]||'当前草稿'}} · {{draft[key].length}} 条</small></div>
      <button class="icon push" :title="'下载'+label+'示例'" @click="template(key)"><Download/></button>
      <label class="btn slim" tabindex="0" @keydown.enter="$event.target.querySelector('input').click()"><Upload/>导入<input type="file" :aria-label="label" accept=".csv,.json,.tsv,.txt" :disabled="busy" @change="upload(key,$event)"/></label>
    </div>
    <p>导入会替换草稿中的对应表，未上传的表沿用当前配置。可下载示例查看字段。</p>
   </div>
  </section>
 </div>
 <section class="panel result">
  <div class="panel-head"><h2>生成预览</h2><div class="flex"><button class="more" @click="reset" title="撤销未运行的修改" :disabled="busy"><RotateCcw :size="14"/>重置草稿</button><button class="btn slim primary" v-if="changes||dirty" :disabled="busy" @click="start('overview')"><Play/>应用并运行</button></div></div>
  <div class="preview-title flex between">
    <h3>{{draft.name}} <span class="tag" v-if="changes||dirty">草稿</span></h3>
    <div class="seg"><button v-for="([l,icon],i) in [['拓扑',Workflow],['JSON',Braces],['绑定',Table2]]" :key="l" :class="{on:tab===i}" @click="changeTab(i)"><component :is="icon" :size="14"/>{{l}}</button></div>
  </div>
  <div class="preview">
   <TopologyGraph v-if="tab===0" :config="draft" :running="run" :selected-id="selected" @select="selected=$event" compact/>
   <div v-else-if="tab===1" class="edit">
    <textarea spellcheck="false" class="code" v-model="text" :disabled="busy" aria-label="组态 JSON"></textarea>
    <button class="btn slim" @click="syncText" :disabled="busy"><Check/>解析 JSON</button>
   </div>
   <div class="table-box" v-else>
    <table><thead><tr><th>测点编号</th><th>设备</th><th>测点</th><th>初值</th><th>状态</th></tr></thead>
    <tbody><tr v-for="(p,i) in draft.points" :key="i" @click="selected=p.deviceId;tab=0"><td>{{p.id}}</td><td>{{p.deviceId||'—'}}</td><td>{{p.name}}</td><td>{{p.value}} {{p.unit}}</td><td><span v-if="p.bound&&draft.devices.some(d=>d.id===p.deviceId)" class="green">已绑定</span><span class="orange" v-else>未绑定</span></td></tr></tbody></table>
   </div>
  </div>
  <div class="summary flex wrap"><span v-for="[k,l] in tables" :key="k">{{l}} <b>{{draft[k].length}}</b></span><span :class="errors.length?'orange':'green'"><ShieldCheck :size="15"/> {{errors.length?errors.length+' 项待检查':'校验通过'}}</span></div>
  <div class="widgets">
   <h3>页面组件</h3>
   <div class="flex wrap"><button v-for="(n,k) in widgetNames" :key="k" :class="{on:draft.widgets.includes(k)}" class="btn slim" :disabled="busy" @click="toggle(k)"><Check v-if="draft.widgets.includes(k)"/>{{n}}</button></div>
  </div>
  <div class="flex bottom"><button class="btn" @click="start('check')" :disabled="busy"><ShieldCheck/>应用并校验</button><button class="btn primary" @click="start('overview')" :disabled="busy"><Play/>应用并运行</button></div>
 </section>
</div>
</template>
<style scoped>
.composer{display:grid;grid-template-columns:minmax(370px,34%) minmax(0,1fr);gap:var(--gap)}
.form-body,.result{display:flex;flex-direction:column}
.form-body{padding:0 var(--pad) var(--pad);gap:12px}
.form-body>*,.setup label{min-width:0;overflow-wrap:anywhere}
.setup{gap:10px;font-size:13px}.setup input{margin-top:6px}
.prompt{border-radius:10px;border:1px solid #32547a;background:linear-gradient(135deg,#0c2037,#081322)}
.prompt:focus-within{border-color:#42deea}
.prompt textarea{background:none;border:0;box-shadow:none;line-height:1.85;min-height:95px}
.prompt .flex{padding:0 13px 10px;color:var(--dim);font:12px var(--digits)}
.presets{gap:7px}.presets button{padding:6px 9px;background:#11263d;border:1px solid #25415a;color:#b4d2e6;font-size:12px;border-radius:6px}
.presets button:hover{color:var(--cyan);border-color:var(--cyan)}.presets svg{opacity:.65}
.generate{width:100%;height:41px}
.form-body p{font-size:12px;line-height:1.7}
.upload-row{border:1px solid #20354d;border-radius:8px;padding:10px 12px;background:#0c192b;font-size:13px}
.upload-row label{cursor:pointer}
.file{min-width:0}.file small{display:block;font-size:11px;color:var(--dim);max-width:155px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:4px}
.result{min-height:600px;padding:0 var(--pad) var(--pad)}
.result .panel-head{padding:0}
.preview-title{margin:2px 0 14px}.preview-title h3{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#c3dbf2}
.preview{position:relative;flex:1;min-height:310px;background:#071322;border:1px solid var(--edge);border-radius:10px;overflow:hidden}
.preview>*{position:absolute;inset:0}.preview .table-box thead{position:sticky;top:0}
.edit textarea{height:100%;resize:none;border:0;padding-bottom:60px}.edit button{position:absolute;right:16px;bottom:14px}
.summary{font-size:13px;color:var(--dim);gap:20px;padding:16px 0}
.summary b{font:600 16px var(--digits);color:white;margin-left:5px}.summary span:last-child{margin-left:auto}
.widgets{padding:18px 0;border-top:1px solid var(--edge)}.widgets h3{margin-bottom:14px}
.widgets button.on{background:#0b3349;border-color:#266882;color:#55e5fc}
.bottom{justify-content:flex-end;padding-top:12px}.spin{animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
@media(max-width:940px){.composer{grid-template-columns:100%}.result{min-height:680px}}
@media(max-width:540px){.summary{gap:8px 16px;font-size:12px}.summary span:last-child{margin-left:0}.preview-title{flex-wrap:wrap}.bottom .btn{flex:1}.result{min-height:740px}}
</style>
