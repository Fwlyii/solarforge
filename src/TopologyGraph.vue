<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, useId, watch } from 'vue'
import { Minus, Plus, Scan } from 'lucide-vue-next'
import { layoutGraph } from './layout.js'

const props = defineProps({
  config: { type: Object, required: true },
  selectedId: String,
  compact: Boolean,
  running: { type: Boolean, default: true },
})
const emit = defineEmits(['select'])
const root = ref()
const uid = 'net-' + useId() + '-'
const url = name => 'url(#' + uid + name + ')'
const size = reactive({ width: 0, height: 0 })
const camera = reactive({ x: 0, y: 0, zoom: 1 })
const dragging = ref(false)
const hover = ref('')
const toolbar = computed(() => props.compact ? 36 : 42)
const center = computed(() => ({ x: size.width / 2, y: (size.height - toolbar.value) / 2 }))
const graph = computed(() => {
  const pad = size.width < 500 ? 10 : props.compact ? 16 : 24
  return layoutGraph(props.config.devices, props.config.links,
    size.width - 2 * pad, size.height - toolbar.value - 1.6 * pad)
})
const profile = computed(() => graph.value.p)
const scale = computed(() => graph.value.scale * camera.zoom)
const matrix = computed(() => {
  const tx = center.value.x + camera.x - graph.value.contentW * scale.value / 2
  const ty = center.value.y + camera.y - graph.value.contentH * scale.value / 2
  return 'translate(' + tx + ' ' + ty + ') scale(' + scale.value + ')'
})
const binding = computed(() => {
  const counts = new Map()
  for (const point of props.config.points) {
    const count = counts.get(point.deviceId) ?? { bound: 0, total: 0 }
    count.total++
    if (point.bound) count.bound++
    counts.set(point.deviceId, count)
  }
  return counts
})
const selected = computed(() => hover.value || props.selectedId)
const highlighted = edge => !!selected.value &&
  (edge.a.device.id === selected.value || edge.b.device.id === selected.value)
const tone = edge => edge.a.missing || edge.b.missing ? 'fault' : highlighted(edge) ? 'active' : 'normal'

function iconFor(device) {
  const key = device.type + ' ' + device.name
  if (/汇流|combiner/i.test(key)) return 'box'
  if (/逆变|inverter/i.test(key)) return 'inverter'
  if (/变压|箱变|transformer/i.test(key)) return 'transformer'
  if (/母线|bus(bar)?/i.test(key)) return 'bus'
  if (/配电柜|并网|进线|出线|开关|柜|grid|cabinet|feeder/i.test(key)) return 'switch'
  if (/阵列|光伏|组串|太阳能|solar|PV/i.test(key)) return 'solar'
  if (/储能|电池|battery/i.test(key)) return 'battery'
  return 'module'
}
function label(value, units) {
  const result = []
  let width = 0
  for (const char of String(value ?? '')) {
    width += char.charCodeAt(0) < 128 ? .61 : 1
    if (width > units) return result.slice(0, -1).join('') + '…'
    result.push(char)
  }
  return result.join('')
}
const cards = computed(() => graph.value.nodes.map(node => {
  const { device, key, missing } = node
  const { w, h, strip, icon, label: font } = profile.value
  const count = binding.value.get(device.id)
  const status = count ? '已绑定 ' + count.bound + '/' + count.total + ' 个测点' : '无关联测点'
  return {
    key, missing, id: device.id,
    warn: missing || !count || count.bound < count.total || !node.adjacent.size && !node.inputs.length,
    title: device.name + ' · ' + device.id + (missing ? '' : '\n' + status),
    name: label(device.name, (w - (strip ? icon + 14 : 8)) / font),
    code: label(device.id, (w - (strip ? icon + 34 : 34)) / 11),
    position: 'translate(' + (node.x - w / 2) + ' ' + (node.y - h / 2) + ')',
    image: '#' + uid + (missing ? 'missing' : iconFor(device)),
    transform: 'translate(' + (strip ? 5 : (w - icon) / 2) + ' ' +
      (strip ? (h - icon) / 2 : (h - icon) / 2 - 2) + ') scale(' + (icon / 64) + ')',
  }
}))

function fit() {
  Object.assign(camera, { x: 0, y: 0, zoom: 1 })
}
function transform(zoom, from = center.value, to = from) {
  const next = Math.max(.4, Math.min(Math.max(4, 2.5 / graph.value.scale), zoom))
  for (const axis of ['x', 'y']) {
    const c = center.value[axis]
    const offset = to[axis] - c - (from[axis] - c - camera[axis]) * next / camera.zoom
    const bound = c * (next + .65)
    camera[axis] = Math.min(bound, Math.max(-bound, offset))
  }
  camera.zoom = next
}
function zoomIn() { transform(camera.zoom * 1.25) }
function zoomOut() { transform(camera.zoom / 1.25) }
defineExpose({ fit, zoomIn, zoomOut })
function reveal(id) {
  const { nodes, p, contentW, contentH } = graph.value
  const node = nodes.find(n => n.device.id === id)
  if (!node) return
  const x = (node.x - contentW / 2) * scale.value
  const y = (node.y - contentH / 2) * scale.value
  if (Math.abs(x + camera.x) + p.w / 2 * scale.value > center.value.x ||
      Math.abs(y + camera.y) + p.h / 2 * scale.value > center.value.y) {
    camera.x = -x
    camera.y = -y
  }
}
// Keep the viewport stable when the parent refreshes telemetry values.
watch([() => size.width, () => size.height, () => props.compact,
  () => JSON.stringify([props.config.devices.map(d => d.id), props.config.links])], fit)
watch(() => props.selectedId, reveal)
let observer
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    size.width = entry.contentRect.width
    size.height = entry.contentRect.height
  })
  observer.observe(root.value)
})
onUnmounted(() => observer?.disconnect())

const pointers = new Map()
let tap, lastTap
function point(e) {
  const bounds = root.value.getBoundingClientRect()
  return { x: e.clientX - bounds.left, y: e.clientY - bounds.top }
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
function press(e) {
  if (e.button !== 0) return
  e.currentTarget.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, point(e))
  tap = pointers.size === 1 ? { start: point(e), id: e.target.closest('[data-device]')?.dataset.device } : null
}
function move(e) {
  if (!pointers.has(e.pointerId)) return
  const current = point(e)
  if (tap && distance(tap.start, current) < 4) return
  tap = null
  hover.value = ''
  dragging.value = true
  const previous = pointers.get(e.pointerId)
  pointers.set(e.pointerId, current)
  if (pointers.size === 1) transform(camera.zoom, previous, current)
  if (pointers.size === 2) {
    const other = Array.from(pointers.values()).find(p => p !== current)
    const ratio = distance(current, other) / Math.max(1, distance(previous, other))
    transform(camera.zoom * ratio, middle(previous, other), middle(current, other))
  }
}
function release(e) {
  if (!pointers.delete(e.pointerId)) return
  if (tap && e.type === 'pointerup') {
    if (tap.id) emit('select', tap.id)
    if (lastTap && e.timeStamp - lastTap.time < 330 && distance(lastTap.start, tap.start) < 16) {
      if (camera.zoom > 1.05) fit()
      else transform(Math.max(1.8, 1 / graph.value.scale), tap.start, center.value)
      lastTap = null
    } else lastTap = { ...tap, time: e.timeStamp }
  }
  tap = null
  if (!pointers.size) dragging.value = false
}
function wheel(e) {
  const amount = e.deltaY * (e.deltaMode ? 16 : 1)
  transform(camera.zoom * Math.exp(-Math.min(160, Math.max(-160, amount)) * .0018), point(e))
}
</script>

<template>
  <div ref="root" class="network" :class="{ compact, dragging, paused: !running }">
    <svg class="drawing" aria-label="设备连接拓扑图" @pointerdown="press" @pointermove="move"
         @pointerup="release" @pointercancel="release" @lostpointercapture="release" @wheel.prevent="wheel">
      <defs>
        <linearGradient :id="uid+'surface'" x2="0" y2="1">
          <stop stop-color="#112d46"/><stop offset="1" stop-color="#0b192e"/>
        </linearGradient>
        <linearGradient :id="uid+'lit'" x2="0" y2="1">
          <stop stop-color="#114661"/><stop offset="1" stop-color="#0b2941"/>
        </linearGradient>
        <linearGradient :id="uid+'steel'" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="#e8faff"/><stop offset=".5" stop-color="#9dc8e6"/><stop offset="1" stop-color="#5386af"/>
        </linearGradient>
        <linearGradient :id="uid+'cell'" x1="0" y1="0" x2=".95" y2=".7">
          <stop stop-color="#4acffa"/><stop offset=".44" stop-color="#246bdd"/><stop offset="1" stop-color="#123780"/>
        </linearGradient>
        <linearGradient :id="uid+'copper'">
          <stop stop-color="#bb6438"/><stop offset=".4" stop-color="#ffe4a5"/><stop offset="1" stop-color="#de8742"/>
        </linearGradient>
        <marker v-for="kind of ['normal','active','fault']" :id="uid+kind" :key="kind" markerWidth="8"
                markerHeight="8" markerUnits="userSpaceOnUse" refX="7" refY="4" orient="auto">
          <path d="M0 .4 7 4 0 7.6 1.6 4Z" :fill="kind === 'active' ? '#75f7ff' : kind === 'fault' ? '#ffb455' : '#43bfef'"/>
        </marker>
        <!-- Equipment symbols use a common 64 × 64 drawing space. -->
        <g :id="uid+'solar'" stroke-linejoin="round">
          <path d="M9 47 25 40 56 48 41 56Z" fill="#285786"/>
          <path d="M18 40V47L26 44V32M41 42V53L50 49V31" fill="none" stroke="#88bedb" stroke-width="2.5"/>
          <path d="M4 37 47 48 60 20V24L47 52 4 41Z" fill="#6998c6"/>
          <g transform="matrix(1 .25 -.46 1 17 9)">
            <rect width="43" height="28" :fill="url('cell')" stroke="#d5faff" stroke-width="2"/>
            <path d="M0 9.3H43M0 18.6H43M7 0V28M14 0V28M21.5 0V28M29 0V28M36 0V28" fill="none" stroke="#bceaff" stroke-width=".8"/>
            <path d="M7 0 21 0 4 28H0V14Z" fill="#defaff" opacity=".17"/>
          </g>
        </g>
        <g :id="uid+'box'">
          <path d="M13 12 24 7 52 13 41 19Z" fill="#cbecff"/>
          <path d="M41 19 52 13V46L41 52Z" fill="#3e6999"/>
          <g transform="matrix(1 .25 0 1 13 12)">
            <path d="M5 31V38M11 31V38M17 31V38M23 31V38" stroke="#7aabc7" stroke-width="3.5"/>
            <rect width="28" height="33" rx="1" :fill="url('steel')"/>
            <rect x="2" y="2" width="24" height="28" rx="1" stroke="#578ab5" fill="none"/>
            <rect x="5" y="5" width="18" height="5" fill="#1b456d"/>
            <path d="M7 7.5H12M14 7.5H17" stroke="#4af9de" stroke-width="2"/>
            <path d="M14 13 21 25H7Z" fill="#ffcc66" stroke="#69543e"/>
            <path d="M15 16 12 20H15L13 23" fill="none" stroke="#714115" stroke-width="1.5"/>
          </g>
        </g>
        <g :id="uid+'inverter'">
          <path d="M7 14 21 8 57 15 45 22Z" fill="#d2eeff"/>
          <path d="M45 22 57 15V48L45 55Z" fill="#3f7097"/>
          <path d="M47 26 56 21M47 30 56 25M47 34 56 29M47 38 56 33M47 42 56 37M47 46 56 41" stroke="#102f52" stroke-width="2"/>
          <g transform="matrix(1 .21 0 1 7 14)">
            <path d="M6 31V38M12 31V38M27 31V38M33 31V38" stroke="#789dbc" stroke-width="4"/>
            <rect width="38" height="33" rx="2" :fill="url('steel')"/>
            <rect y="6" width="38" height="12" rx="1" fill="#185380"/>
            <rect x="13" y="8.5" width="13" height="7" rx="1" fill="#072d54"/>
            <path d="M15 12Q17 8 19.5 12T24 12" stroke="#51ffec" stroke-width="1.3" fill="none"/>
            <circle cx="31" cy="12" r="1.3" fill="#65ffe0"/>
            <path d="M6 23H32M6 26H32M6 29H32" stroke="#53789a" stroke-width="1.1"/>
          </g>
        </g>
        <g :id="uid+'transformer'">
          <path d="M4 43 41 53 60 44V48L41 58 4 48Z" fill="#456487"/>
          <path d="M4 43 22 35 60 44 41 53Z" fill="#a8c6e7"/>
          <path d="M11 21 27 13 54 20V44L40 51 11 43Z" fill="#3c698f"/>
          <path d="M44 25 54 20V43L44 48Z" fill="#1b446a"/>
          <path d="M46 27V44M49 25V43M52 23V41" stroke="#6c9cb9" stroke-width="1.5"/>
          <g v-for="i in [0,1,2]" :key="i" :transform="'translate(' + (i*10) + ' ' + (i*2.6) + ')'">
            <rect x="11" y="24" width="9" height="18" rx="2" :fill="url('copper')"/>
            <path d="M11 27H20M11 30H20M11 33H20M11 36H20M11 39H20" stroke="#ae622c" stroke-width="1"/>
          </g>
          <path d="M7 17 23 10 58 18 42 26Z" fill="#cae7ff"/>
          <path d="M7 17 42 26 58 18V23L42 31 7 22Z" fill="#5993bf"/>
          <g v-for="i in [0,1,2]" :key="'cap'+i" :transform="'translate(' + (i*10) + ' ' + (i*2.5) + ')'">
            <path d="M23 16V4" stroke="#717e93" stroke-width="3.5"/>
            <path d="M20 8H26M20 11H26M20 14H26" stroke="#e2f6ff" stroke-width="2"/>
          </g>
        </g>
        <g :id="uid+'switch'">
          <path d="M12 9 26 3 52 9 38 15Z" fill="#dcefff"/>
          <path d="M38 15 52 9V53L38 60Z" fill="#436c93"/>
          <path d="M41 18 49 14V50L41 54Z" fill="#325883"/>
          <g transform="matrix(1 .23 0 1 12 9)">
            <rect width="26" height="45" rx="1" :fill="url('steel')"/>
            <rect x="3" y="3" width="20" height="11" rx="1" fill="#12395d"/>
            <rect x="5" y="5" width="9" height="6" fill="#48bded"/>
            <circle cx="19" cy="7" r="1.5" fill="#4afbd2"/>
            <circle cx="19" cy="11" r="1.5" fill="#fc985b"/>
            <path d="M0 17H26M0 35H26M5 38H21M5 41H21" stroke="#426d91"/>
            <path d="M5 22V29" stroke="#284f77" stroke-width="2"/>
            <path d="M13 21V31M10 22H16M10 30H16" stroke="#315987" stroke-width="1.5"/>
          </g>
        </g>
        <g :id="uid+'bus'">
          <path d="M4 37 19 29 60 38 45 47Z" fill="#96badd"/>
          <path d="M4 37 45 47 60 38V43L45 52 4 42Z" fill="#547da5"/>
          <g v-for="i in [0,1,2]" :key="i" :transform="'translate(' + (3-i*2) + ' ' + i*9 + ')'">
            <path d="M15 18V27M48 26V35" stroke="#7289a6" stroke-width="5"/>
            <path d="M6 14 54 25V30L6 19Z" :fill="['#d49c4c','#3ac5bd','#de7959'][i]"/>
            <path d="M6 14 11 11 59 22 54 25Z" :fill="['#ffe1a4','#aafff1','#ffc7a9'][i]"/>
            <path d="M54 25 59 22V27L54 30Z" fill="#7c766b"/>
          </g>
        </g>
        <g :id="uid+'battery'">
          <path d="M10 15 25 9 54 15 40 22Z" fill="#ceecff"/>
          <path d="M19 14V8M40 17V11" stroke="#94aec9" stroke-width="7"/>
          <path d="M10 15 40 22V56L10 49Z" :fill="url('steel')"/>
          <path d="M40 22 54 15V49L40 56Z" fill="#3f7197"/>
          <path d="M28 24 17 36 24 37 21 47 33 33 26 32Z" fill="#1c6b93"/>
        </g>
        <g :id="uid+'module'">
          <path d="M8 18 32 6 56 18 32 30Z" fill="#beedff"/>
          <path d="M8 18 32 30V57L8 45Z" :fill="url('steel')"/>
          <path d="M32 30 56 18V45L32 57Z" fill="#4279af"/>
          <path d="M16 29 25 33M16 34 25 38M16 39 25 43" stroke="#286089" stroke-width="2.5"/>
          <path d="M37 34 51 27M37 39 51 32" stroke="#58eddc" stroke-width="2"/>
        </g>
        <g :id="uid+'missing'">
          <path d="M32 9 58 54H6Z" fill="#49352c" stroke="#ffb455" stroke-width="3" stroke-linejoin="round"/>
          <path d="M32 26V37M32 45V46" stroke="#ffc872" stroke-width="5" stroke-linecap="round"/>
        </g>
      </defs>
      <g v-if="size.width && size.height" :transform="matrix">
        <g v-for="edge of graph.edges" :key="edge.key" class="wire" :class="tone(edge)" fill="none">
          <path :d="edge.path" stroke-width="7" opacity=".105"/>
          <path :d="edge.path" stroke-width="1.6" :marker-end="url(tone(edge))"/>
          <path v-if="!edge.a.missing && !edge.b.missing && (graph.edges.length <= 120 || highlighted(edge))"
                :d="edge.path" class="pulse" :style="{ animationDelay: -(edge.a.u % 90) * 1.9 / 90 + 's' }"/>
        </g>
        <g v-for="card of cards" :key="card.key" class="unit"
           :class="{ picked: card.id === selectedId, missing: card.missing, warn: card.warn }"
           :transform="card.position" :data-device="card.id" role="button" tabindex="0"
           :aria-label="card.title" :aria-pressed="card.id === selectedId"
           @pointerenter="!dragging && (hover = card.id)" @pointerleave="hover = ''"
           @focus="reveal(card.id)" @keydown.enter.prevent="emit('select', card.id)"
           @keydown.space.prevent="emit('select', card.id)">
          <title>{{ card.title }}</title>
          <rect class="case" :width="profile.w" :height="profile.h" rx="8"
                :fill="url(card.id === selectedId ? 'lit' : 'surface')"/>
          <g :transform="card.transform">
            <ellipse cx="32" cy="52" rx="26" ry="7" fill="#061229" opacity=".6"/>
            <use :href="card.image"/>
          </g>
          <text class="device-name" :text-anchor="profile.strip ? 'start' : 'middle'" :font-size="profile.label"
                :x="profile.strip ? profile.icon+8 : profile.w/2"
                :y="profile.strip ? profile.h/2-4 : profile.h-10">{{ card.name }}</text>
          <text class="device-code" :x="profile.strip ? profile.icon+8 : 10" :y="profile.strip ? profile.h/2+15 : 16">{{ card.code }}</text>
          <g class="lamp" :transform="'translate(' + (profile.w-13) + ' ' + (profile.strip ? profile.h/2+11 : 13) + ')'">
            <circle r="6" opacity=".12"/><circle r="3"/>
          </g>
        </g>
      </g>
    </svg>
    <span v-if="!graph.nodes.length" class="empty">暂无设备，请先导入设备清单</span>
    <div class="controls" role="group" aria-label="拓扑画布操作">
      <button type="button" title="缩小" aria-label="缩小" @click="zoomOut"><Minus :size="16"/></button>
      <button type="button" title="还原缩放" class="ratio" @click="fit">{{ Math.round(camera.zoom*100) }}%</button>
      <button type="button" title="放大" aria-label="放大" @click="zoomIn"><Plus :size="16"/></button>
      <button type="button" title="适应画布" aria-label="适应画布" class="fit" @click="fit"><Scan :size="16"/></button>
    </div>
  </div>
</template>

<style scoped>
.network {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  width: 100%;
  height: 100%;
  user-select: none;
  background: radial-gradient(ellipse at center, #12446b26, transparent 80%),
              radial-gradient(#33709644 .8px, transparent 1px) center/20px 20px;
}
.drawing { display: block; width: 100%; height: 100%; cursor: grab; touch-action: none; }
.wire { stroke: #2595c8; pointer-events: none; transition: stroke .18s; }
.wire.active { stroke: #53ecff; }
.wire.fault { stroke: #f1ac57; stroke-dasharray: 5 4; }
.pulse {
  stroke: #a3f8ff;
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-dasharray: 5 85;
  animation: current-flow 1.9s linear infinite;
  filter: drop-shadow(0 0 3px #00dfff);
}
.paused .pulse { animation-play-state: paused; opacity: .25; }
@keyframes current-flow { to { stroke-dashoffset: -90; } }
.unit { cursor: pointer; outline: none; }
.dragging .drawing, .dragging .unit { cursor: grabbing; }
.case { stroke: #2d5472; stroke-width: 1.2; transition: stroke .18s; }
.unit.missing .case { stroke: #e1a94b; stroke-dasharray: 4 3; }
.unit:hover .case, .unit:focus-visible .case { stroke: #4af4ff; }
.unit.picked .case { stroke: #38e4ff; stroke-width: 1.6; filter: drop-shadow(0 0 6px #05bdfc70); }
.unit text { text-rendering: geometricPrecision; }
.device-name { fill: #e1f4ff; font-weight: 500; }
.picked .device-name { fill: #aefaff; }
.device-code { fill: #93b4ce; font: 11px 'Space Grotesk Variable', monospace; letter-spacing: .35px; }
.lamp { fill: #33e4b2; }
.warn .lamp { fill: #ffb455; }
.controls {
  position: absolute;
  right: 16px;
  bottom: 14px;
  display: flex;
  padding: 2px;
  border-radius: 8px;
  border: 1px solid #31536e;
  background: #091b2eed;
  box-shadow: 0 4px 14px #0003;
}
.controls button {
  display: grid;
  place-items: center;
  color: #adcbe2;
  background: transparent;
  border: 0;
  border-radius: 5px;
  width: 30px;
  height: 28px;
  padding: 0;
  cursor: pointer;
}
.controls .ratio { width: 50px; font: 500 12px 'Space Grotesk Variable', monospace; }
.controls .fit { border-left: 1px solid #2b4861; border-radius: 0 5px 5px 0; }
.controls button:hover, .controls button:focus-visible { background: #14334e; color: #75f4ff; }
.compact .controls { bottom: 9px; right: 10px; }
.compact .controls button { height: 24px; }
.empty { position: absolute; inset: 0; display: grid; place-items: center; color: #91b0c6; font-size: 13px; }
@media (prefers-reduced-motion: reduce) { .pulse { animation: none; } }
</style>
