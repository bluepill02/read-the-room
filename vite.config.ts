import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist/client",
    rollupOptions: { input: ["index.html", "launch.html"] },
  },
});
