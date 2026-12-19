import { cloudflare } from "@cloudflare/vite-plugin";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    cssCodeSplit: false,
  },
  define: {
    "import.meta.env.KARAOKEBU_DEBUG": JSON.stringify(process.env.KARAOKEBU_ENV !== "production"),
  },
  environments: {
    ssr: {
      build: {
        cssCodeSplit: true,
      },
    },
  },
  optimizeDeps: {
    entries: ["../frontend/src/app/**/*.tsx"],
  },
  plugins: [cloudflare({ viteEnvironment: { name: "ssr" } }), reactRouter()],
});
