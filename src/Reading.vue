<script setup>
import {ref, watch, onBeforeUnmount} from 'vue'
import {fmt,run} from './runtime'
const props=defineProps({value:Number,digits:{type:Number,default:0}})
const shown=ref(0)
let frame
watch([()=>props.value,run],([v,running],old)=>{
 cancelAnimationFrame(frame)
 if(!running||!Number.isFinite(v)||document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches){shown.value=v;return}
 const from=shown.value??0, start=performance.now(),duration=old?.length?460:780
 function step(t){
   const p=Math.max(0,Math.min(1,(t-start)/duration))
   shown.value=from+(v-from)*(1-(1-p)**3)
   if(p<1)frame=requestAnimationFrame(step)
 }
 frame=requestAnimationFrame(step)
},{immediate:true})
onBeforeUnmount(()=>cancelAnimationFrame(frame))
</script>
<template><span>{{fmt(shown,digits)}}</span></template>
