<script setup>
import {ref,onMounted,onBeforeUnmount} from 'vue'
import {Sun, CircuitBoard, ChevronDown, Check, Folders, Pause, Play} from 'lucide-vue-next'
import {config,pv,isView,run,reading,apply,navigate} from './runtime'
import {art} from './art'
import {sample} from './engine'
defineProps({compact:Boolean})
const menu=ref(false)
const samples=['pv','room'].map(sample)
function close(){menu.value=false}
function escape(e){if(e.key==='Escape')close()}
onMounted(()=>{document.addEventListener('click',close);document.addEventListener('keydown',escape)})
onBeforeUnmount(()=>{document.removeEventListener('click',close);document.removeEventListener('keydown',escape)})
</script>
<template>
<div class="flex site-info" :class="{'station-compact':compact}">
  <div class="project-switch">
    <button class="site-name" @click.stop="menu=!isView && !menu" :disabled="isView" :aria-expanded="menu" :title="config.name"><component :is="compact?'span':'h1'">{{config.name}}</component><ChevronDown v-if="!isView" :size="16"/></button>
    <Transition name="fade"><div v-if="menu" class="drop">
      <div class="muted">切换示例项目</div>
      <button v-for="s in samples" :key="s.scene" @click="apply(s,'切换示例')">
        <img :src="art[s.scene]" alt=""/>{{s.name}} <Check v-if="config.name===s.name" class="cyan" :size="16"/>
      </button>
      <button @click="navigate('projects')"><Folders :size="16"/>管理项目与历史版本</button>
    </div></Transition>
  </div>
  <button class="live" :class="{stop:!run}" :title="run?'暂停模拟':'继续模拟'" @click="run=!run">
    <i></i>{{run?'模拟运行':'已暂停'}}<Pause v-if="run" :size="11"/><Play v-else :size="11"/>
  </button>
  <div class="weather flex" v-if="pv"><Sun color="#ffd45c" fill="#ffbd19" :size="19"/>晴 26°C<span v-if="!compact && config.points.some(p=>p.kind==='irradiance' && p.bound)">{{Math.round(reading(config.points.find(p=>p.kind==='irradiance'&&p.bound)))}} W/m²</span></div>
  <div class="weather flex" v-else><CircuitBoard :size="17"/>配电场景</div>
</div>
</template>
