import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 관리자 웹은 VM 에서 https://<도메인>/admin/ 아래에 놓인다 (deploy/Caddyfile)
export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: {
    // 로컬 개발: npm run start:dev 로 띄운 서버(3000)로 /api 를 넘긴다
    proxy: { '/api': 'http://localhost:3000' },
  },
})
