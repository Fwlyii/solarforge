import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { panelRows } from './optics.js'

// A procedural, mipmapped module atlas. Individual cells, busbars, gaskets
// and anodised frame lips remain distinct on close inspection.
function laminate(renderer) {
  const tile=document.createElement('canvas')
  tile.width=512; tile.height=320
  const g=tile.getContext('2d')
  g.fillStyle='#7eafe4'; g.fillRect(0,0,512,320)
  g.fillStyle='#101e4d'; g.fillRect(5,5,502,310)
  for(let x=0;x<12;x++)for(let y=0;y<6;y++){
    const u=8+x*41.4,v=8+y*50.8
    const blue=Math.round(119+13*Math.sin(81*x+61*y))
    const gradient=g.createLinearGradient(u,v,u+25,v+52)
    gradient.addColorStop(0,'rgb(12,51,'+(blue+21)+')')
    gradient.addColorStop(1,'rgb(7,34,'+blue+')')
    g.fillStyle=gradient
    g.beginPath();g.roundRect(u,v,40.5,50,3.4);g.fill()
    g.fillStyle='#79b9f63b'
    for(let k=1;k<21;k++)g.fillRect(u+2,v+2.38*k,37,.52)
    g.fillStyle='#a7d7ff83'
    for(let k=1;k<4;k++)g.fillRect(u+10*k,v+.5,.9,49)
  }
  g.strokeStyle='#e0f6ff';g.lineWidth=3;g.strokeRect(2,2,508,316)
  const map=new T.CanvasTexture(tile)
  map.colorSpace=T.SRGBColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(2,17)
  map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  // View-dependent softbox and sky reflections on the laminated cover glass.
  // World space keeps the highlight continuous over the separate banks.
  const glass = new T.MeshStandardMaterial({map,roughness:.31,metalness:.12})
  glass.onBeforeCompile = shader=>{
    shader.vertexShader='varying vec3 solarWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nsolarWorld=(modelMatrix*vec4(transformed,1.)).xyz;')
    shader.fragmentShader='varying vec3 solarWorld;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye = normalize(vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]));
      vec3 r = reflect(-eye, inverseTransformDirection(normal,viewMatrix));
      float d = solarWorld.z - solarWorld.x*.415 - 3.8 + r.z*13. - r.x*15.;
      d += sin(solarWorld.x*.36)*.37;
      vec2 uv=vMapUv;
      vec2 border=min(fract(uv),1.-fract(uv))/max(fwidth(uv),vec2(.001));
      float seam = 1.-smoothstep(.04,.73,min(border.x,border.y));
      float bank = .63+.37*sin(solarWorld.x*1.279+3.);
      float ridge = (exp(-abs(d)*.62)*.57+exp(-abs(d-1.2)*2.25)*.38)*bank;
      float variation = .77 + .18*sin(solarWorld.x*.78) + .08*sin(uv.x*2.);
      float ix=fract(sin(dot(floor(vMapUv),vec2(17.18,7.4)))*927.31);
      float rim=pow(abs(fract(vMapUv.x*.5)-.5)*2.,4.);
      float blue = .03 + .09*pow(abs(r.x),4.) + .024*cos(solarWorld.x*.44+solarWorld.z*.15);
      outgoingLight *= vec3(.105,.256,.82) * (variation+ix*.11);
      outgoingLight += vec3(.014,.067,.12)*rim;
      outgoingLight += vec3(.036,.38,.86)*blue + vec3(.76,.82,1.)*ridge + vec3(.12,.21,.34)*seam;
      #include <opaque_fragment>
    `)
  }
  return glass
}

export function panels({scene,devices,register,renderer}) {
  const arrays=devices.filter(d=>d.type==='光伏阵列')
  if(!arrays.length)return
  const glass=laminate(renderer)
  const aluminium=new T.MeshStandardMaterial({color:0xabc5df,roughness:.42,metalness:.44})
  const rails=new T.MeshStandardMaterial({color:0x41516c,roughness:.62,metalness:.2})
  const ao=new T.MeshBasicMaterial({color:0x020e21,transparent:true,opacity:.42,depthWrite:false})
  panelRows(arrays.length).forEach((rows,i)=>{
    const group=new T.Group(), faces=[], steel=[], frame=[], contact=[]
    for(const {x,width} of rows)for(const z of [-13.7,13.7]){
      const angle=-.184, y=1.51, length=25.65
      const deck=(shape,lift=0)=>shape.rotateZ(angle).translate(x+Math.sin(-angle)*lift,y+Math.cos(angle)*lift,z)
      const box=(w,h,d)=>new T.BoxGeometry(w,h,d)
      faces.push(deck(new T.PlaneGeometry(width,length).rotateX(-Math.PI/2),.111))
      frame.push(deck(box(width+.1,.21,length+.08)))
      steel.push(deck(box(width-.1,.13,length-.1),-.145))
      contact.push(new T.PlaneGeometry(width*1.02,length).rotateX(-Math.PI/2).translate(x,.055,z))
      for(const k of [-1,1]){
        const offset=k*width*.31
        steel.push(box(.14,.23,length).translate(x+offset,y+offset*Math.tan(angle)-.27,z))
        for(let s=-2;s<=2;s++){
          const h=y+offset*Math.tan(angle)-.25
          frame.push(box(.125,h,.125).translate(x+offset,h*.5,z+5.42*s))
          steel.push(box(.49,.22,.48).translate(x+offset,.13,z+5.42*s))
        }
      }
    }
    for(const [list,material] of [[faces,glass],[steel,rails],[frame,aluminium],[contact,ao]]){
      const mesh=new T.Mesh(mergeGeometries(list),material)
      mesh.castShadow=material===aluminium
      mesh.receiveShadow=material!==ao
      group.add(mesh)
      for(const item of list)item.dispose()
    }
    group.name=arrays[i].name
    scene.add(group)
    register(arrays[i].id,group,[rows[Math.floor(rows.length/2)].x,1.92,i%2?-11:11])
  })
}
