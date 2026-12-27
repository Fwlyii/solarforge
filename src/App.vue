<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { LayoutDashboard, Workflow, ShieldCheck, Folders, Maximize, Minimize, Bell, CircleHelp, Sparkles, ChevronDown, Check, Share2, Pause, Play, Sun, MousePointer2, Bolt, Activity, CircuitBoard, X } from 'lucide-vue-next'
import { config, page, modal, pending, now, run, tick, issues, isView, viewError, apply, navigate, toast, pv, tell, reading } from './runtime'
import { sample } from './engine'
import { art } from './art'
import Dashboard from './Dashboard.vue'
import Composer from './Composer.vue'
import Explorer from './Explorer.vue'
import Projects from './Projects.vue'
import Validation from './Validation.vue'
import Dialogs from './Dialogs.vue'

const tabs=[
  ['overview','运行总览',LayoutDashboard],['compose','智能组态',Sparkles],['topology','设备拓扑',Workflow],
  ['check','组态校验',ShieldCheck],['projects','项目管理',Folders]
]
const menu=ref(false), full=ref(false)
const date=computed(()=>now.value.toLocaleDateString('sv-SE'))
const time=computed(()=>now.value.toTimeString().slice(0,8))
function toggleFull(){
  const action=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
  if(action) action.catch(()=>tell('浏览器未允许全屏'))
  else tell('请通过浏览器菜单开启全屏')
}
function closeMenu(){menu.value=false}
function esc(e){if(e.key==='Escape'){modal.value='';closeMenu()}}
function fullscreen(){full.value=!!document.fullscreenElement}
let timer
onMounted(()=>{
  document.addEventListener('click',closeMenu)
  document.addEventListener('keydown',esc)
  document.addEventListener('fullscreenchange',fullscreen)
  timer=setInterval(()=>{now.value=new Date(); if(run.value) tick.value++},1000)
})
onBeforeUnmount(()=>{
  document.removeEventListener('click',closeMenu)
  document.removeEventListener('keydown',esc)
  document.removeEventListener('fullscreenchange',fullscreen)
  clearInterval(timer)
})
</script>

<template>
<div v-if="viewError" class="empty page-error"><ShieldCheck :size="40"/>{{viewError}}<a href="./">返回主页</a></div>
<div v-else class="shell" :class="{paused:!run,standalone:isView}">
  <header>
    <div class="head inner">
      <button class="brand" @click="navigate('overview')">
        <img src="/logo.svg" alt=""/><span>光巡智构<small>SOLARFORGE</small></span>
      </button>
      <nav v-if="!isView">
        <button v-for="[id,label,icon] in tabs" :key="id" :class="{active:page===id}" @click="navigate(id)">
          <component :is="icon" :size="17"/>{{label}}<i class="warn-dot" v-if="id==='check' && issues.length"></i>
        </button>
      </nav>
      <div class="tools">
        <div class="clock"><span>{{date}}</span><b>{{time}}</b></div>
        <button class="icon" title="告警中心" @click="modal='alarms'"><Bell/><i v-if="pending.length" class="warn-dot"></i></button>
        <button class="icon help" title="演示指南" v-if="!isView" @click="modal='help'"><CircleHelp/></button>
        <button class="icon" title="切换全屏" @click="toggleFull"><Minimize v-if="full"/><Maximize v-else/></button>
      </div>
    </div>
  </header>
  <main class="inner">
    <div class="toolbar">
      <div class="flex site-info">
        <div class="project-switch">
          <button class="site-name" @click.stop="menu=!isView && !menu" :disabled="isView"><h1>{{config.name}}</h1><ChevronDown v-if="!isView" :size="18"/></button>
          <Transition name="fade"><div v-if="menu" class="drop">
            <div class="muted">切换示例项目</div>
            <button v-for="s in ['pv','room']" :key="s" @click="apply(sample(s),'切换示例')">
              <img :src="art[s]" alt=""/>{{sample(s).name}} <Check v-if="config.name===sample(s).name" class="cyan" :size="16"/>
            </button>
            <button @click="navigate('projects')"><Folders :size="16"/>管理项目与历史版本</button>
          </div></Transition>
        </div>
        <button class="live" :class="{stop:!run}" :title="run?'暂停模拟':'继续模拟'" @click="run=!run">
          <i></i>{{run?'模拟运行':'已暂停'}}<Pause v-if="run" :size="11"/><Play v-else :size="11"/>
        </button>
        <div class="weather flex" v-if="pv"><Sun color="#ffc461" :size="18"/>晴 · 26°C<span v-if="config.points.some(p=>p.kind==='irradiance' && p.bound)">{{Math.round(reading(config.points.find(p=>p.kind==='irradiance'&&p.bound)))}} W/m²</span></div>
        <div class="weather flex" v-else><CircuitBoard :size="17"/>配电场景<span>{{config.devices.length}} 台设备</span></div>
      </div>
      <div class="actions" v-if="!isView">
        <button class="btn" @click="modal='share'"><Share2/>分享页面</button>
        <button class="btn primary" v-if="page!=='compose'" @click="navigate('compose')"><Sparkles/>智能生成</button>
        <button class="btn primary" v-else @click="navigate('overview')"><Activity/>运行总览</button>
      </div>
    </div>
    <Transition name="page" mode="out-in">
      <Dashboard v-if="page==='overview'"/>
      <Composer v-else-if="page==='compose'"/>
      <Explorer v-else-if="page==='topology'"/>
      <Validation v-else-if="page==='check'"/>
      <Projects v-else/>
    </Transition>
    <footer><span><i></i> SolarForge <b>/</b> 智能电气组态平台</span><span>模拟数据 · 仅供演示</span></footer>
  </main>
  <Dialogs v-if="modal"/>
  <Transition name="fade"><div class="toast" role="status" v-if="toast">{{toast}}<button class="icon" @click="toast=''"><X :size="15"/></button></div></Transition>
</div>
</template>
