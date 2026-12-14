import { cloudflare } from "@cloudflare/vite-plugin";
import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

// One build produces the static app and the Worker. `npm run dev` runs both with hot reload.
export default defineConfig({
  plugins: [preact(), cloudflare()],
});
