// 打包为不依赖 Web 服务器的单文件。仅使用构建目录中的静态资源。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { build } from 'vite'
import { join } from 'node:path'
// File URLs cannot rely on module requests. Keep the deployed Three.js
// chunk lazy, but compile a self-contained module graph for the offline page.
const {output} = await build({
  mode:'portable',logLevel:'error',build:{modulePreload:false,write:false,rollupOptions:{output:{inlineDynamicImports:true}}}
})
const files = new Map(output.map(a=>[a.fileName,a.type==='chunk'?a.code:a.source]))
const read = path => files.get(path.replace(/^\.\//,'')) ?? readFileSync(join('docs', path), 'utf8')
const data = (path, type) => 'data:' + type + ';base64,' + readFileSync(join('docs',path)).toString('base64')
const icon = data('logo.svg','image/svg+xml')
let html = read('index.html').replace('./logo.svg',icon)
html = html.replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/,(_, path) => {
  const css = read(path).replace(/\burl\((?:["']?)\.\/([^()'"]+\.woff2)(?:["']?)\)/g, (_, file) => 'url('+data('assets/'+file,'font/woff2')+')')
  return '<style>'+css+'</style>'
})
html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, (_, path) => {
  let js=read(path).replaceAll('new URL("../logo.svg",import.meta.url).href',JSON.stringify(icon))
  // Vite still passes the referrer to its now dependency-free preload helper.
  js=js.replaceAll(',void 0,import.meta.url)',',void 0,document.baseURI)')
  for (const img of ['pv','room','inspection','pv-twin','room-twin','alps','panel-light','equipment']) {
    const file=img+'.webp'
    if (!js.includes('./'+file)) throw Error('缺少图片地址 '+file)
    js=js.replaceAll('./'+file,data(file,'image/webp'))
  }
  return '<script type="module">'+js.replaceAll('</script','<\\/script')+'</script>'
})
if (html.includes('import.meta.url') || html.includes('./assets/') || !html.includes('data:font/woff2')) throw Error('仍有未嵌入的依赖')
html=html.replace('</head>','<!--\n'+(read('SpaceGrotesk-LICENSE.txt')+'\n'+read('three-LICENSE.txt')).replaceAll('--','—')+'\n--></head>')
mkdirSync('dist',{recursive:true})
writeFileSync('dist/SolarForge.html',html)
console.log('已导出 dist/SolarForge.html')
