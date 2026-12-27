<script setup>
import { computed } from 'vue'
import { Box, X, Link2, Link2Off, ArrowRight, ArrowLeft, CircleAlert, MousePointer2 } from 'lucide-vue-next'
import { run } from './runtime'
import TopologyGraph from './TopologyGraph.vue'

const props = defineProps({
  draft: Object, selected: String, newIds: Array, issues: Array,
})
const emit = defineEmits(['select', 'points'])
const devices = computed(() => props.draft.devices.filter(item => item.id === props.selected))
const points = computed(() => props.draft.points.filter(item => item.deviceId === props.selected))
const warning = computed(() => props.issues.find(issue => issue.target === props.selected))
const paths = computed(() => [
  ['上游', ArrowLeft, props.draft.links.filter(link => link.to === props.selected).map(link => link.from)],
  ['下游', ArrowRight, props.draft.links.filter(link => link.from === props.selected).map(link => link.to)],
])
</script>

<template>
  <div class="viewport" @keydown.esc="emit('select', '')">
    <div class="board">
      <TopologyGraph :config="draft" :running="run" :selected-id="selected" :new-ids="newIds" :issues="issues"
                     @select="emit('select', $event)" compact/>
      <div v-if="!selected && draft.devices.length" class="hint">
        <MousePointer2 :size="14"/>选择节点查看属性
      </div>
    </div>
    <aside v-if="selected" :key="selected" aria-label="草稿设备属性">
      <div class="flex between">
        <b class="flex"><Box :size="16" class="cyan"/>设备属性</b>
        <button class="icon" title="关闭设备属性" @click="emit('select', '')"><X/></button>
      </div>
      <div class="scroll">
        <h3>{{ devices.length > 1 ? '设备编号重复' : devices[0]?.name || '缺失设备' }} <small v-if="newIds.includes(selected)" class="green">新增</small></h3>
        <p>{{ selected }} <template v-if="devices.length===1">· {{ devices[0].type }}</template></p>
        <p v-if="warning" class="warning orange"><CircleAlert :size="14"/> {{ warning.detail }}</p>
        <button class="more" title="查看完整测点绑定" @click="emit('points')">
          测点初值 · {{ points.length }} <ArrowRight :size="13"/>
        </button>
        <div v-for="(point, i) in points.slice(0,12)" :key="i" class="value" :title="point.id">
          <Link2 v-if="point.bound && devices.length===1" class="green" :size="13" aria-label="已绑定"/>
          <Link2Off v-else class="orange" :size="13" aria-label="未绑定"/>
          {{ point.name }}
          <span>{{ point.value }} {{ point.unit }}</span>
        </div>
        <p v-if="!points.length">没有关联测点</p>
        <button v-else-if="points.length > 12" class="more cyan" @click="emit('points')">查看全部测点</button>
        <div v-for="[label, icon, ids] in paths" :key="label" class="related flex wrap">
          <component :is="icon" :size="14"/>{{ label }}
          <span v-if="!ids.length">—</span>
          <button v-for="(id, i) in ids" :key="i" class="tag" :disabled="!id" @click="emit('select', id)">{{ id || '空' }}</button>
        </div>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.viewport{display:flex; isolation:isolate}
.board{flex:1; min-width:0; min-height:0; position:relative}
.hint{position:absolute; bottom:15px; left:16px; color:var(--dim); font-size:12px; display:flex; align-items:center; gap:6px; pointer-events:none}
aside{width:clamp(230px,28%,285px); border-left:1px solid #3ac6ff44; display:flex; flex-direction:column; background:linear-gradient(150deg,#1f527569,#0f2945a8); box-shadow:-12px 0 28px #010d222b; animation:slide .22s ease-out}
aside>.flex{padding:6px 8px 6px 15px; border-bottom:1px solid var(--edge); font-size:13px}
.scroll{overflow:auto; overscroll-behavior:contain; padding:14px 15px; font-size:12px; overflow-wrap:anywhere}
.scroll h3{font-size:14px}
.scroll p{margin-top:4px; color:var(--dim)}
.scroll .warning{padding:7px 8px; margin-top:8px; border-radius:6px; line-height:1.6; background:#ffb45c10}
.scroll .more{margin:14px 0 6px; font-size:12px}
.value{display:grid; grid-template-columns:14px auto minmax(30%,1fr); align-items:center; gap:5px; padding:8px 0; border-bottom:1px solid var(--edge)}
.value span{color:var(--cyan); text-align:right; font-family:var(--digits),sans-serif}
.related{font-size:12px; color:var(--dim); gap:6px; margin-top:14px}
.related button{white-space:normal; min-width:0; overflow-wrap:anywhere}
.related button:hover{color:white; border-color:var(--cyan)}
@keyframes slide{from{opacity:.25;transform:translateX(8px)}}
@container preview (max-width:625px){
  .viewport{flex-direction:column}
  aside{width:100%; height:200px; border-left:0; border-top:1px solid var(--edge)}
  .scroll{padding:10px 14px}
  aside>.flex{padding-block:1px}
}
@container preview (max-width:370px){.hint{display:none}}
</style>
