import { defineConfig, loadEnv } from "vite";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    base: "./",
    build: { assetsInlineLimit: 0, rollupOptions: { output: { manualChunks: { echarts: ["echarts"] } } } },
    server: { proxy: { "/api/chat": {
      target: "https://api.deepseek.com", changeOrigin: true,
      rewrite: () => "/chat/completions",
      headers: { Authorization: "Bearer " + (env.DEEPSEEK_API_KEY || "") }
    } } }
  };
});
