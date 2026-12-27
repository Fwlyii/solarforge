<script setup>
import { computed, ref, watch } from 'vue'
import { ArrowRight, GitCompare, ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { widgetNames } from './runtime'

const props = defineProps({ origin: Object, draft: Object })
const category = ref('全部'), page = ref(1)
const size = 40

// 同一编号可能出现在有校验问题的表中。按出现顺序匹配，避免重复记录被 Map 覆盖。
function indexed(rows) {
  const entries = new Map(), occurrences = new Map()
  for (const row of rows) {
    const id = row.id ?? JSON.stringify([row.from, row.to])
    const index = (occurrences.get(id) || 0) + 1
    occurrences.set(id, index)
    entries.set(JSON.stringify([id, index]), row)
  }
  return entries
}
const fields = { name:'名称', type:'类型', deviceId:'设备', kind:'类型', unit:'单位', value:'初值', bound:'绑定' }
function describe(row, other) {
  if (!row) return ''
  if ('from' in row) return (row.from || '空') + ' → ' + (row.to || '空')
  return Object.keys(fields).filter(k => k in row && row[k] !== other?.[k])
    .map(k => fields[k] + ' ' + (k === 'bound' ? row[k] ? '是' : '否' : String(row[k]) || '空')).join(' · ')
}
function changes(before, after) {
  const rows = []
  const scene = id => id === 'pv' ? '光伏电站' : '配电房'
  const widgets = list => list.map(key => widgetNames[key]).join(' · ') || '未启用'
  for (const [id, a, b] of [
    ['项目名称', before.name, after.name],
    ['场景', scene(before.scene), scene(after.scene)],
    ['页面组件', widgets(before.widgets), widgets(after.widgets)],
  ]) if (a !== b) rows.push({ group:'项目', id, from:a, to:b })
  for (const [key, group] of [['devices','设备'], ['links','连接'], ['points','测点']]) {
    const old = indexed(before[key]), next = indexed(after[key])
    for (const k of new Set([...next.keys(), ...old.keys()])) {
      const a = old.get(k), b = next.get(k)
      if (JSON.stringify(a) === JSON.stringify(b)) continue
      rows.push({ group, id:b?.id ?? a?.id ?? '连接', from:describe(a, b), to:describe(b, a) })
    }
    if (before[key].length === after[key].length &&
        [...old.keys()].every(k => next.has(k)) && JSON.stringify([...old.keys()]) !== JSON.stringify([...next.keys()])) {
      rows.push({ group, id:group + '顺序', from:'原顺序', to:'已重新排列' })
    }
  }
  return rows
}
const rows = computed(() => changes(props.origin, props.draft))
const filters = computed(() => ['全部','项目','设备','连接','测点'].map(label => ({
  label, count: label === '全部' ? rows.value.length : rows.value.filter(row => row.group === label).length,
})).filter(item => item.count))
const active = computed(() => rows.value.filter(row => category.value === '全部' || row.group === category.value))
const pages = computed(() => Math.ceil(active.value.length / size))
const visible = computed(() => active.value.slice((page.value - 1) * size, page.value * size))
watch(rows, () => { category.value = '全部'; page.value = 1 })
</script>

<template>
  <div v-if="!rows.length" class="empty">
    <GitCompare :size="30" class="cyan"/>
    <p>草稿与运行版本一致</p>
  </div>
  <div v-else class="compare">
    <div class="filters flex wrap">
      <button v-for="f in filters" :key="f.label" :aria-pressed="category === f.label"
              @click="category = f.label; page = 1">{{ f.label }} <b>{{ f.count }}</b></button>
      <div v-if="pages > 1" class="pager flex push">
        <button class="icon" title="上一页" :disabled="page <= 1" @click="page--"><ChevronLeft/></button>
        {{ page }} / {{ pages }}
        <button class="icon" title="下一页" :disabled="page >= pages" @click="page++"><ChevronRight/></button>
      </div>
    </div>
    <div class="heading row"><span>变更项</span><span>运行版本</span><ArrowRight :size="14"/><span>当前草稿</span></div>
    <div class="list" :key="category + page">
      <div class="row" v-for="(row, i) in visible" :key="i">
        <div>
          <small :class="!row.from ? 'green' : !row.to ? 'orange' : 'cyan'">
            {{ !row.from ? '新增' : !row.to ? '移除' : '修改' }}{{ row.group }}
          </small>
          <span>{{ row.id }}</span>
        </div>
        <span class="old">{{ row.from || '—' }}</span>
        <ArrowRight :size="14"/>
        <span>{{ row.to || '—' }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.compare{display:flex; flex-direction:column; font-size:13px}
.filters{padding:9px 14px; gap:6px}
.filters>button{display:flex; gap:5px; align-items:center; border-radius:6px; padding:5px 8px; color:var(--dim); font-size:12px}
.filters>button:hover,.filters>button[aria-pressed=true]{background:#168cff23; color:var(--cyan)}
.filters b{font:600 12px var(--digits)}
.pager{font:500 12px var(--digits)}
.pager .icon{width:24px; height:24px}
.list{overflow:auto; flex:1; overscroll-behavior:contain}
.row{display:grid; grid-template-columns:23% 1fr 16px 1fr; align-items:center; gap:12px; line-height:1.6; padding:10px 16px; border-bottom:1px solid var(--edge); overflow-wrap:anywhere}
.row small{display:block; font-size:11px}
.row svg,.old{color:var(--dim)}
.row:hover{background:#158aff0c}
.heading{font-size:12px; background:#14508045; color:#b9d4e9}
@container preview (max-width:540px){
  .row{grid-template-columns:1fr 14px 1fr; gap:7px; font-size:12px}
  .row div{grid-column:1/-1; display:flex; gap:9px}
  .row small{flex:none}
  .heading span:first-child{display:none}
  .filters{gap:3px; padding:7px}
  .filters>button{padding:5px 6px}
}
</style>
