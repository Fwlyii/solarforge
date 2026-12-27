import { ref, computed, shallowRef } from 'vue'
import { deflateSync, inflateSync, strToU8, strFromU8 } from 'fflate'
import { sample, normalize, check } from './engine.js'

export const widgetNames = { trend:'功率趋势', distribution:'设备分布', devices:'设备监测', alarms:'实时告警', forecast:'功率预测', inspection:'无人机巡检', arc:'电弧检测' }
export const page = ref('overview'), modal = ref(''), selected = ref(''), toast = ref(''), run = ref(true)
// Transient workspace state. Neither selection nor unapplied drafts enter exported data.
export const quickDraft = shallowRef(null), focusedIssueId = ref('')
export const activeAlarm = ref(null), tick = ref(0), now = ref(new Date())
export const jsonRequested=ref(false)
export function editJSON(){jsonRequested.value=true;navigate('compose')}
let timer
export function tell(msg) {
  clearTimeout(timer)
  toast.value = msg
  timer = setTimeout(()=>toast.value='',3500)
}
const storage = 'solarforge.1'
function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(storage+key)) ?? fallback }
  catch { return fallback }
}
export function write(key, data) {
  try { localStorage.setItem(storage+key,JSON.stringify(data)); return true }
  catch { tell('本机存储不可用或空间不足，请先导出项目 JSON'); return false }
}
export const isView = /^#view=/.test(location.hash)
export const viewError = ref('')
const unpack = str => {
  if(str.length>40000 || !/^[a-zA-Z0-9_-]+$/.test(str)) throw Error()
  const data=Uint8Array.from(atob(str.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0))
  const bytes=inflateSync(data,{out:new Uint8Array(1_000_001)})
  if(bytes.length>1_000_000) throw Error()
  return normalize(JSON.parse(strFromU8(bytes)))
}
function initial() {
  try {
    // A compact, read-only sample URL never replaces a saved workspace.
    if(location.hash==='#view=room') return sample('room')
    if(isView) return unpack(location.hash.slice(6))
    const data=read('.current',null)
    if(data) return normalize(data)
  } catch {
    if(isView) viewError.value='分享链接无效、过长或不完整，请让分享者重新生成。'
    else tell('上次保存的版本读取失败，已切回示例')
  }
  return sample()
}
export const config=shallowRef(initial())
export const pv=computed(()=>config.value.scene==='pv')
export const shareUrl=computed(()=>{
  const bytes=strToU8(JSON.stringify(config.value))
  if(bytes.length>1000000) return ''
  const data=deflateSync(bytes)
  if(data.length>29500) return ''
  const code=btoa(String.fromCharCode(...data)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
  const url=location.protocol==='file:'?'https://fwlyii.github.io/solarforge/':location.href.split('#')[0].split('?')[0]
  return url+'#view='+code
})
export const issues=computed(()=>check(config.value))
export const versions=ref(isView?[]:read('.versions',[]))
export function storeVersion(note='手动保存') {
  if (isView) return
  const list=[{time:Date.now(),note,config:config.value},...versions.value].slice(0,20)
  if(write('.versions',list)){ versions.value=list; return true }
}
export function apply(data, note, next='overview'){
  if(isView) return
  try{
    const nextConfig=normalize(data)
    if(JSON.stringify(config.value)!==JSON.stringify(nextConfig)) storeVersion(note+'前')
    config.value=nextConfig
    write('.current',config.value)
    selected.value=''
    tick.value=0
    modal.value=''
    navigate(next)
    return true
  }catch(e){tell(e.message);return false}
}
export function navigate(next){
  if(isView && next!=='overview') return
  page.value=next
  modal.value=''
  window.scrollTo({top:0})
}
export function inspect(id){
  if(!config.value.devices.some(d=>d.id===id)) {tell('缺少该设备，请在校验页检查配置');return}
  selected.value=id
  modal.value='device'
}
export function locate(id){
  selected.value=id
  if(isView) return inspect(id)
  navigate('topology')
}
export function download(filename,body,mime='application/json') {
  const url=URL.createObjectURL(new Blob([body],{type:mime}))
  const a=document.createElement('a')
  a.href=url; a.download=filename; a.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}
export async function copy(text){
  try{await navigator.clipboard.writeText(text);tell('已复制到剪贴板')}
  catch{tell('浏览器未授予剪贴板访问权限，请选中文本复制')}
}
export const exportProject=()=>download(config.value.name+'.json',JSON.stringify(config.value,null,2))
export const fmt=(x, digits=1) => !Number.isFinite(x)?'—':x.toLocaleString('en-US',{maximumFractionDigits:digits,minimumFractionDigits:digits})
export const groups=computed(()=>{
  const dict=new Map()
  for (const d of config.value.devices) {
    if (!dict.has(d.type)) dict.set(d.type,[])
    dict.get(d.type).push(d)
  }
  return Array.from(dict,([type,items])=>({type,items}))
})
export const pointsById=computed(()=>{
  const result = new Map()
  config.value.points.forEach(p=>{
    if(!result.has(p.deviceId))result.set(p.deviceId,[])
    result.get(p.deviceId).push(p)
  })
  return result
})
export function reading(p, t=tick.value){
  if(!p?.bound) return null
  if(!t) return p.value
  const phase=p.deviceId.charCodeAt(0)||1
  const ratio=0.003*Math.sin(t*0.28+phase)+0.001*Math.sin(t*1.4)
  if(p.kind==='energy'){
    const source=point(p.deviceId,'power')
    return p.unit==='kWh'&&source?.unit==='kW'?p.value+Math.abs(source.value)*t/3600:p.value
  }
  if(['factor','efficiency','frequency'].includes(p.kind)) return p.value
  return p.value*(1+ratio)
}
export function point(id, kind) { return pointsById.value.get(id)?.find(p=>p.kind===kind && p.bound) }
export const sources=computed(()=>{
  const devices=config.value.devices
  let chosen=devices.filter(d=>d.type===(pv.value?'并网柜':'进线柜'))
  if(!chosen.length){
    const first=devices.find(d=>point(d.id,'power'))
    chosen=devices.filter(d=>d.type===first?.type)
  }
  return chosen
})
function total(kind){
  const pts=sources.value.map(d=>point(d.id,kind)).filter(p=>p?.unit===(kind==='power'?'kW':'kWh'))
  return pts.length?pts.reduce((s,p)=>s+reading(p),0):null
}
export const power=computed(()=>total('power')), energy=computed(()=>total('energy'))
export const boundCount=computed(()=>{
  const ids=new Set(config.value.devices.map(d=>d.id))
  return config.value.points.filter(p=>p.bound&&ids.has(p.deviceId)).length
})
export const currentDevice=computed(()=>config.value.devices.find(d=>d.id===selected.value))
export const statusSteps=['待下发','处理中','待验收','已关闭']
const orders=ref(isView?{}:read('.orders',{}))
export const alarms=computed(()=>{
  const defs=pv.value?[
    ['INV02','逆变器散热温升','预警','14:32:08','散热器温度连续三个采样窗口偏离模拟基线，等待现场复核。'],
    ['PV03','组件疑似热斑','关注','14:18:45','巡检任务 U-032 在该阵列发现一处热异常，待复核可见光与红外记录。'],
    ['CB01','直流电流波动','关注','13:56:12','组串电流出现短时波动，模拟信号已恢复，待复核采样质量。']
  ]:[
    ['TR01','变压器温升偏高','预警','14:28:37','绕组测温出现持续偏差，需交由值班人员复核。'],
    ['OUT02','出线负荷波动','关注','14:12:24','该回路负荷短时上升，等待人工确认。'],
    ['BUS01','母线电压波动','关注','13:05:33','模拟母线的电压采样偏离日内基线。']
  ]
  return defs.flatMap(([id,title,level,time,detail],i)=>{
    const d=config.value.devices.find(d=>d.id===id)
    const key=JSON.stringify([config.value.name,config.value.scene,id])
    return d?[{id,key,title,level,time,detail,device:d.name,number:'WO-03'+(21-i),step:orders.value[key]||0}]:[]
  })
})
export const pending=computed(()=>alarms.value.filter(a=>a.step<3))
export function openAlarm(a){activeAlarm.value=a.key;modal.value='alarm'}
export function advance(a) {
  if(a.step>=3||isView) return
  orders.value[a.key]=a.step+1
  write('.orders',orders.value)
  tell('模拟工单 '+a.number+' · '+statusSteps[a.step+1])
}
