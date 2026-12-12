import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The Next.js backend (API + Socket.IO) runs on :4000. The proxy avoids CORS in development.
const BACKEND = process.env.BACKEND_URL ?? "http://localhost:4000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: BACKEND, changeOrigin: true },
      "/socket.io": { target: BACKEND, ws: true, changeOrigin: true },
    },
  },
});
