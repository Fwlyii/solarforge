<script setup>
import { ref, computed } from 'vue'
import { Save, FileUp, Download, ChevronRight, History, Search, Clock3, RotateCcw, CirclePlus, ArrowUpRight, FileJson, Share2, PencilLine, FolderOpen } from 'lucide-vue-next'
import { config, storeVersion, versions, exportProject, apply, tell, modal, download, navigate, editJSON } from './runtime'
import { sample, normalize } from './engine'
import { art } from './art'

const query=ref(''),note=ref('')
const scenes=['pv','room'].map(sample)
const history=computed(()=>versions.value.filter(v=>[v.note,v.config.name].some(label=>label.toLowerCase().includes(query.value.trim().toLowerCase()))))
function save(){
 if(storeVersion(note.value.trim()||'手动保存')){note.value='';tell('版本已保存在本机')}
}
async function loadFile(e){
 const f=e.target.files[0]
 e.target.value=''
 if(!f)return
 try{
  if(f.size>3000000) throw Error('文件不能超过 3 MB')
  const next=normalize(JSON.parse((await f.text()).trim()))
  apply(next,'导入项目','check')
  tell('项目已导入，请核对校验结果')
 }catch(err){tell('导入失败 · '+err.message)}
}
</script>
<template>
<div class="stack">
 <section class="panel pad project-bar flex between wrap">
   <div class="flex"><span class="folder"><FolderOpen :size="24"/></span><div><h3>{{config.name}}</h3><p class="muted">当前版本 · 自动保存在此浏览器</p></div></div>
   <div class="flex wrap">
    <button class="btn" @click="editJSON"><PencilLine/>编辑 JSON</button>
    <button class="btn" @click="exportProject"><Download/>导出项目</button>
    <label class="btn primary" tabindex="0" @keydown.enter="$event.target.querySelector('input').click()"><FileUp/>导入项目<input type="file" accept=".json" @change="loadFile"/></label>
   </div>
 </section>
 <div class="project-grid">
  <section class="panel history">
    <div class="panel-head"><h2>本地版本</h2><span class="muted">{{versions.length}} / 20</span></div>
    <form class="flex save" @submit.prevent="save"><input aria-label="版本备注" v-model="note" maxlength="48" placeholder="版本备注，如「答辩前 · 双场景联调」"/><button class="btn primary"><Save/>保存版本</button></form>
    <p class="muted">切换场景、修改配置前会保留快照。仅保留最近 20 个版本，换设备前请导出项目。</p>
    <div class="search flex" v-if="versions.length"><Search :size="16"/><input v-model="query" placeholder="按项目名或备注查找"/></div>
    <div v-if="!history.length" class="empty"><History :size="34"/>{{versions.length?'未找到匹配的版本':'保存第一个版本，随时回到当前状态'}}</div>
    <div v-for="v in history" :key="v.time" class="entry flex wrap">
      <div><h3>{{v.config.name}} <span>{{v.note}}</span></h3><p class="muted">{{new Date(v.time).toLocaleString('zh-CN',{hour12:false})}} · {{v.config.devices.length}} 台设备 · {{v.config.points.length}} 个测点</p></div>
      <button class="icon push" title="下载该版本" @click="download(v.config.name+'-'+v.time+'.json',JSON.stringify(v.config,null,2))"><Download/></button>
      <button class="btn slim" @click="apply(v.config,'还原版本')"><RotateCcw/>还原</button>
    </div>
  </section>
  <section class="panel examples">
    <div class="panel-head"><h2>示例项目</h2><button class="more" @click="navigate('compose')"><CirclePlus :size="15"/>智能组态</button></div>
    <button v-for="s in scenes" :key="s.scene" class="example" @click="apply(s,'载入示例')">
     <img :src="art[s.scene]" alt=""/>
     <div class="flex between"><h3>{{s.name}}</h3><ArrowUpRight class="cyan" :size="17"/></div>
     <p class="muted">{{s.devices.length}} 台设备 · {{s.links.length}} 条连线 · {{s.points.length}} 个测点</p>
    </button>
  </section>
 </div>
</div>
</template>
<style scoped>
.project-bar{gap:20px}.folder{padding:13px;border-radius:10px;background:#0d394e;color:#48ddf1}
h3{overflow-wrap:anywhere}.project-bar h3{font-size:17px}.project-bar label{cursor:pointer}
.project-grid{display:grid;gap:var(--gap);grid-template-columns:minmax(0,1.6fr) minmax(325px,1fr);align-items:start}
.history,.examples{padding:0 var(--pad) var(--pad)}.panel-head{padding:0}
.save{margin:6px 0 10px}.save input{height:38px}.search{position:relative;margin:20px 0 6px}.search svg{position:absolute;left:13px;color:var(--dim)}.search input{padding-left:38px;font-size:13px}
.entry{padding:17px 0;border-bottom:1px solid var(--edge)}.entry:last-child{border:0}.entry h3 span{font-size:13px;color:#6edbea;margin-left:10px;font-weight:400}
.example{width:100%;text-align:left;padding:12px;border:1px solid #243953;border-radius:10px;background:#081426}
.example+.example{margin-top:14px}.example img{width:100%;height:150px;object-fit:contain;background:#011126;border-radius:7px;margin-bottom:12px}.example:hover{border-color:#36def988}
.empty{min-height:255px}
@media(max-width:900px){.project-grid{grid-template-columns:100%}}@media(max-width:480px){.project-bar .btn{font-size:12px;padding:0 9px}.project-bar .btn svg{display:none}}
</style>
