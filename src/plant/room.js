import * as T from 'three'
import { roomShell } from './roomShell.js'
import { roomTransformers } from './roomTransformers.js'
import { roomCabinets } from './roomCabinets.js'
import { roomBus } from './roomBus.js'
import { roomPlan, ROOM_HOME, roomFraming } from './roomPlan.js'

export { ROOM_HOME as initial, roomFraming as fit }

// A low-resolution planar mirror, restricted to the equipment layer. Its
// asymmetric frustum matches cursor-centred zoom, portrait layouts and panning.
function polishedFloor(scene,renderer){
  const target=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,generateMipmaps:false})
  const mirror=new T.OrthographicCamera()
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{reflection:{value:target.texture},texel:{value:new T.Vector2()},strength:{value:.2}},
    vertexShader:`
      varying vec2 uvFloor;
      varying vec2 reflectionUV;
      void main(){
        uvFloor=uv;
        vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
        reflectionUV=p.xy/p.w*vec2(.5,-.5)+.5;
        gl_Position=p;
      }`,
    fragmentShader:`
      uniform sampler2D reflection;
      uniform vec2 texel;
      uniform float strength;
      varying vec2 uvFloor;
      varying vec2 reflectionUV;
      void main(){
        vec2 p=reflectionUV;
        vec2 d=texel*vec2(1.1,2.25);
        // Blur in screen space to retain the vertical light streaks of
        // brushed, semi-gloss tiles. Fade smoothly at the floor boundary.
        vec4 c=texture2D(reflection,p)*.28;
        for (int i=1;i<=3;i++){
          vec2 offset=vec2(float(i-2)*d.x,float(i)*d.y);
          c+=(texture2D(reflection,p+offset)+texture2D(reflection,p-offset))*.12;
        }
        vec2 edge=min(uvFloor,1.-uvFloor);
        float fade=smoothstep(0.,.014,min(edge.x,edge.y));
        gl_FragColor=vec4(c.rgb,strength*fade*c.a);
        #include <colorspace_fragment>
      }`
  })
  const plane=new T.Mesh(new T.PlaneGeometry(97.4,31),material)
  plane.rotation.x=-Math.PI/2
  plane.position.y=.015
  plane.renderOrder=-1
  scene.add(plane)
  return {
    render(camera,pitch){
      if(pitch>1.33){plane.visible=false;return}
      plane.visible=true
      const size=renderer.getDrawingBufferSize(new T.Vector2())
      const k=Math.min(.48,880/Math.max(size.x,size.y))
      const width=Math.max(1,Math.round(size.x*k)),height=Math.max(1,Math.round(size.y*k))
      target.setSize(width,height)
      material.uniforms.texel.value.set(1/width,1/height)
      material.uniforms.strength.value=.25*(1-T.MathUtils.smoothstep(pitch,.45,1.33))
      mirror.copy(camera)
      mirror.position.y*=-1
      mirror.lookAt(0,0,0)
      mirror.top=-camera.bottom;mirror.bottom=-camera.top
      mirror.layers.set(1)
      mirror.updateProjectionMatrix()
      const previous=renderer.getRenderTarget()
      try{
        renderer.setRenderTarget(target)
        renderer.render(scene,mirror)
      }finally{renderer.setRenderTarget(previous)}
    },
    dispose(){target.dispose()}
  }
}

export function build(kit){
  const {scene,renderer,devices,links}=kit
  const {slots,feeds}=roomPlan(devices,links)
  const reveal=roomShell(kit)
  // Light from the inspection lamps spills onto the end cabinets. Light
  // sources remain fixed even as the walls are cut away by the camera.
  for(const side of [-1,1]){
    const light=new T.PointLight(0xffae55,55,16,2)
    light.position.set(side*47,10.8,5.5)
    scene.add(light)
  }
  const equipment={...kit,slots,feeds}
  const shell=new Set(scene.children)
  roomCabinets(equipment)
  roomTransformers(equipment)
  const routes=roomBus(equipment)
  for(const child of scene.children){
    if(!shell.has(child)||child.isLight)child.traverse(mesh=>mesh.layers.enable(1))
  }
  const bars=[]
  for(const [id,s] of slots){
    if(s.type!=='母线')continue
    bars.push({id,a:new T.Vector3(s.left,s.y,s.z),b:new T.Vector3(s.right,s.y,s.z)})
  }
  const floor=polishedFloor(scene,renderer)
  return {
    routes,
    pickThin(ray,unitsPerPixel){
      // Only supplement empty hits. A real cabinet or transformer in front
      // of the narrow conductors always wins, even with the markers hidden.
      let best='',distanceSq=(.41+5*unitsPerPixel)**2
      for(const {id,a,b} of bars){
        const d=ray.distanceSqToSegment(a,b)
        if(d<distanceSq){best=id;distanceSq=d}
      }
      return best
    },
    beforeRender(camera,view){
      reveal(view.yaw,view.pitch)
      floor.render(camera,view.pitch)
    },
    dispose(){floor.dispose()}
  }
}
