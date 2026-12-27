<script setup>
import { computed, useId } from 'vue'
const props=defineProps({type:Number,phase:Number})
const uid=useId()
const paths=[
 [2,4,3,9,7,10,8,6,12,13,9,10,8,12,16,14,15,18],
 [4,5,7,6,8,12,11,13,8,10,12,13,9,11,14,13,17,18],
 [8,10,9,8,11,12,10,14,10,8,10,11,15,13,12,16,15,17],
 [3,5,4,6,12,8,6,7,5,8,7,9,16,9,6,8,10,8]
]
const path=computed(()=>paths[props.type].map((y,i)=>(i?'L':'M')+(i*5)+' '+(45-y*2+1.3*Math.sin(props.phase*.5+i))).join(' '))
</script>
<template>
<svg viewBox="0 0 85 50" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient :id="uid" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".37"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
 <path :d="path+'L85 50H0Z'" :fill="'url(#'+uid+')'"/>
 <path stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" :d="path" fill="none"/>
</svg>
</template>
