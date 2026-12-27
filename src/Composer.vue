<script>
let savedDraft
</script>
<script setup>
import { ref, shallowRef, computed, onBeforeUnmount, onMounted, nextTick, watch } from 'vue'
import {
  Sparkles, Upload, Download, Boxes, Network, Radio, Play, Check, CheckCheck, Workflow, Braces,
  RotateCcw, ShieldCheck, ChevronRight, ChevronLeft, Cpu, ArrowRight, CircleAlert, LoaderCircle,
  Database, Table2, GitCompare, CornerDownLeft, Search, Link2, Link2Off, PanelsTopLeft,
} from 'lucide-vue-next'
import { config, widgetNames, download, apply, jsonRequested, quickDraft } from './runtime'
import { sample, generate, normalize, check, parseTable, importTables } from './engine'
import { generateWithModel } from './model'
import ComposerProgress from './ComposerProgress.vue'
import ComposerDiff from './ComposerDiff.vue'
import ComposerGraph from './ComposerGraph.vue'

const origin=config.value
const incoming=quickDraft.value?.origin===origin ? quickDraft.value : null
quickDraft.value=null
const saved=!jsonRequested.value&&savedDraft?.origin===origin?savedDraft:null
const initial=incoming || saved
const previousDraft=shallowRef(incoming ? saved : saved?.previousDraft)
const prompt=ref(initial?.prompt||''), tab=ref(incoming?0:jsonRequested.value?1:saved?.tab||0)
const endpoint=ref('http://localhost:11434/v1/chat/completions'), model=ref(''), useModel=ref(false)
const modelState=ref('尚未请求')
watch([endpoint,model],()=>{modelState.value='尚未请求'})
jsonRequested.value=false
const status=ref(incoming?'已载入总览生成的草稿，可核对差异后应用':saved?'已恢复本次会话的草稿':'')
const problem=ref(''), busy=ref(false), selected=ref(initial?.selected||''), uploads=ref(initial?.uploads||{}), plan=ref(initial?.plan||'')
const draft=shallowRef(initial?.draft||origin), canonical=computed(()=>serialize(draft.value))
const text=ref(initial?.text??canonical.value), dirty=computed(()=>text.value!==canonical.value)
const originJSON=serialize(origin)
const changes=computed(()=>originJSON!==canonical.value)
const errors=computed(()=>check(draft.value))
const revision=ref(incoming?1:0), source=ref(incoming?'本地规则':saved?.source||'当前配置')
const preview=ref(null)
const originIds=new Set(origin.devices.map(d=>d.id))
const newIds=computed(()=>draft.value.devices.filter(d=>!originIds.has(d.id)).map(d=>d.id))
const validIds=computed(()=>{
 const ids=new Set(), repeated=new Set()
 for (const d of draft.value.devices) {
   if(ids.has(d.id)) repeated.add(d.id)
   ids.add(d.id)
 }
 for(const id of repeated) ids.delete(id)
 return ids
})
const hasBinding=p=>p.bound&&validIds.value.has(p.deviceId)
const bound=computed(()=>draft.value.points.filter(hasBinding).length)
const tabs=[['拓扑',Workflow],['JSON',Braces],['绑定',Table2],['差异',GitCompare],['校验',ShieldCheck]]
const query=ref(''), page=ref(1), pageSize=50
const rows=computed(()=>{
 if(tab.value===4) return errors.value
 const term=query.value.trim().toLocaleLowerCase()
 return term ? draft.value.points.filter(p=>[p.id,p.deviceId,p.name,p.unit].some(v=>v.toLocaleLowerCase().includes(term))) : draft.value.points
})
const pages=computed(()=>Math.ceil(rows.value.length/pageSize))
const visible=computed(()=>rows.value.slice((page.value-1)*pageSize,page.value*pageSize))
watch([tab,query,draft],()=>{page.value=1})
const tables=[['devices','设备清单',Boxes],['links','连接关系',Network],['points','数据点表',Radio]]
const presets=[
 ['扩展光伏监测','生成云岭光伏电站，配置 4 组光伏阵列、4 台汇流箱、4 台逆变器，加入功率预测、无人机巡检和电弧检测。'],
 ['生成配电房','生成滨海配电房，配置 2 台变压器和 8 台出线柜，只显示负荷趋势、设备分布、设备列表和告警。'],
 ['调整布局','只显示功率趋势、实时告警和设备列表。']
]
let controller
function revealPreview(){
 if(matchMedia('(max-width: 960px)').matches) nextTick(()=>preview.value?.scrollIntoView({block:'start'}))
}
onMounted(()=>{if(incoming || tab.value===1) revealPreview()})
onBeforeUnmount(()=>{
 controller?.abort()
 savedDraft=(changes.value||dirty.value||prompt.value||Object.keys(uploads.value).length||previousDraft.value)?
  {origin,draft:draft.value,text:text.value,prompt:prompt.value,tab:tab.value,uploads:uploads.value,
   selected:selected.value,source:source.value,plan:plan.value,previousDraft:previousDraft.value}:null
})
function serialize(v){return JSON.stringify(v,null,2)}
function accept(data,msg,kind='手动编辑'){
 const result=normalize(data)
 draft.value=result
 text.value=serialize(result)
 status.value=msg
 problem.value=''
 selected.value=''
 query.value=''
 source.value=kind
 revision.value++
 plan.value=''
}
function restoreDraft(){
 const old=previousDraft.value
 draft.value=old.draft; text.value=old.text; uploads.value=old.uploads; prompt.value=old.prompt
 tab.value=old.tab; selected.value=old.selected; source.value=old.source; plan.value=old.plan
 status.value='已恢复上次编辑的草稿'; problem.value=''; query.value=''; revision.value++
 previousDraft.value=null
}
function base(){
 if(!dirty.value) return draft.value
 try{return normalize(JSON.parse(text.value))}
 catch(e){
  if(!(e instanceof SyntaxError)) throw e
  const location=/line (\d+) column (\d+)/i.exec(e.message)
  throw Error((location?'第 '+location[1]+' 行第 '+location[2]+' 列附近':'')+'格式有误，请检查双引号、逗号和括号。')
 }
}
function syncText(){
 try{accept(base(),'已解析 JSON，更改将在应用后生效','JSON');return true}
 catch(e){problem.value='JSON 配置错误 · '+e.message; tab.value=1;return false}
}
function changeTab(t){
 if(dirty.value&&!syncText()) return
 if(t===2) query.value=''
 tab.value=t
}
function select(id){
 selected.value=id
 tab.value=0
}
function showPoints(){
 query.value=selected.value
 tab.value=2
}
function toggle(w){
 if(dirty.value&&!syncText())return
 const ws=draft.value.widgets
 accept({...draft.value,widgets:ws.includes(w)?ws.filter(v=>v!==w):[...ws,w]},'已更新页面组件')
}
function reset(){
 uploads.value={};plan.value='';prompt.value=''
 accept(config.value,'草稿已恢复为当前运行版本','当前配置')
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
  accept(next,(current.scene!==next.scene?'已按设备类型切换场景，':'')+'已载入 '+rows.length+' 行，点击生成或直接运行','表格导入')
  uploads.value[key]=file.name
 }catch(err){problem.value='表格未导入 · '+err.message}
}
function template(k){
 const data=sample(draft.value.scene)[k], columns=Object.keys(data[0])
 download(k+'.csv','\uFEFF'+[columns.join(','),...data.map(x=>columns.map(c=>x[c]).join(','))].join('\r\n'),'text/csv;charset=utf-8')
}
async function create(){
 if(busy.value||(!prompt.value.trim()&&!dirty.value&&!Object.keys(uploads.value).length)){problem.value='请先输入需求或选择下方示例';return}
 problem.value=''
 let previous
 try{previous=base()}catch(e){problem.value='JSON 配置错误 · '+e.message;tab.value=1;return}
 busy.value=true
 try{
  let result, modelPlan
  if(useModel.value){
    controller=new AbortController()
    modelState.value='请求中'
    const out=await generateWithModel({prompt:prompt.value,base:previous,endpoint:endpoint.value,model:model.value,signal:controller.signal})
    modelState.value='已返回计划'
    result=out.config
    modelPlan=out.plan
  }else result=generate(prompt.value,previous)
  if(result.scene!==previous.scene&&Object.keys(uploads.value).length)throw Error('切换场景会替换导入表，请先重置草稿、切换场景，再导入对应的表。')
  const same=serialize(previous)===serialize(result)
  const summary=tables.map(([k,l])=>[l,result[k].length-previous[k].length]).filter(([,n])=>n).map(([l,n])=>l+' '+(n>0?'+':'')+n)
  accept(result,same?(Object.keys(uploads.value).length?'已按导入表生成，请核对当前结构。':'配置无变化，请核对需求或调整数量。'):'已生成 · '+(summary.join(' / ')||'名称、连接、测点或组件已更新'),modelPlan?'AI 模型':'本地规则')
  if(modelPlan) plan.value=serialize(modelPlan)
  tab.value=0
  revealPreview()
 }catch(err){
  if(modelState.value==='请求中')modelState.value=err.name==='AbortError'?'已取消':'生成失败'
  problem.value=err.name==='AbortError'?'已取消模型请求':err.message
 }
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
  <div class="stack input-area">
    <section class="panel request-panel">
      <div class="panel-head">
        <h2><Sparkles class="spark" :size="22"/>组态需求</h2>
        <div class="seg tiny" aria-label="解析模式">
          <button :class="{on:!useModel}" :aria-pressed="!useModel" @click="useModel=false" :disabled="busy"><Cpu :size="14"/>本地规则</button>
          <button class="ai" :class="{on:useModel}" :aria-pressed="useModel" @click="useModel=true" :disabled="busy"><Sparkles :size="14"/>AI 模型</button>
        </div>
      </div>
      <div class="form-body">
        <div class="stack setup" v-if="useModel">
          <label>
            <span class="flex between">兼容接口地址 <span role="status" :class="{green:modelState==='已返回计划',red:modelState==='生成失败'}">{{modelState}}</span></span>
            <input v-model.trim="endpoint" aria-label="兼容接口地址" :disabled="busy" autocomplete="off" spellcheck="false" placeholder="https://…/v1/chat/completions"/>
          </label>
          <label>模型名称<input v-model.trim="model" :disabled="busy" placeholder="填写服务端已部署的模型名称" autocomplete="off"/></label>
          <p>向指定接口发送需求原文、场景、标准设备数量及组件。仅使用可信的免密代理或本机服务，请勿填入密钥。</p>
        </div>
        <div class="prompt">
          <textarea v-model="prompt" aria-label="组态需求" maxlength="4000" rows="3"
            :placeholder="draft.scene==='pv'?'新增两台逆变器，加入功率预测和无人机巡检。':'新增两台出线柜，显示负荷趋势和设备列表。'"
            @keydown.ctrl.enter.prevent="create" @keydown.meta.enter.prevent="create" :disabled="busy"></textarea>
          <div class="flex between">
            <span class="shortcut">Ctrl <CornerDownLeft :size="12"/></span>
            <span>{{prompt.length}} / 4000</span>
          </div>
        </div>
        <div class="presets flex wrap">
          <button v-for="[l,v] in presets" :key="l" :title="v" :aria-label="l" @click="prompt=v" :disabled="busy">{{l}}<ArrowRight :size="12"/></button>
        </div>
        <button class="btn primary generate" v-if="!busy" @click="create"><Sparkles/>{{useModel?'调用模型生成':'生成组态'}}</button>
        <button class="btn generate cancel" v-else @click="controller?.abort()"><LoaderCircle class="spin"/>等待模型响应 · 取消</button>
        <div class="feedback">
          <p class="red" role="alert" v-if="problem"><CircleAlert :size="14"/> {{problem}}</p>
          <p v-else-if="busy" role="status">正在请求模型，返回编辑计划后将在本地生成草稿。</p>
          <p v-else-if="status" role="status" class="cyan"><CheckCheck :size="15"/> {{status}}</p>
          <p v-else>{{useModel?'模型可修改项目名、场景、设备数量和组件。':'可继续用指令修改设备名称、数量、连线、绑定和组件。'}}</p>
          <details v-if="plan"><summary>查看模型计划</summary><pre>{{plan}}</pre></details>
          <button class="more" v-if="previousDraft" :disabled="busy" @click="restoreDraft"><RotateCcw :size="13"/>恢复上次编辑的草稿</button>
        </div>
      </div>
    </section>

    <section class="panel files">
      <div class="panel-head"><h2><Database :size="19"/>工程资料</h2><span class="format">CSV · TSV · JSON</span></div>
      <div class="form-body">
        <div class="upload-row flex" v-for="[key,label,icon] in tables" :class="{imported:uploads[key]}" :key="key">
          <span class="file-symbol"><component :is="icon" :size="18"/></span>
          <div class="file">
            <b>{{label}}</b>
            <small :title="uploads[key]">{{uploads[key]||'当前草稿'}} · {{draft[key].length}} 条</small>
          </div>
          <button class="icon push" :title="'下载'+label+'示例'" @click="template(key)"><Download/></button>
          <label class="btn slim" :tabindex="busy?-1:0" :aria-disabled="busy"
                 @keydown.enter.prevent="$event.currentTarget.querySelector('input').click()"
                 @keydown.space.prevent="$event.currentTarget.querySelector('input').click()">
            <Upload/>导入<input type="file" :aria-label="label" accept=".csv,.json,.tsv,.txt" :disabled="busy" @change="upload(key,$event)"/>
          </label>
        </div>
        <p>下载示例可查看字段。导入将替换草稿中对应的表。</p>
      </div>
    </section>
  </div>

  <section class="panel result" ref="preview">
    <div class="panel-head preview-header">
      <h2><PanelsTopLeft :size="19"/>生成预览</h2>
      <div class="draft-state" :class="{pending:changes||dirty}">
        <i></i>{{dirty?'JSON 待解析':changes?'草稿待应用':'当前运行版本'}}
      </div>
      <button class="more push" @click="reset" aria-label="重置草稿" title="撤销未运行的修改" :disabled="busy"><RotateCcw :size="14"/>重置草稿</button>
    </div>
    <ComposerProgress :origin="origin" :draft="draft" :issues="errors" :bound="bound"
      :revision="revision" :source="source" :busy="busy" @inspect="changeTab(4)"/>
    <div class="preview-title flex between">
      <h3 :title="draft.name">{{draft.name}}</h3>
      <div class="seg" aria-label="预览方式">
        <button v-for="([l,icon],i) in tabs" :key="l" :class="{on:tab===i}" :aria-pressed="tab===i" @click="changeTab(i)">
          <component :is="icon" :size="14"/>{{l}}<i v-if="(i===3&&changes)||(i===4&&errors.length)" :class="{warning:i===4}"></i>
        </button>
      </div>
    </div>

    <div class="preview" :class="{inspecting:tab===0&&selected}">
      <ComposerGraph v-if="tab===0" :draft="draft" :selected="selected" :new-ids="newIds" :issues="errors"
                     @select="select" @points="showPoints"/>
      <div v-else-if="tab===1" class="edit">
        <textarea spellcheck="false" class="code" v-model="text" :disabled="busy" aria-label="组态 JSON"></textarea>
        <div class="editor-bar flex">
          <span v-if="problem&&problem.startsWith('JSON')" class="red">{{problem}}</span>
          <span v-else>{{dirty?'文本已修改，解析后更新预览':'JSON 与预览一致'}}</span>
          <button class="btn slim push" @click="syncText" :disabled="busy"><Check/>解析 JSON</button>
        </div>
      </div>
      <ComposerDiff v-else-if="tab===3" :origin="origin" :draft="draft"/>
      <div class="data-view" v-else>
        <div class="filters flex wrap">
          <template v-if="tab===2">
            <label><Search :size="15"/><input type="search" aria-label="筛选测点" placeholder="按设备或测点查找" v-model="query"/></label>
            <span>{{bound}} / {{draft.points.length}} 已绑定</span>
          </template>
          <span v-else :class="errors.length?'orange':'green'"><ShieldCheck :size="14"/> {{errors.length?'发现 '+errors.length+' 项问题':'组态校验通过'}}</span>
          <div class="flex pager push" v-if="pages>1">
            <button class="icon" :disabled="page<=1" @click="page--" title="上一页"><ChevronLeft/></button>
            {{page}} / {{pages}}
            <button class="icon" :disabled="page>=pages" @click="page++" title="下一页"><ChevronRight/></button>
          </div>
        </div>
        <div class="table-box" v-if="tab===2" :key="query+page">
          <table v-if="visible.length">
            <thead><tr><th>测点编号</th><th>设备</th><th>测点</th><th>初值</th><th>状态</th></tr></thead>
            <tbody>
              <tr v-for="(p,i) in visible" :key="i" :class="{picked:p.deviceId&&selected===p.deviceId}" @click="select(p.deviceId)">
                <td :title="p.id"><button :disabled="!p.deviceId" @click.stop="select(p.deviceId)">{{p.id}}</button></td>
                <td>{{p.deviceId||'—'}}</td><td>{{p.name}}</td><td>{{p.value}} {{p.unit}}</td>
                <td><span v-if="hasBinding(p)" class="green"><Link2 :size="14"/> 已绑定</span><span class="orange" v-else><Link2Off :size="14"/> 未绑定</span></td>
              </tr>
            </tbody>
          </table>
          <div v-else class="empty">没有匹配的测点</div>
        </div>
        <div v-else-if="errors.length" class="issues" :key="page">
          <article v-for="issue in visible" :key="issue.id">
            <CircleAlert :size="17" :class="issue.level==='error'?'red':'orange'"/>
            <div><h3>{{issue.title}}</h3><p>{{issue.detail}}</p></div>
            <button v-if="issue.target" class="more" @click="select(issue.target)">查看<ChevronRight :size="14"/></button>
          </article>
        </div>
        <div v-else class="empty"><ShieldCheck class="green" :size="36"/>未发现设备、连线、测点绑定或单位问题</div>
      </div>
    </div>

    <div class="widgets">
      <div class="flex between">
        <h3>页面组件 <small>{{draft.widgets.length}} / {{Object.keys(widgetNames).length}}</small></h3>
        <button class="more cyan" v-if="changes&&tab!==3" @click="changeTab(3)"><GitCompare :size="14"/>对比运行版本</button>
      </div>
      <div class="flex wrap">
        <button v-for="(n,k) in widgetNames" :key="k" :class="{on:draft.widgets.includes(k)}"
                :aria-pressed="draft.widgets.includes(k)" class="btn slim" :disabled="busy" @click="toggle(k)">
          <Check v-if="draft.widgets.includes(k)"/>{{n}}
        </button>
      </div>
    </div>
    <div class="flex bottom">
      <span v-if="changes||dirty">应用时自动保留原版本</span>
      <button class="btn" @click="start('check')" :disabled="busy"><ShieldCheck/>应用并校验</button>
      <button class="btn primary" @click="start('overview')" :disabled="busy"><Play/>应用并运行</button>
    </div>
  </section>
</div>
</template>
<style scoped>
.composer{
  --violet-light:#bba6ff; --corner:10px;
  display:grid; grid-template-columns:clamp(350px,31%,530px) minmax(0,1fr); gap:var(--gap);
}
.composer h2:before{display:none}
.composer h2 svg{color:var(--cyan);filter:drop-shadow(0 0 7px #27cdff63)}
.composer h2 .spark{color:var(--violet-light); fill:#ab94ff3d; filter:drop-shadow(0 0 8px #957fff85)}
.input-area{align-content:stretch; grid-template-rows:auto 1fr}
.input-area .panel,.result,.form-body{display:flex; flex-direction:column; min-width:0}
.form-body{padding:0 var(--pad) var(--pad); gap:12px; flex:1}
.form-body>*,.setup label{min-width:0; overflow-wrap:anywhere}
.form-body p,.issues p{font-size:12px; line-height:1.65}
.request-panel{isolation:isolate; position:relative; overflow:hidden}
.request-panel:after{
  content:''; position:absolute; inset:0; height:auto; border-radius:inherit; box-shadow:none; z-index:-1; pointer-events:none;
  background:radial-gradient(ellipse at 5% 0%,#9d6bff21, transparent 60%),
    linear-gradient(130deg,#809bff0d,transparent 30%,#1c91e70d 80%,transparent);
}
.request-panel .seg.tiny button{height:26px; padding:0 10px; gap:6px}
.request-panel .seg .ai.on{color:#d9cbff; background:linear-gradient(120deg,#8058ed65,#6150b02e); box-shadow:inset 0 0 0 1px #bdaaff57}
.setup{padding:11px 13px; border-radius:var(--corner); border:1px solid #9986fe44; background:#473c9c18; gap:8px; font-size:12px}
.setup input{margin-top:5px; font:13px/1.5 var(--digits),sans-serif; padding:8px 10px}
.setup p{color:#bfb5e9}
.prompt{
  position:relative; border-radius:var(--corner); border:1px solid #6088d06b;
  background:radial-gradient(ellipse at 87% 95%,#416bcd20,transparent 67%),linear-gradient(120deg,#061429d6,#0d2743db);
  box-shadow:inset 0 3px 12px #000b1d75, 0 1px #ffffff1c;
  transition:border-color .25s, box-shadow .25s;
}
.prompt:focus-within{border-color:var(--violet-light); box-shadow:0 0 0 3px #9b77ff12, inset 0 0 24px #7b7eff0f}
.prompt textarea{display:block; padding:13px 15px 6px; background:none; border:0; box-shadow:none; line-height:1.8; min-height:clamp(91px,12.2vh,156px); max-height:44dvh}
.prompt textarea::placeholder{color:#91a9c2}
.prompt .flex{padding:5px 13px 10px; color:var(--dim); font:12px var(--digits)}
.shortcut{display:inline-flex; align-items:center; gap:6px; padding:2px 6px; color:#98bddf; border:1px solid #99b8fa24; border-radius:4px; background:#9ecaff09}
.presets{gap:6px}
.presets button{
  display:flex; align-items:center; gap:5px; padding:6px 8px; border-radius:7px; background:#4384d517;
  border:1px solid #7ca2e334; color:#b7d1eb; font-size:12px;
}
.presets svg{opacity:.7; transition:transform .2s}
.presets button:hover:not(:disabled){color:var(--cyan); border-color:#41c6ff99; background:#148efa26}
.presets button:hover svg{transform:translateX(2px)}
.generate{width:100%; height:42px; letter-spacing:.04em}
.generate svg{width:18px; height:18px}
.generate.cancel{color:#d5c6ff; border-color:#b7a2ff66; background:#7a64dd23}
.feedback{min-height:20px}
.feedback details{margin-top:8px; font-size:12px; color:var(--violet-light)}
.feedback summary{cursor:pointer}
.feedback pre{white-space:pre-wrap; max-height:125px; overflow:auto; padding:10px; margin-top:8px; border-radius:6px; background:#00071060}
.feedback button{font-size:12px; margin-top:8px}
.spin{animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.format{font:500 12px var(--digits); letter-spacing:.05em; color:var(--dim)}
.files .form-body{gap:10px}
.upload-row{
  min-width:0; flex:1; border:1px solid #6aaffa2d; border-radius:var(--corner);
  padding:9px 11px; background:linear-gradient(110deg,#2b85ed13,#04192d66);
  box-shadow:inset 0 1px #ebfaff05; transition:border-color .2s, background .2s;
}
.upload-row:hover{border-color:#52c2ff71; background-color:#107bd20d}
.upload-row label{cursor:pointer}
.upload-row label:focus-visible{outline:2px solid var(--cyan); outline-offset:2px}
.upload-row label[aria-disabled=true]{opacity:.45; cursor:default}
.file-symbol{
  display:grid; place-items:center; flex:none; width:34px; height:34px; color:#72d4ff;
  background:linear-gradient(145deg,#138dff45,#0f57952e); border:1px solid #63cfff40; border-radius:9px;
  box-shadow:inset 0 1px #ffffff1f; transition:color .2s;
}
.imported .file-symbol{color:var(--green); border-color:#25e6be4d; background:#25e6be17}
.file{min-width:0; overflow:hidden}
.file b{font-size:13px; font-weight:500}
.file small{display:block; font-size:11px; color:var(--dim); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:3px}
.result{
  padding:0 var(--pad) var(--pad); container:preview / inline-size; scroll-margin-top:10px;
  min-height:clamp(578px,calc(100dvh - 203px),952px);
}
.result .panel-head{padding:0; justify-content:flex-start; gap:14px}
.draft-state{font-size:12px; color:var(--dim); display:inline-flex; align-items:center; gap:7px}
.draft-state i{display:block; width:6px; height:6px; background:currentColor; border-radius:50%; color:var(--green); box-shadow:0 0 9px currentColor}
.draft-state.pending,.draft-state.pending i{color:var(--orange)}
.preview-title{margin:14px 0}
.preview-title h3{overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#cee5fa}
.preview-title .seg button{gap:5px}
.preview-title .seg i{width:5px; height:5px; display:block; background:var(--cyan); box-shadow:0 0 6px currentColor; border-radius:50%}
.preview-title .seg i.warning{background:var(--orange)}
.preview{
  position:relative; flex:1; min-height:clamp(285px,37vh,450px); overflow:hidden;
  border:1px solid #4cade55c; border-radius:12px; isolation:isolate;
  background:radial-gradient(ellipse 72% 95% at 50% 77%,#0752863d,transparent),#031327bf;
  box-shadow:inset 0 0 28px #0007196b,0 1px #aaddff2a;
}
.preview>*{position:absolute; inset:0; animation:change-view .22s ease-out}
@keyframes change-view{from{opacity:.45; transform:translateY(3px)}}
.edit,.data-view{display:flex; flex-direction:column; min-height:0}
.edit textarea{flex:1; resize:none; border:0; padding:14px 18px; color:#adeaff; background:#04112654; border-radius:0}
.editor-bar,.filters{padding:10px 14px; border-top:1px solid var(--edge); font-size:12px; color:var(--dim)}
.editor-bar span{overflow-wrap:anywhere; max-height:66px; overflow:auto}
.filters{border:0; border-bottom:1px solid var(--edge); gap:8px}
.filters label{flex:1; max-width:260px; min-width:130px; position:relative}
.filters label svg{position:absolute; left:10px; top:50%; transform:translateY(-50%)}
.filters input{padding:5px 8px 5px 32px; font-size:13px}
.pager{font:500 12px var(--digits); gap:3px}
.pager button{width:25px; height:25px}
.issues,.table-box{min-height:0; overflow:auto; flex:1; overscroll-behavior:contain}
.table-box th{position:sticky; top:0}
.table-box .picked td{background:#168cff22}
.table-box td button:hover{color:var(--cyan)}
.issues article{display:grid; grid-template-columns:18px 1fr auto; align-items:start; gap:9px; margin:0 16px; padding:14px 0; border-bottom:1px solid var(--edge); overflow-wrap:anywhere}
.issues h3{font-size:13px; margin-bottom:4px}
.issues button{align-self:center}
.data-view .empty{flex:1}
.widgets{padding:16px 0}
.widgets h3{font-size:14px}
.widgets small{margin-left:6px; font:500 12px var(--digits); color:var(--dim)}
.widgets .wrap{gap:8px; margin-top:11px}
.widgets .btn{padding:0 10px; gap:4px; color:#91abc6; background:#0d213a94; border-color:#5585b544; font-size:12px}
.widgets button.on{background:linear-gradient(130deg,#1d94e62e,#1b80971a); border-color:#3bdfff61; color:#73eaff; box-shadow:inset 0 1px #95e7ff13}
.widgets button:hover:not(:disabled){border-color:#61d7ffbf}
.widgets .btn svg{width:14px}
.bottom{justify-content:flex-end; padding-top:14px; border-top:1px solid var(--edge)}
.bottom span{margin-right:auto; font-size:12px; color:var(--dim)}
@container preview (max-width:760px){
  .preview-title .seg button{padding:0 8px}
  .widgets .wrap{gap:6px}
  .widgets .btn{padding:0 8px}
}
@container preview (max-width:625px){
  .preview-title{flex-wrap:wrap; gap:10px; margin:12px 0}
  .preview-title .seg{width:100%}
  .preview-title .seg button{flex:1; padding:0 5px; height:29px}
  .preview-title h3{font-size:14px}
  .bottom span{display:none}
  .bottom .btn{flex:1}
  .preview{min-height:clamp(358px,52dvh,480px)}
  .preview.inspecting{min-height:clamp(550px,79dvh,695px)}
  .table-box table,.table-box tbody{display:block}
  .table-box thead{display:none}
  .table-box tr{display:grid; grid-template-columns:minmax(0,1fr) auto; padding:8px; border-bottom:1px solid var(--edge)}
  .table-box td{display:block; border:0; max-width:none; padding:4px 6px; font-size:12px}
  .table-box td:nth-child(2){grid-row:3; color:var(--dim)}
  .table-box td:nth-child(3){grid-row:1}
  .table-box td:nth-child(4),.table-box td:last-child{max-width:128px; text-align:right}
  .table-box td:last-child{grid-column:2; grid-row:2}
  .table-box td:nth-child(4){grid-column:2; grid-row:1}
  .issues article{margin:0 12px}
}
@container preview (max-width:420px){
  .result .panel-head{gap:9px}
  .preview-header .more,.draft-state{font-size:11px}
  .preview-header h2{font-size:14px}
  .preview-title .seg button{font-size:12px; height:30px}
  .preview-title .seg svg{display:none}
  .widgets .more{font-size:12px}
  .bottom .btn{font-size:13px; padding:0 6px}
}
@media(min-width:961px) and (max-height:820px){
  .composer{--pad:16px}
  .panel-head{height:48px}
  .form-body,.files .form-body{gap:8px}
  .generate{height:38px}
  .upload-row{padding:7px 10px}
  .preview-title{margin:10px 0}
  .widgets{padding:12px 0}
  .widgets .wrap{margin-top:8px}
  .bottom{padding-top:11px}
}
@media(max-width:960px){
  .composer{grid-template-columns:100%}
  .input-area{grid-template-columns:repeat(2,minmax(0,1fr)); grid-template-rows:auto}
  .result{min-height:642px}
  .composer{--pad:14px}
}
@media(max-width:760px){
  .input-area{grid-template-columns:100%}
  .request-panel .panel-head{gap:6px}
  .generate{height:43px}
}
@media(max-width:410px){
  .request-panel .seg.tiny button{padding:0 7px; font-size:11px}
  .request-panel .seg button svg,.presets button svg{display:none}
  .presets button{padding:7px; font-size:11px}
  .upload-row{padding:8px}
  .upload-row .btn{padding:0 8px}
}
@media(max-width:360px){
  .composer{--pad:11px}
  .upload-row{gap:6px}
  .preview-header h2 svg{display:none}
}
</style>
