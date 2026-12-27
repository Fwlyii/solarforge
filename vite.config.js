import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({mode})=>({
  plugins: [vue()],
  base: './',
  build: {
    outDir: 'docs', assetsInlineLimit: 0,
    // Reuse the heavy renderer across releases while keeping it off the room
    // and graph-only paths. The file:// build inlines the complete graph.
    rollupOptions: mode==='portable' ? {} : {
      output:{manualChunks(id){
        if(id.includes('/node_modules/three/build/'))return 'three'
      }}
    }
  }
}))
