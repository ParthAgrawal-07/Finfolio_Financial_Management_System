import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development Vite proxies /api to the gateway, so the browser talks to one
// origin and no CORS setup is needed. The analytics service is never exposed:
// the gateway forwards /api/v1/analytics/* after checking the caller.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: { output: { manualChunks: { charts: ["recharts"], react: ["react", "react-dom"] } } },
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": {
        target: process.env.VITE_PROXY_TARGET ?? "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
});
