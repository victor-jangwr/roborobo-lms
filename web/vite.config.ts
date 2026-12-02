import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// 자주 안 바뀌는 라이브러리는 따로 묶어 두면, 앱을 다시 배포해도 브라우저가 예전에 받은 것을 그대로 써요
const VENDORS: Record<string, string[]> = {
  'vendor-react': ['react', 'react-dom', 'scheduler'],
  'vendor-supabase': ['@supabase'],
  'vendor-motion': ['framer-motion', 'motion-dom', 'motion-utils'],
  'vendor-icons': ['lucide-react'],
}

// PREVIEW=1 이면 미리보기용 단일 HTML 파일로 빌드합니다.
export default defineConfig({
  base: './',   // GitHub Pages(/roborobo-lms/) 등 어떤 경로에 올려도 동작
  plugins: process.env.PREVIEW ? [react(), viteSingleFile()] : [react()],
  build: process.env.PREVIEW ? {} : {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          for (const [name, pkgs] of Object.entries(VENDORS)) if (pkgs.some(p => id.includes(`/node_modules/${p}/`))) return name
        },
      },
    },
  },
})
