import * as T from 'three'
import { clamp, zoomAt } from './optics.js'

// A small daylight studio panorama for brushed metal, glass and enamel.
// Specular reflections change with view angle. No remote HDR assets needed.
function skyTexture(indoor){
  const w=256,h=128,data=new Uint16Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const a=(x/w-.5)*Math.PI*2, b=y/h-.5
    if(indoor){
      // Vertical panels and strip lights act as softboxes in the reflections
      // on the lacquered steel, copper and narrow ceramic ridges.
      const height=Math.exp(-Math.pow((b-.09)*4,4))
      const strip=Math.exp(-Math.pow(Math.sin(a*3.5+.18)*8,2))*height
      const ceiling=Math.exp(-Math.pow((b-.28)*27,2))*(.6+.4*Math.cos(a*4))
      for(let j=0;j<3;j++){
        const ambient=b<0?[.085,.119,.18]:[.22,.33,.47]
        const value=ambient[j]+strip*[5,6,7][j]+ceiling*[3.7,5.3,6.4][j]
        data[4*(y*w+x)+j]=T.DataUtils.toHalfFloat(value)
      }
      data[4*(y*w+x)+3]=T.DataUtils.toHalfFloat(1)
      continue
    }
    const band=Math.exp(-Math.abs(b-.065)*16)
    const cloud=Math.exp(-Math.abs(b-.24)*18)*Math.pow(.5+.5*Math.sin(5*a),4)
    const sun=Math.exp(-Math.hypot((a+1.86)*.65,(b-.19)*2)*23)
    const base=b<0?[.12,.18,.26]:[.24,.48,.94]
    for(let j=0;j<3;j++) data[4*(y*w+x)+j]=T.DataUtils.toHalfFloat(base[j]+band*1.5+cloud*2.2+sun*26)
    data[4*(y*w+x)+3]=T.DataUtils.toHalfFloat(1)
  }
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType)
  tex.mapping=T.EquirectangularReflectionMapping
  tex.needsUpdate=true
  return tex
}

function setupLighting(scene,renderer,indoor){
  scene.environment=skyTexture(indoor)
  scene.environmentIntensity=indoor ? .47 : .29
  const sun=new T.DirectionalLight(0xfff0dd,2.06)
  sun.position.set(-41,55,12)
  if(indoor){sun.position.set(-29,37,51);sun.color.set(0xffefd9);sun.intensity=2.04}
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-65,right:65,top:62,bottom:-62,near:.5,far:185})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00023
  sun.shadow.normalBias=.038
  sun.shadow.radius=1.6
  const rim=new T.DirectionalLight(0x91bcff,1.2)
  rim.position.set(39,25,-51)
  if(indoor){
    rim.position.set(20,35,-38)
    rim.color.set(0x6bb9ff)
    rim.intensity=1.78
  }
  scene.add(sun,rim,new T.HemisphereLight(0xcaddff,0x7686a4,indoor ? .74 : 1.18))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  // Every caster and the sun are stationary. Reuse the same depth pass on orbit.
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=true
}

function lights(scene){
  const c=document.createElement('canvas')
  c.width=c.height=128
  const g=c.getContext('2d'), grad=g.createRadialGradient(64,64,0,64,64,64)
  for(const [p,v] of [[0,1],[.068,1],[.14,.67],[.32,.24],[.55,.09],[1,0]])grad.addColorStop(p,'rgba(255,255,255,'+v+')')
  g.fillStyle=grad;g.fillRect(0,0,128,128)
  const map=new T.CanvasTexture(c), cache=new Map()
  return (x,y,z,size,color=0xffb55e,opacity=.9)=>{
    const key=color+'-'+opacity
    if(!cache.has(key))cache.set(key,new T.SpriteMaterial({map,color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}))
    const sprite=new T.Sprite(cache.get(key))
    sprite.scale.set(size,size,1);sprite.position.set(x,y,z);sprite.renderOrder=4
    scene.add(sprite)
    return sprite
  }
}

function disposeScene(scene,renderer){
  const materials=new Set(),textures=new Set(), geometries=new Set()
  if(scene.environment)textures.add(scene.environment)
  scene.traverse(o=>{
    if(o.isLight)o.dispose?.()
    if(o.isMesh)geometries.add(o.geometry)
    if(o.isInstancedMesh)o.dispose()
    if(o.material)for(const m of [o.material].flat())materials.add(m)
  })
  for(const m of materials){
    for(const v of Object.values(m))if(v?.isTexture)textures.add(v)
    m.dispose()
  }
  for(const g of geometries)g.dispose()
  for(const t of textures)t.dispose()
  renderer.dispose()
}

// Build per project, never per reading. Only view changes schedule WebGL draws.
// Energy pulses remain in the projected overlay and do not rerender the model.
export function createPlant(canvas,config,world,onFrame,onFailure){
  const {devices,links}=config, {initial,fit}=world
  const indoor=config.scene==='room'
  let environment
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance',premultipliedAlpha:true})
  if(!context)throw Error('WebGL 2 unavailable')
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true})
  renderer.setClearColor(0,0)
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,450)
  const ray=new T.Raycaster(), positions=new Map(), pickable=[], resources=new Map()
  const register=(id,object,position)=>{
    positions.set(id,new T.Vector3(...position))
    object.traverse(node=>{
      if(!node.isMesh||(node.material?.transparent&&!node.userData.pickSurface))return
      node.userData.deviceId=id
      pickable.push(node)
    })
  }
  let w=0,h=0,frame=0,ready=false,disposed=false,view={...initial},active='',highlighted=[]
  function resetHighlight(){
    for(const [mesh,material] of highlighted)mesh.material=material
    highlighted=[]
  }
  function highlight(id){
    if(id===active)return
    active=id
    resetHighlight()
    for(const mesh of pickable){
      const original=mesh.material
      if(mesh.userData.deviceId!==id||!original.isMeshStandardMaterial)continue
      if(!resources.has(original)){
        const mat=original.clone()
        mat.onBeforeCompile=original.onBeforeCompile
        mat.emissive.set(0x00a8de)
        mat.emissiveIntensity=.51
        resources.set(original,mat)
      }
      highlighted.push([mesh,original]);mesh.material=resources.get(original)
    }
    schedule()
  }

  function render(){
    frame=0
    if(disposed||!w||!h||document.hidden)return
    try{
      const {yaw,pitch,zoom}=view, {scale,center}=fit(w,h,yaw,pitch)
      const k=scale*zoom
      const dx=clamp(view.x,-.54*zoom,.54*zoom)*w, dy=center+clamp(view.y,-.54*zoom,.54*zoom)*h
      Object.assign(camera,{left:(-w/2-dx)/k,right:(w/2-dx)/k,top:(h/2+dy)/k,bottom:(-h/2+dy)/k})
      camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(177)
      camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld()
      environment.beforeRender?.(camera,view)
      renderer.render(scene,camera)
      const project=pos=>{
        const v=pos.clone().project(camera)
        return [(1+v.x)*w/2,(1-v.y)*h/2]
      }
      const ports=new Map()
      for(const [id,pos] of positions)ports.set(id,project(pos))
      const routes=environment.routes?.map(points=>points.map(project))
      ready=true
      onFrame({w,h,ports,routes,view:{...view}})
    }catch(error){onFailure(error)}
  }
  function schedule(){if(!disposed&&!frame)frame=requestAnimationFrame(render)}
  function resize(){
    if(disposed)return
    const width=canvas.clientWidth,height=canvas.clientHeight
    if(!height||!width||w===width&&h===height)return
    w=width;h=height
    renderer.setPixelRatio(Math.min(2.25, Math.max(1.45,window.devicePixelRatio),Math.sqrt(3400000/(w*h))))
    renderer.setSize(w,h,false)
    schedule()
  }
  function pick(x,y){
    if(!ready||disposed)return ''
    ray.setFromCamera({x:2*x/w-1,y:1-2*y/h},camera)
    const hit=ray.intersectObjects(pickable,false)[0]
    if(hit)return hit.object.userData.deviceId
    const unitsPerPixel=(camera.right-camera.left)/w
    return environment.pickThin?.(ray.ray,unitsPerPixel)||''
  }
  function orbit(dx,dy){
    view.yaw-=dx*4.6/w
    view.pitch=clamp(view.pitch+dy*1.68/h,.12,1.475)
    schedule()
  }
  function zoom(f,x=w/2,y=h/2){
    const {center}=fit(w,h,view.yaw,view.pitch)
    view=zoomAt(view,f,x/w-.5,(y-center)/h-.5)
    constrain()
  }
  function constrain(){
    view.x=clamp(view.x,-.52*view.zoom,.52*view.zoom)
    view.y=clamp(view.y,-.52*view.zoom,.52*view.zoom)
    schedule()
  }
  function pan(dx,dy){view.x+=dx/w;view.y+=dy/h;constrain()}
  function home(){view={...initial};schedule()}
  function lost(e){e.preventDefault();onFailure(new Error('WebGL context lost'))}
  const observer=new ResizeObserver(resize)
  function destroy(){
    if(disposed)return
    disposed=true
    cancelAnimationFrame(frame)
    observer.disconnect()
    canvas.removeEventListener('webglcontextlost',lost)
    document.removeEventListener('visibilitychange',schedule)
    resetHighlight()
    for(const mat of resources.values())mat.dispose()
    environment?.dispose?.()
    disposeScene(scene,renderer)
    if(!context.isContextLost())renderer.forceContextLoss()
  }
  try{
    const kit={scene,renderer,devices,links,register,glow:lights(scene)}
    setupLighting(scene,renderer,indoor)
    environment=world.build(kit)
    scene.updateMatrixWorld(true)
    canvas.addEventListener('webglcontextlost',lost)
    document.addEventListener('visibilitychange',schedule)
    observer.observe(canvas);resize()
    return {pick,orbit,pan,zoom,home,highlight,destroy}
  }catch(e){destroy();throw e}
}
