import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(() => ({
  plugins: [react(), tailwindcss()],
  base: "/",
  build: {
    cssMinify: "esbuild",
    cssTarget: ["chrome115", "edge115", "firefox115", "safari17"],
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true as const,
    hmr: process.env.DISABLE_HMR !== "true",
    watch: process.env.DISABLE_HMR === "true" ? null : {},
  },
}));
