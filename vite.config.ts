import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react(), tailwind()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    proxy: Object.fromEntries(["/v1", "/auth", "/health"].map(path => [
      path, { target: process.env.FLENOQ_INTERNAL_URL || "http://127.0.0.1:8080", changeOrigin: true },
    ])),
  },
});
