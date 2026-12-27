<script setup>
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { ScanText, Boxes, Workflow, Radio, ShieldCheck, ShieldAlert, LoaderCircle } from 'lucide-vue-next'

const props = defineProps({
  origin: Object, draft: Object, issues: Array, bound: Number,
  source: String, revision: Number, busy: Boolean,
})
const emit = defineEmits(['inspect'])
function totals(project) {
  return [project.devices.length, project.links.length, project.points.length]
}
const initial = totals(props.origin)
const target = computed(() => totals(props.draft))
const counters = ref(initial)
let frame
watch(target, values => {
  cancelAnimationFrame(frame)
  const from = counters.value
  if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches ||
    values.every((v, i) => from[i] === v)) {
    counters.value = values
    return
  }
  const started = performance.now()
  function update(time) {
    const t = Math.min(1, Math.max(0, (time - started) / 530))
    counters.value = values.map((v, i) => Math.round(v + (from[i] - v) * (1 - t) ** 3))
    if (t < 1) frame = requestAnimationFrame(update)
  }
  frame = requestAnimationFrame(update)
}, { immediate: true })
onBeforeUnmount(() => cancelAnimationFrame(frame))

const warning = computed(() => !!props.issues.length)
const stages = computed(() => [
  ['需求解析', props.busy ? LoaderCircle : ScanText, props.busy ? '等待模型' : props.source],
  ['设备清单', Boxes, counters.value[0], '台'],
  ['拓扑连接', Workflow, counters.value[1], '条'],
  ['测点绑定', Radio, counters.value[2], '点'],
  ['组态校验', warning.value ? ShieldAlert : ShieldCheck, warning.value ? props.issues.length + ' 项待查' : '校验通过'],
])
</script>

<template>
  <!-- 本地引擎同步返回。每次生成后依次照亮实际结果，不模拟额外的请求或等待时间。 -->
  <div class="rail" :class="{ request: busy, replay: revision && !busy }" :key="revision" aria-label="当前组态摘要">
    <div v-for="([title, icon, value, unit], i) of stages" :key="title" class="phase"
         :class="{ alert: i === 4 && warning }" :style="{ '--step': i }">
      <span class="symbol"><component :is="icon" :size="18" :class="{spin: i === 0 && busy}"/></span>
      <div class="legend">
        <small>{{ title }}</small>
        <div v-if="unit" class="number">
          <b v-if="i===3 && bound!==target[2]" class="partial orange">{{bound}} / {{target[2]}}</b>
          <template v-else><b>{{ value }}</b><span>{{ unit }}</span></template>
          <em v-if="initial[i-1] !== target[i-1]" :class="{ less: target[i-1] < initial[i-1] }"
              :title="'运行版本 ' + initial[i-1] + unit">{{ target[i-1] > initial[i-1] ? '+' : '' }}{{ target[i-1] - initial[i-1] }}</em>
        </div>
        <button v-else-if="i === 4 && warning" @click="emit('inspect')">{{ value }} ›</button>
        <strong v-else>{{ value }}</strong>
      </div>
    </div>
  </div>
</template>

<style scoped>
.rail {
  display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); isolation:isolate;
  padding:13px 0; border-block:1px solid var(--edge);
  background:linear-gradient(90deg,transparent,#1778bb0b 20%,#1778bb0c 80%,transparent);
}
.phase {
  --tone:var(--cyan); display:flex; position:relative; align-items:center; justify-content:center;
  gap:clamp(8px, .9vw, 16px); min-width:0; color:var(--tone); transition:opacity .25s;
}
.phase:first-child{--tone:var(--violet,#ac94ff)}
.phase:nth-child(2){--tone:#66bfff}
.phase:last-child{--tone:var(--green)}
.phase.alert{--tone:var(--orange)}
.phase + .phase:before {
  content:''; position:absolute; top:50%; left:-3px; border:solid #79b4d788;
  border-width:1.5px 1.5px 0 0; height:7px; width:7px; transform:translateY(-50%) rotate(45deg);
}
.symbol{
  position:relative; display:grid; place-items:center; width:36px; height:36px;
  border-radius:10px; flex:none; border:1px solid color-mix(in srgb,currentColor 45%,transparent);
  background:linear-gradient(147deg,color-mix(in srgb,currentColor 25%,transparent),#06203e5e 68%,color-mix(in srgb,currentColor 27%,transparent));
  box-shadow:inset 0 1px 1px #e9faff40,0 3px #061938,0 4px color-mix(in srgb,currentColor 35%,transparent);
}
.symbol svg{filter:drop-shadow(0 0 5px color-mix(in srgb,currentColor 55%,transparent))}
.legend{white-space:nowrap}
.legend small{display:block; font-size:12px; color:#adc3dc; margin-bottom:3px}
.legend strong,.legend button,.number{display:flex; height:20px; align-items:center; font-weight:600; font-size:13px}
.legend button{text-decoration:underline; text-decoration-color:color-mix(in srgb,currentColor 50%,transparent); text-underline-offset:4px}
.number{gap:4px; color:var(--fg)}
.number b{font:650 20px/1 var(--digits); font-variant-numeric:tabular-nums}
.number span{color:var(--dim); font-weight:400; font-size:11px; align-self:end}
.number b.partial{font-size:15px}
.number b.partial + em{display:none}
.number em{font:600 11px/1 var(--digits); color:var(--green)}
.number em.less{color:var(--orange)}
.replay .phase{animation:reveal .34s ease-out calc(var(--step) * .13s) backwards}
.replay .symbol:after{
  content:''; position:absolute; inset:-1px; border:1px solid; border-radius:inherit;
  animation:signal .64s ease-out calc(var(--step) * .13s) both;
}
.request .phase:not(:first-child){opacity:.4}
.spin{animation:rotation 1s infinite linear}
@keyframes rotation{to{transform:rotate(1turn)}}
@keyframes reveal{from{opacity:.45;transform:translateY(3px)}}
@keyframes signal{0%{opacity:0}25%{opacity:.85}100%{transform:scale(1.4);opacity:0}}
@container preview (max-width:785px){
  .phase{gap:7px}
  .symbol{width:28px;height:28px;border-radius:8px}
  .symbol svg{width:16px}
  .number b{font-size:18px}
  .number em{font-size:10px}
  .number:has(em) span{display:none}
}
@container preview (max-width:625px){
  .phase{flex-direction:column; gap:8px; text-align:center}
  .legend strong,.legend button,.number{justify-content:center; font-size:12px}
  .legend small{font-size:11px}
  .phase + .phase:before{top:14px}
  .number{gap:2px}
}
@container preview (max-width:408px){
  .legend strong,.legend button{font-size:11px}
  .number b{font-size:16px}
  .number b.partial{font-size:10px;letter-spacing:-.3px}
  .number span,.number em{display:none}
  .phase + .phase:before{width:5px; height:5px}
}
@media(prefers-reduced-motion:reduce){.rail *,.rail *:after{animation:none!important}}
</style>
