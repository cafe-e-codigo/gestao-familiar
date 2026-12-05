import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";

/**
 * Config obrigatória pela SPEC-TECH Seção IV §2.5 (bloco literal do spec):
 * proxy único `/api` + `/healthz` em dev, zero CORS, base relativa.
 * `VITE_API_BASE` default `''` — só exceção de CDN justificaria valor.
 */
export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    host: "0.0.0.0",
    port: Number(process.env.HTTP_PORT ?? 8080),
    strictPort: true,
    proxy: {
      "/api": process.env.API_PROXY_TARGET ?? "http://127.0.0.1:3000",
      "/healthz": process.env.API_PROXY_TARGET ?? "http://127.0.0.1:3000",
    },
  },
  build: {
    target: "es2022",
    sourcemap: false,
  },
});
