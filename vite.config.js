import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { defineConfig } from "vite";

export default defineConfig(() => {
  return {
    // Relative base keeps built asset URLs working for root and subdirectory deployments.
    base: "./",
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, ".")
      }
    },
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(import.meta.dirname, "index.html"),
          'admin/index': path.resolve(import.meta.dirname, "admin/index.html"),
          'admin/orders': path.resolve(import.meta.dirname, "admin/orders.html"),
          'admin/products': path.resolve(import.meta.dirname, "admin/products.html"),
          'admin/customers': path.resolve(import.meta.dirname, "admin/customers.html"),
          'admin/settings': path.resolve(import.meta.dirname, "admin/settings.html"),
          'admin/audit-log': path.resolve(import.meta.dirname, "admin/audit-log.html"),
        }
      }
    },
    server: {
      port: 5173,
      strictPort: true,
      hmr: process.env.DISABLE_HMR !== "true",
      watch: process.env.DISABLE_HMR === "true" ? null : {},
      allowedHosts: ['.trycloudflare.com'],
      proxy: {
        '/api': {
          target: 'http://localhost',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api/, '/kakanin-api/public')
        }
      }
    }
  };
});