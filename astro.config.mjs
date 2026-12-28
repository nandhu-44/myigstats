import react from "@astrojs/react";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://myigstats.vercel.app",
  integrations: [react()],
  server: { port: Number(process.env.PORT) || 3000 },
  devToolbar: { enabled: false },
});
