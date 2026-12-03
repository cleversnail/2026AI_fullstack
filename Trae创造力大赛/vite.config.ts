import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@shared": path.resolve(__dirname, "shared"),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
        // 确保 binary body 正确传递
        secure: false,
        ws: false,
      },
    },
  },
  build: {
    outDir: "dist/client",
    sourcemap: false,
  },
  optimizeDeps: {
    exclude: ["pdfjs-dist"],
  },
});
