<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { House, Workflow, ShieldCheck, Folders, Maximize, Minimize, Bell, CircleHelp, Sparkles, Share2, Activity, X } from 'lucide-vue-next'
import { config, page, modal, pending, now, run, tick, issues, isView, viewError, navigate, toast, tell } from './runtime'
import { art } from './art'
import Dashboard from './Dashboard.vue'
import Composer from './Composer.vue'
import Explorer from './Explorer.vue'
import Projects from './Projects.vue'
import Validation from './Validation.vue'
import Dialogs from './Dialogs.vue'
import Station from './Station.vue'

const tabs=[
  ['overview','运行总览',House],['compose','智能组态',Sparkles],['topology','设备拓扑',Workflow],
  ['check','组态校验',ShieldCheck],['projects','项目管理',Folders]
]
const full=ref(false), hidden=ref(document.hidden)
const time=computed(()=>now.value.toTimeString().slice(0,8))
function toggleFull(){
  const action=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
  if(action) action.catch(()=>tell('浏览器未允许全屏'))
  else tell('请通过浏览器菜单开启全屏')
}
function fullscreen(){full.value=!!document.fullscreenElement}
function visibility(){ hidden.value=document.hidden; if(!hidden.value)now.value=new Date() }
let timer
onMounted(()=>{
  document.addEventListener('visibilitychange',visibility)
  document.addEventListener('fullscreenchange',fullscreen)
  timer=setInterval(()=>{if(!hidden.value){now.value=new Date(); if(run.value) tick.value++}},1000)
})
onBeforeUnmount(()=>{
  document.removeEventListener('visibilitychange',visibility)
  document.removeEventListener('fullscreenchange',fullscreen)
  clearInterval(timer)
})
</script>
<template>
<div v-if="viewError" class="empty page-error"><ShieldCheck :size="40"/>{{viewError}}<a href="./">返回主页</a></div>
<div v-else class="shell" :class="{paused:!run,standalone:isView,sleeping:hidden,home:page==='overview'}">
  <div class="sky" aria-hidden="true">
    <img :src="art.alps" alt=""/>
    <div class="shaft"></div>
    <div class="mist"></div>
    <i v-for="i in 26" :key="i" :style="{left:(i*71%99)+'%',top:(i*61%80+15)+'%',animationDelay:-i*1.29+'s'}"></i>
    <svg class="tide" viewBox="0 0 1600 100" preserveAspectRatio="none">
      <defs>
       <linearGradient id="wave" x2="0" y2="1"><stop stop-color="#9fe9ff" stop-opacity=".85"/><stop offset=".23" stop-color="#158eff" stop-opacity=".33"/><stop offset="1" stop-color="#007aff" stop-opacity=".08"/></linearGradient>
      </defs>
      <path d="M-60 54C180 -35 300 124 620 56S1040 33 1200 53S1450 55 1660 12L1660 34C1450 95 1430 99 1200 70S900 6 620 72S180 5 -60 77Z" fill="url(#wave)" stroke="#60d9ff95"/>
      <path d="M-30 23Q380 70 760 27T1600 18" stroke="#509dd870" fill="none"/>
    </svg>
  </div>
  <header class="mast">
    <div class="head inner">
      <button class="brand" @click="navigate('overview')" aria-label="光巡智构 运行总览">
        <svg class="bolt" viewBox="0 0 58 54" aria-hidden="true">
         <defs><linearGradient id="flash" x1="0" x2="1" y1="1" y2=".25"><stop stop-color="#007dff"/><stop offset=".52" stop-color="#00f3ff"/><stop offset="1" stop-color="#9dfbff"/></linearGradient></defs>
         <path d="M45 2 24 24 56 18 42 35 9 52 28 30 2 34 13 16Z" stroke="#47dcff" stroke-width=".8" fill="url(#flash)"/>
         <path d="M45 2 13 16 2 34 17 24Z" fill="#05acfc"/>
         <path d="M56 18 42 35 9 52 34 32Z" fill="#008af2"/>
        </svg>
        <span>SolarForge<small>光巡智构 · 智能能源平台</small></span>
      </button>
      <nav v-if="!isView" aria-label="主导航">
        <button v-for="[id,label,icon] in tabs" :key="id" :class="{active:page===id}" :aria-current="page===id?'page':undefined" @click="navigate(id)">
          <component :is="icon" :size="19"/>{{label}}<i class="warn-dot" v-if="id==='check' && issues.length"></i>
        </button>
      </nav>
      <div class="tools">
        <div class="clock"><b>{{time}}</b></div>
        <button class="btn sharer" v-if="!isView" title="分享页面" @click="modal='share'"><Share2/><span>分享页面</span></button>
        <button class="icon" title="告警中心" @click="modal='alarms'"><Bell/><i v-if="pending.length" class="warning-count">{{pending.length}}</i></button>
        <button class="icon help" title="演示指南" v-if="!isView" @click="modal='help'"><CircleHelp/></button>
        <button class="icon" title="切换全屏" @click="toggleFull"><Minimize v-if="full"/><Maximize v-else/></button>
      </div>
    </div>
    <svg class="mast-line" viewBox="0 0 1600 28" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="rail"><stop stop-color="#215f9c"/><stop offset=".12" stop-color="#42d8ff"/><stop offset=".18" stop-color="#0862a6"/><stop offset=".43" stop-color="#80eaff"/><stop offset=".65" stop-color="#065b91"/><stop offset=".84" stop-color="#53d9ff"/><stop offset="1" stop-color="#4394d1"/></linearGradient></defs>
    <path d="M0 0H1600V5L1574 24H1214Q1206 24 1196 17L1178 6H230L207 17Q199 21 180 21H47Q24 21 0 4Z" fill="#07223bd1" stroke="url(#rail)" stroke-width="1.2"/></svg>
  </header>
  <main class="inner">
    <div class="toolbar" v-if="page!=='overview'">
      <Station/>
      <div class="actions">
        <button class="btn primary" v-if="page!=='compose'" @click="navigate('compose')"><Sparkles/>智能生成</button>
        <button class="btn primary" v-else @click="navigate('overview')"><Activity/>返回总览</button>
      </div>
    </div>
    <Transition name="page" mode="out-in">
      <Dashboard v-if="page==='overview'" :key="config.scene"/>
      <Composer v-else-if="page==='compose'"/>
      <Explorer v-else-if="page==='topology'"/>
      <Validation v-else-if="page==='check'"/>
      <Projects v-else/>
    </Transition>
    <footer><span><i></i> SolarForge <b>/</b> 智能电气组态平台</span><span>模拟数据 · 仅供演示</span></footer>
  </main>
  <Transition name="dialog-appear"><Dialogs v-if="modal"/></Transition>
  <Transition name="fade"><div class="toast" role="status" v-if="toast">{{toast}}<button class="icon" @click="toast=''"><X :size="15"/></button></div></Transition>
</div>
</template>
