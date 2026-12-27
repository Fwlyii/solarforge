<script setup>
import { ref } from 'vue'
import { ChevronsLeftRight } from 'lucide-vue-next'
import { art } from './art'

defineProps({compact:Boolean})
const pos=ref(42)
</script>
<template>
<div class="compare" :class="{compact}">
 <div class="image" :style="{'--split':pos+'%'}">
  <img :src="art.inspection" alt="模拟光伏组件红外热像"/>
  <div class="hotspot" v-show="pos<55"></div>
  <img class="day" :src="art.inspection" alt="模拟光伏组件可见光图像"/>
  <span class="badge">可见光</span><span class="badge ir">红外热像</span>
  <div class="bar"><ChevronsLeftRight :size="26"/></div>
  <input type="range" min="0" max="100" v-model.number="pos" aria-label="滑动比较可见光与红外热像"/>
 </div>
 <small>拖动滑块对比 · AI 生成示意图</small>
</div>
</template>
<style scoped>
.image{position:relative;border-radius:9px;overflow:hidden;width:100%;height:clamp(190px,32vh,310px);border:1px solid #2e4661;background:#07172a;isolation:isolate}
.image img{position:absolute;top:52%;left:-100%;width:200%;height:auto;min-height:100%;transform:translateY(-52%);max-width:none;pointer-events:none}
.image img.day{left:0;clip-path:inset(0 calc(100% - var(--split)/2) 0 0)}
.image input{position:absolute;inset:0;height:100%;opacity:0;cursor:ew-resize;margin:0;padding:0}
.image:focus-within{border-color:var(--cyan)}
.badge{position:absolute;left:9px;top:9px;border-radius:6px;color:#fff;background:#041122ba;backdrop-filter:blur(6px);padding:5px 9px;font-size:11px}
.badge.ir{right:9px;left:auto}
.bar{position:absolute;left:var(--split);height:100%;width:2px;background:#d6f8ff;box-shadow:0 1px 7px #031123a8;display:grid;align-items:center}
.bar svg{transform:translateX(-47%);padding:3px;background:white;color:#133a59;border-radius:50%}
.hotspot{position:absolute;width:30px;height:30px;top:52%;left:55.3%;transform:translate(-50%,-50%);border:1.5px dashed #fff;border-radius:50%;animation:halo 2s infinite}
@keyframes halo{50%{box-shadow:0 0 0 7px #ffdb6855}}
small{display:block;color:var(--dim);font-size:12px;margin:9px 0}
.compact .image{height:157px}
.compact small{font-size:11px}
</style>
