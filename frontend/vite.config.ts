import { defineConfig } from 'vite';

// Không dùng @vitejs/plugin-react: esbuild của Vite tự biên dịch JSX (chế độ automatic),
// nên chỉ cần react + react-dom.
// Cổng cố định: giao diện 5273, API 5280. Biến môi trường NCKH_API / NCKH_CONG_GIAODIEN
// chỉ dùng khi cần chạy thử ở cổng khác.
const api = process.env.NCKH_API ?? 'http://localhost:5280';
const cong = Number(process.env.NCKH_CONG_GIAODIEN ?? 5273);

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  server: {
    port: cong,
    strictPort: true,
    proxy: { '/api': { target: api, changeOrigin: true } }
  },
  preview: {
    port: cong,
    strictPort: true,
    proxy: { '/api': { target: api, changeOrigin: true } }
  }
});
