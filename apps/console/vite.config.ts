import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev stack porte:
//   console  → 5173 (default Vite)
//   api      → 8787 (wrangler dev)
//   supabase → 54531/54532/54533/54534 (vedi supabase/config.toml)
//
// Il proxy `/v1/*` evita problemi CORS tra console e Worker in locale.
// In produzione la console chiama direttamente l'URL del Worker (VITE_API_URL).

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/v1": {
        target: "http://localhost:8787",
        changeOrigin: true,
      },
    },
  },
});
