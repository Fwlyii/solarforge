<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, useId, watch } from 'vue'
import { Minus, Plus, Scan, Route, LocateFixed } from 'lucide-vue-next'
import { layoutGraph } from './layout.js'

const props = defineProps({
  config: { type: Object, required: true },
  selectedId: String,
  compact: Boolean,
  running: { type: Boolean, default: true },
  issues: { type: Array, default: () => [] },
  focusedIssue: Object,
  newIds: { type: Array, default: () => [] },
})
const emit = defineEmits(['select'])
const root = ref()
const uid = 'net-' + useId() + '-'
const url = name => 'url(#' + uid + name + ')'
const size = reactive({ width: 0, height: 0 })
const camera = reactive({ x: 0, y: 0, zoom: 1 })
const dragging = ref(false)
const hover = ref('')
const trace = ref(false)
const visible = ref(true)
const awake = ref(!document.hidden)
const toolbar = computed(() => props.compact ? 36 : 42)
const center = computed(() => ({ x: size.width / 2, y: (size.height - toolbar.value) / 2 }))
// Empty endpoints must be visible as broken references, never as working devices.
// Only the view receives these placeholders; the user's links are unchanged.
const links = computed(() => props.config.links.map(({from,to}) => ({from:from || '空',to:to || '空'})))
const graph = computed(() => {
  const pad = size.width < 500 ? 10 : props.compact ? 16 : 24
  return layoutGraph(props.config.devices, links.value,
    size.width - 2 * pad, size.height - toolbar.value - 1.6 * pad)
})
const profile = computed(() => graph.value.p)
const plate = computed(() => {
  const { w, h } = profile.value
  return 'M12 0H' + (w-7) + 'Q' + w + ' 0 ' + w + ' 7V' + (h-12) + 'L' + (w-12) +
    ' ' + h + 'H7Q0 ' + h + ' 0 ' + (h-7) + 'V12Z'
})
const dense = computed(() => graph.value.nodes.length > 90 || graph.value.edges.length > 120)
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
const selected = computed(() => props.selectedId || hover.value)
const fresh = computed(() => new Set(props.newIds))
const linkKey = (from, to) => JSON.stringify([from, to])
const diagnostics = computed(() => {
  const devices = new Map(), wires = new Map()
  let focused = null
  for (const issue of props.issues) {
    if (devices.get(issue.target) !== 'error') devices.set(issue.target, issue.level)
    const index = issue.id.match(/^(?:link-(?:from|to)|loop|duplicate-link)-(\d+)$/)?.[1]
    const link = links.value[index]
    if (!link) continue
    const key = linkKey(link.from, link.to)
    if (issue.level === 'error' || !wires.has(key)) wires.set(key, issue.level)
    if (issue.id === props.focusedIssue?.id) focused = { ...link, key }
  }
  return { devices, wires, focused }
})
// Trace each direction independently. A shared collector must not cause a
// sibling feeder to appear upstream of the selected inverter.
const vicinity = computed(() => {
  const nodes = new Set(), paths = new Set()
  const start = graph.value.nodes.find(n => n.device.id === selected.value)
  if (start) {
    nodes.add(start.device.id)
    for (const [direction, end] of [['inputs','a'],['outputs','b']]) {
      const pending = [start], visited = new Set(pending)
      while (pending.length) {
        const node = pending.pop()
        for (const edge of node[direction]) {
          const next = edge[end]
          paths.add(edge.key)
          nodes.add(next.device.id)
          if (trace.value && !visited.has(next)) {
            visited.add(next)
            pending.push(next)
          }
        }
      }
    }
  }
  if (diagnostics.value.focused) {
    nodes.add(diagnostics.value.focused.from)
    nodes.add(diagnostics.value.focused.to)
  }
  return { nodes, paths, start }
})
const wires = computed(() => {
  const base = [], active = [], alerts = []
  let effects = 0
  for (const e of graph.value.edges) {
    const key = linkKey(e.a.device.id, e.b.device.id)
    const level = diagnostics.value.wires.get(key)
    const broken = e.a.missing || e.b.missing || e.a === e.b
    const fault = broken || level === 'error'
    const warning = !fault && (level === 'warning' || e.back)
    const pointed = key === diagnostics.value.focused?.key
    const lit = vicinity.value.paths.has(e.key) || pointed
    const tone = fault ? 'fault' : warning ? 'warning' : lit ? 'active' : 'normal'
    const flow = !fault && !warning && (!dense.value || lit && effects++ < 30)
    const group = lit && (fault || warning) ? alerts : lit ? active : base
    group.push({
      key: e.key, path:e.path, tone, flow, lit, pointed,
      delay: -(e.a.u % 72) * 1.5 / 72 + 's',
      faded: !!vicinity.value.start && !lit && tone === 'normal',
    })
  }
  // Paint the selected branch above coincident parallel segments.
  return base.concat(active, alerts)
})

function iconFor(device) {
  const key = device.type + ' ' + device.name
  if (/汇流|combiner/i.test(key)) return 'box'
  if (/逆变|inverter/i.test(key)) return 'inverter'
  if (/变压|箱变|transformer/i.test(key)) return 'transformer'
  if (/母线|bus(bar)?/i.test(key)) return 'bus'
  if (/并网|grid/i.test(key)) return 'grid'
  if (/进线|incomer/i.test(key)) return 'incoming'
  if (/配电柜|出线|开关|柜|cabinet|feeder/i.test(key)) return 'switch'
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
  const severity = diagnostics.value.devices.get(device.id)
  return {
    key, missing, id: device.id,
    error: missing || severity === 'error',
    warn: severity === 'warning' || !count || count.bound < count.total || !node.adjacent.size && !node.inputs.length,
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
// Keep both endpoints and the affected device in view when validation
// resolves an invalid name to a different, existing equipment ID.
function locate() {
  if (!size.width || !size.height || !props.selectedId) return
  const { focused } = diagnostics.value
  const ids = new Set([props.selectedId, focused?.from, focused?.to])
  const { nodes, p, contentW, contentH, scale } = graph.value
  const targets = nodes.filter(n => ids.has(n.device.id))
  if (!targets.length) return
  const x = targets.map(n => n.x), y = targets.map(n => n.y)
  const width = Math.max(...x) - Math.min(...x) + p.w + 48
  const height = Math.max(...y) - Math.min(...y) + p.h + 48
  const z = Math.max(scale, Math.min(1.5, 2 * center.value.x / width, 2 * center.value.y / height))
  camera.zoom = z / scale
  camera.x = (contentW - Math.max(...x) - Math.min(...x)) * z / 2
  camera.y = (contentH - Math.max(...y) - Math.min(...y)) * z / 2
}
defineExpose({ fit, zoomIn, zoomOut, locate })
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
  () => JSON.stringify([props.config.devices.map(d => d.id), props.config.links])], () => {
  fit()
  if (props.focusedIssue) locate()
})
watch(() => props.selectedId, reveal)
watch(() => props.focusedIssue?.id, id => id ? locate() : fit())
let observer, viewport
function visibility() { awake.value = !document.hidden }
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    size.width = entry.contentRect.width
    size.height = entry.contentRect.height
  })
  observer.observe(root.value)
  if (typeof IntersectionObserver !== 'undefined') {
    viewport = new IntersectionObserver(([entry]) => { visible.value = entry.isIntersecting })
    viewport.observe(root.value)
  }
  document.addEventListener('visibilitychange', visibility)
})
onUnmounted(() => {
  observer?.disconnect()
  viewport?.disconnect()
  document.removeEventListener('visibilitychange', visibility)
})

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
  <div ref="root" class="network" :class="{ compact, dragging, dense, sleeping: !running || !awake || !visible }">
    <svg class="drawing" aria-label="设备连接拓扑图" @pointerdown="press" @pointermove="move"
         @pointerup="release" @pointercancel="release" @lostpointercapture="release" @wheel.prevent="wheel">
      <defs>
        <path :id="uid+'plate'" :d="plate"/>
        <linearGradient :id="uid+'surface'" x1=".2" y1="0" x2=".5" y2="1">
          <stop stop-color="#2e577e"/><stop offset=".08" stop-color="#1b405f"/>
          <stop offset=".55" stop-color="#102e4c"/><stop offset=".96" stop-color="#0b2037"/>
          <stop offset="1" stop-color="#224769"/>
        </linearGradient>
        <linearGradient :id="uid+'lit'" x2="0" y2="1">
          <stop stop-color="#307ab1"/><stop offset=".11" stop-color="#115b86"/>
          <stop offset=".76" stop-color="#0a3b68"/><stop offset=".96" stop-color="#123d5c"/>
          <stop offset="1" stop-color="#1586b9"/>
        </linearGradient>
        <linearGradient :id="uid+'chrome'" x2=".65" y2="1">
          <stop stop-color="#ccf7ff"/><stop offset=".15" stop-color="#6899b8"/>
          <stop offset=".5" stop-color="#295278"/><stop offset=".9" stop-color="#5088b6"/>
          <stop offset="1" stop-color="#a3d4ff"/>
        </linearGradient>
        <linearGradient :id="uid+'rim'">
          <stop stop-color="#5f8dae"/><stop offset=".08" stop-color="#12304e"/>
          <stop offset=".29" stop-color="#2a6081"/><stop offset=".61" stop-color="#0b233b"/>
          <stop offset=".89" stop-color="#284c73"/><stop offset="1" stop-color="#a3daff"/>
        </linearGradient>
        <linearGradient :id="uid+'shine'" x2=".85" y2=".45">
          <stop stop-color="white" stop-opacity=".25"/><stop offset=".12" stop-color="#caeeff" stop-opacity="0"/>
          <stop offset=".59" stop-color="#bedfff" stop-opacity="0"/><stop offset=".92" stop-color="#d2f7ff" stop-opacity=".06"/>
          <stop offset=".93" stop-color="#bfeeff" stop-opacity="0"/>
        </linearGradient>
        <radialGradient :id="uid+'pad'">
          <stop stop-color="#4293dc" stop-opacity=".08"/><stop offset=".73" stop-color="#23b3ff" stop-opacity=".21"/>
          <stop offset="1" stop-color="#38eaff" stop-opacity=".62"/>
        </radialGradient>
        <linearGradient :id="uid+'steel'" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="#efffff"/><stop offset=".32" stop-color="#9dc8e6"/><stop offset=".48" stop-color="#e4f3ff"/>
          <stop offset=".65" stop-color="#a3cfe9"/><stop offset="1" stop-color="#5386af"/>
        </linearGradient>
        <linearGradient :id="uid+'cell'" x1="0" y1="0" x2=".95" y2=".7">
          <stop stop-color="#4acffa"/><stop offset=".44" stop-color="#246bdd"/><stop offset="1" stop-color="#123780"/>
        </linearGradient>
        <linearGradient :id="uid+'copper'">
          <stop stop-color="#bb6438"/><stop offset=".4" stop-color="#ffe4a5"/><stop offset="1" stop-color="#de8742"/>
        </linearGradient>
        <marker v-for="kind of ['normal','active','fault','warning']" :id="uid+kind" :key="kind" markerWidth="8"
                markerHeight="8" markerUnits="userSpaceOnUse" refX="7" refY="4" orient="auto">
          <path d="M0 .4 7 4 0 7.6 1.6 4Z" :fill="{ active:'#bcffff', fault:'var(--red)', warning:'var(--orange)', normal:'#52cbff' }[kind]"/>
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
        <g :id="uid+'grid'" stroke-linejoin="round">
          <path d="M5 49 14 45 53 46 61 50 41 59Z" :fill="url('rim')"/>
          <path d="M9 48 26 6 43 48M16 32 37 32M10 19 26 7 43 19ZM6 29 26 18 47 29Z" fill="none" stroke="#bceaff" stroke-width="2"/>
          <path d="M12 45 33 25 24 14 20 25 40 45M14 40H38M10 19V23M43 19V23M6 29V33M47 29V33" fill="none" stroke="#66bef5" stroke-width="1.5"/>
          <use :href="'#'+uid+'switch'" transform="translate(27 23) scale(.59)"/>
        </g>
        <g :id="uid+'incoming'">
          <use :href="'#'+uid+'switch'" transform="translate(11 0) scale(.9)"/>
          <use :href="'#'+uid+'switch'" transform="translate(-4 11) scale(.84)"/>
          <path d="M10 44H24L18 37M24 44 18 50" stroke="#034273" stroke-width="2.4" fill="none"/>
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
        <!-- Panning and pinching move one group, even for large imports. -->
        <g v-memo="[wires, cards, dense, selectedId, vicinity, fresh, focusedIssue]">
        <g v-for="edge of wires" :key="edge.key" class="wire" fill="none"
           :class="[edge.tone, { lit:edge.lit, faded:edge.faded, pointed:edge.pointed }]" :style="{'--delay':edge.delay}">
          <path v-if="!dense || edge.lit" :d="edge.path" class="sleeve"/>
          <path :d="edge.path" class="core" :marker-end="url(edge.tone)"/>
          <path v-if="edge.flow && edge.lit" :d="edge.path" class="pulse trail"/>
          <path v-if="edge.flow" :d="edge.path" class="pulse"/>
        </g>
        <g v-for="card of cards" :key="card.key + ':' + card.id" class="unit"
           :class="{
             picked: card.id === selectedId, missing: card.missing, warn: card.warn, error:card.error,
             neighbor: vicinity.nodes.has(card.id) && card.id !== selectedId, fresh:fresh.has(card.id),
             distant: !!vicinity.start && !vicinity.nodes.has(card.id) && !fresh.has(card.id),
           }"
           :transform="card.position" :data-device="card.id" role="button" tabindex="0"
           :aria-label="card.title" :aria-pressed="card.id === selectedId"
           @pointerenter="!dragging && !selectedId && (hover = card.id)" @pointerleave="hover = ''"
           @focus="reveal(card.id)" @keydown.enter.prevent="emit('select', card.id)"
           @keydown.space.prevent="emit('select', card.id)">
          <title>{{ card.title }}</title>
          <g class="chassis">
            <use v-if="!dense" :href="'#'+uid+'plate'" y="6" fill="#020b18" opacity=".62"/>
            <use :href="'#'+uid+'plate'" y="3" :fill="url('rim')"/>
            <use :href="'#'+uid+'plate'" class="case" :stroke="url('chrome')"
                 :fill="url(card.id === selectedId ? 'lit' : 'surface')"/>
            <use v-if="!dense" :href="'#'+uid+'plate'" :fill="url('shine')"/>
            <path v-if="!dense" class="glint" :d="'M2 25V13L13 2H'+profile.w*.65" fill="none" stroke="#d0f9ff" opacity=".35"/>
            <path v-if="!dense || card.id === selectedId"
                  :d="'M'+(profile.w*.25)+' '+(profile.h+1)+'h'+(profile.w*.5)" class="base-light"/>
            <g :transform="card.transform">
              <ellipse cx="32" cy="53" rx="30" ry="8" :fill="url('pad')"/>
              <ellipse cx="32" cy="52" rx="24" ry="5.8" fill="#061229" opacity=".65"/>
              <use :href="card.image" class="equipment"/>
            </g>
            <text class="device-name" :text-anchor="profile.strip ? 'start' : 'middle'" :font-size="profile.label"
                  :x="profile.strip ? profile.icon+8 : profile.w/2"
                  :y="profile.strip ? profile.h/2-4 : profile.h-10">{{ card.name }}</text>
            <text class="device-code" :x="profile.strip ? profile.icon+8 : 12" :y="profile.strip ? profile.h/2+15 : 16">{{ card.code }}</text>
            <g class="lamp" :transform="'translate(' + (profile.w-14) + ' ' + (profile.strip ? profile.h/2+10 : 14) + ')'">
              <circle r="6.4" opacity=".16"/><circle r="3.5"/><circle r="1.5" fill="white" opacity=".67"/>
            </g>
          </g>
          <g v-if="card.id === selectedId && focusedIssue" :key="focusedIssue.id" class="target-ring">
            <use :href="'#'+uid+'plate'" fill="none" stroke-width="1.5" stroke-dasharray="12 7"/>
          </g>
        </g>
        </g>
      </g>
    </svg>
    <span v-if="!graph.nodes.length" class="empty">暂无设备，请先导入设备清单</span>
    <button v-if="!compact && vicinity.start" type="button" class="trace" :aria-pressed="trace"
            :title="trace ? '返回相邻设备高亮' : '追踪选中设备的全部上游和下游连接'" @click="trace = !trace">
      <Route :size="15"/>{{ trace ? '仅看相邻' : '追踪全链路' }}
    </button>
    <div class="controls" role="group" aria-label="拓扑画布操作">
      <button v-if="!compact && vicinity.start" type="button" title="聚焦选中设备" aria-label="聚焦选中设备" @click="locate"><LocateFixed :size="16"/></button>
      <button type="button" title="缩小" aria-label="缩小" @click="zoomOut"><Minus :size="16"/></button>
      <button type="button" title="还原缩放" class="ratio" @click="fit">{{ Math.round(camera.zoom*100) }}%</button>
      <button type="button" title="放大" aria-label="放大" @click="zoomIn"><Plus :size="16"/></button>
      <button type="button" title="适应画布" aria-label="适应画布" class="fit" @click="fit"><Scan :size="16"/></button>
    </div>
  </div>
</template>

<style scoped>
.network {
  --wire: #39b7ef;
  --glass: linear-gradient(135deg,#244867e8,#102940ec 56%,#0a2139ec);
  position: relative;
  isolation: isolate;
  overflow: hidden;
  width: 100%;
  height: 100%;
  user-select: none;
  background:
    radial-gradient(ellipse at 50% 48%,#138ad31a,transparent 70%),
    radial-gradient(ellipse at 50% 110%,#277acc22,transparent 65%),
    radial-gradient(#76cbff2e .8px,transparent 1px) center/24px 24px,
    linear-gradient(156deg,#10365380,#06192ad6 38%,#091f33e0);
  box-shadow: inset 0 10px 30px #010b1940;
}
.network::before {
  content: '';
  z-index: -1;
  position:absolute;
  inset:-50% -120% -25%;
  transform:perspective(650px) rotateX(51deg);
  background: linear-gradient(#3996d51c 1px,transparent 1px) center/100% 46px,
              linear-gradient(90deg,#3996d519 1px,transparent 1px) center/46px 100%;
  opacity:.82;
  pointer-events:none;
}
.drawing { display:block; width:100%; height:100%; cursor:grab; touch-action:none; }
.wire { color:var(--wire); stroke:currentColor; pointer-events:none; transition:opacity .22s,color .2s; }
.sleeve { stroke-width:7px; opacity:.13; }
.core { stroke-width:1.65px; }
.wire.faded { opacity:.49; }
.wire.active { color:var(--cyan); }
.wire.lit .core { stroke-width:2.5px; }
.wire.lit .sleeve { stroke-width:8px; opacity:.2; }
.wire.fault { color:var(--red); }
.wire.warning { color:var(--orange); }
.wire.fault .core,.wire.warning .core { stroke-width:2.35px;stroke-dasharray:6 4; }
.wire.pointed .core { stroke-width:3px; }
.wire.pointed .sleeve { animation:signal 1.3s ease-out; }
.pulse {
  stroke:#b9f7ff;
  stroke-width:2.45;
  stroke-linecap:round;
  stroke-dasharray:2 70;
  animation:current-flow 1.5s linear infinite;
  animation-delay:var(--delay);
}
.lit .pulse { stroke-width:3.3; stroke:white; }
.lit .trail { stroke:var(--cyan); stroke-width:5; stroke-dasharray:12 60; opacity:.5; animation-delay:calc(var(--delay) + .18s); }
.sleeping .pulse { animation-play-state:paused; }
@keyframes current-flow { to { stroke-dashoffset:-72; } }
@keyframes signal { from { opacity:.45;stroke-width:11px } }
.unit { --accent:var(--wire); --led:var(--green); cursor:pointer; outline:none; transition:opacity .22s; }
.unit.distant:not(:hover,:focus-visible,.error,.warn) { opacity:.76; }
.dragging .drawing,.dragging .unit { cursor:grabbing; }
.chassis,.target-ring,.equipment { transform-box:fill-box; transform-origin:center; }
.chassis { transition:transform .2s; }
.equipment { transition:transform .28s cubic-bezier(.2,.9,.35,1.3); }
.case { stroke-width:1.2; transition:stroke .2s; }
.base-light { stroke:var(--accent); stroke-width:1.5; stroke-linecap:round; opacity:.38; }
.unit.neighbor { --accent:#50caff; }
.unit.fresh { --accent:var(--green); }
.unit.picked { --accent:var(--cyan); }
.unit.warn { --led:var(--orange); --accent:var(--orange); }
.unit.error { --led:var(--red); --accent:var(--red); }
.unit.missing .case { stroke-dasharray:5 4; }
.unit:is(.neighbor,.picked,.fresh,.warn,.error) .case { stroke:var(--accent); }
.unit:is(.neighbor,.picked,.fresh,.warn,.error) .base-light { opacity:1; }
.unit.picked .case { stroke-width:1.8; filter:drop-shadow(0 0 7px color-mix(in srgb,var(--accent) 43%,transparent)); }
.unit.picked .base-light { stroke-width:2.3; }
.unit.picked .equipment { transform:translateY(-2px) scale(1.05); }
.unit:is(:hover,:focus-visible) .case { stroke:#b8faff; }
@media(hover:hover){
  .network:not(.dragging) .unit:hover .chassis { transform:translateY(-1.5px); }
  .unit:hover .equipment { transform:translateY(-3px) scale(1.07); }
}
.target-ring { stroke:var(--accent); pointer-events:none; opacity:0; animation:acquire 1.14s ease-out; }
@keyframes acquire { 0% { transform:scale(1.42);opacity:0 } 40% { transform:scale(1.15);opacity:1 } 85% { transform:scale(1.05);opacity:.7 } }
.network:not(.dense) .fresh .chassis { animation:new-device .55s ease-out; }
@keyframes new-device { from { opacity:.5;transform:translateY(-5px) scale(.96) } }
.dense .unit,.dense .wire,.dense .case { transition:none; }
.unit text { text-rendering:geometricPrecision; }
.device-name { fill:var(--fg);font-weight:500; }
.picked .device-name { fill:white; }
.device-code { fill:#b1cee7; font:500 11px var(--digits); letter-spacing:.28px; }
.picked .device-code { fill:#deffff; }
.lamp { fill:var(--led);transition:fill .25s; }
.controls,.trace {
  position:absolute;
  bottom:12px;
  display:flex;
  align-items:center;
  height:33px;
  padding:2px;
  border-radius:8px;
  border:1px solid #416a8b;
  background:var(--glass);
  box-shadow:0 4px 13px #010f2180,inset 0 1px #b2eeff1f;
}
.controls { right:15px; }
.trace { left:15px; color:#b4d5ed; padding:0 11px; gap:6px; font-size:12px; }
.trace[aria-pressed=true],.trace:hover { border-color:var(--cyan); color:var(--cyan); }
.controls button {display:grid;place-items:center;color:#bcdbf2;background:transparent;border:0;border-radius:5px;width:30px;height:27px;padding:0;cursor:pointer}
.controls .ratio { width:50px;font:600 12px var(--digits); }
.controls .fit { border-left:1px solid #385976;border-radius:0 5px 5px 0; }
.controls button:hover,.controls button:focus-visible { background:#235475;color:#75f4ff; }
.compact .controls { bottom:8px;right:10px;height:29px; }
.compact .controls button { height:23px; }
.empty { position:absolute;inset:0;display:grid;place-items:center;color:var(--dim);font-size:13px; }
@media(max-width:440px){
  .controls{right:9px}.trace{left:9px;padding:0 8px;font-size:11px;gap:4px}.controls .ratio{width:42px}
}
@media(max-width:355px){.trace svg{display:none}.controls button{width:27px}}
@media(prefers-reduced-motion:reduce) {
  .pulse,.wire.pointed .sleeve,.target-ring,.network:not(.dense) .fresh .chassis { animation:none; }
  .unit,.chassis,.equipment,.wire,.case { transition:none; }
}
</style>
