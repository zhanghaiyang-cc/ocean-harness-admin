import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        // Precise prefixes: a bare "/api" key also swallows the /api-docs page.
        "^/api/": {
          target: env.VITE_API_TARGET || "http://localhost:8000",
          changeOrigin: true,
        },
        "^/open/": {
          target: env.VITE_API_TARGET || "http://localhost:8000",
          changeOrigin: true,
        },
      },
    },
  };
});
