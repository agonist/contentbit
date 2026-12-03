// @ts-check

import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "astro/config"
import { satteri } from "@astrojs/markdown-satteri"
import react from "@astrojs/react"

// https://astro.build/config
export default defineConfig({
  // Your site's public origin. The layout builds each page's canonical URL from it.
  site: "https://example.com",
  markdown: {
    processor: satteri({
      features: {
        directive: true,
        headingAttributes: true,
        math: true,
      },
    }),
  },
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [react()],
})
