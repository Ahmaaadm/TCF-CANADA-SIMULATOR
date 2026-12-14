import path from "node:path";
import type { NextConfig } from "next";

/**
 * Static export: `npm run build` writes a plain static site to `out/` (HTML, JS, CSS, pictures),
 * so it can be hosted for free on any static host (Cloudflare Pages, Netlify, GitHub Pages…).
 * Every page is generated at build time from ../data/series.
 */
const nextConfig: NextConfig = {
  output: "export",
  turbopack: {
    // The app lives in /app; the repo root has its own lockfile (scraper). Pin the root to this folder.
    root: path.resolve(process.cwd()),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
