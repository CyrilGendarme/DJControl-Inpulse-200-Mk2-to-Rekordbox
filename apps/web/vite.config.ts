import react from "@vitejs/plugin-react-swc";
import { defineConfig } from "vite";

export default defineConfig({
  // relative URLs: the build is loaded from disk by Electron (app://)
  base: "./",
  plugins: [react()],
  // @popuri/kit is a linked folder with its own node_modules: keep one React / Mantine
  resolve: { dedupe: ["react", "react-dom", "@mantine/core", "@mantine/hooks"] },
  build: { target: "es2022", chunkSizeWarningLimit: 1500 },
  server: { host: "127.0.0.1", port: 47381, strictPort: true },
  preview: { host: "127.0.0.1", port: 47382, strictPort: true },
});
