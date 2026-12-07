import { defineConfig } from 'vite'

export default defineConfig({
  root: '.',
  publicDir: 'public',
  base: './', // IMPORTANTE: paths relativos para funcionar na Vercel/qualquer host
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      input: {
        main: 'index.html',
        login: 'login.html',
        'enviar-relatorio': 'enviar-relatorio.html',
        'ver-relatorios': 'ver-relatorios.html',
        parquimetros: 'parquimetros.html',
        estoque: 'estoque.html'
      }
    }
  },
  server: {
    port: 3000,
    open: true
  }
})