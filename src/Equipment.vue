<script setup>
import { computed } from 'vue'
import { art } from './art'
const props=defineProps({type:String})
const sprite=computed(()=>/汇流|母线/.test(props.type)?'0% 0%':/变压/.test(props.type)?'0% 100%':/并网|电网/.test(props.type)?'100% 100%':'100% 0%')
</script>
<template>
 <span class="equipment" aria-hidden="true" :style="/光伏|阵列/.test(type)?{backgroundImage:'url('+art.panel+')',backgroundSize:'contain'}:{backgroundImage:'url('+art.kit+')',backgroundPosition:sprite}"></span>
</template>
<style scoped>
.equipment{display:inline-block;flex:none;width:54px;aspect-ratio:1;background-size:200% 200%;background-repeat:no-repeat;filter:drop-shadow(0 4px 6px #01122d93)}
</style>
