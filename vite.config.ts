import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import createPlugins from "./vite-plugins/html-assets";

export default defineConfig(({ mode }) => ({
  plugins: [
    ...createPlugins(mode),
    viteSingleFile({
      useRecommendedBuildConfig: true,
      removeViteModuleLoader: false,
    }),
  ],
  server: {
    host: "127.0.0.1",
  },
  build: {
    // The published artifact is a single HTML file opened directly from disk.
    // Keep the modern syntax used by the original app.
    target: "es2020",
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
  },
}));
