import { defineConfig, loadEnv } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { aiGuides } from './vite/aiGuides'
import { appVersion } from './vite/appVersion'
import { seoFiles } from './vite/seoFiles'

export default defineConfig(({ mode, command }) => {
  // Fail the dev server / build immediately if the API URL is missing.
  // This is the earliest possible check: a bundle without VITE_API_URL would
  // be broken (see src/app/config.ts), so we refuse to produce one.
  // loadEnv reads the same .env files Vite itself uses for this mode; the ''
  // prefix argument loads all vars, and we also look at the real process env
  // so CI can supply the value without a file.
  // Skipped under Vitest, where src/test/setup.ts provides a test value.
  const env = loadEnv(mode, process.cwd(), '')
  if (!process.env.VITEST) {
    if (!env.VITE_API_URL?.trim()) {
      throw new Error(
        `VITE_API_URL is not set for mode "${mode}". Copy .env.example to .env and set the API base URL.`
      )
    }
    // Only builds need the contact form's key. Without it the dev server still
    // runs and the form says it's unavailable, but that must not go live.
    if (command === 'build' && !env.VITE_CONTACT_API_KEY?.trim()) {
      throw new Error(
        'VITE_CONTACT_API_KEY is not set. Add it to .env (see .env.example), or the contact form won\'t work.'
      )
    }
  }

  return {
    plugins: [
      // The React and Tailwind plugins are both required for Make, even if
      // Tailwind is not being actively used – do not remove them
      react(),
      tailwindcss(),
      // /llms.txt and /contribute.md for AI assistants, naming this build's API
      aiGuides(env.VITE_API_URL ?? ''),
      // Each public page's own HTML file, robots.txt and sitemap.xml
      seoFiles(),
      // Adds the analytics tag to every page's <head>. It's here rather than in
      // index.html so this note doesn't end up in the live pages.
      {
        name: 'common-era-analytics',
        transformIndexHtml: () => [
          {
            tag: 'script',
            injectTo: 'head',
            // Umami analytics. data-domains: only count visits on the live site, not local dev
            attrs: {
              defer: true,
              src: 'https://umami.sarumino.com/script.js',
              'data-website-id': '0df52aca-0cb7-4c9d-8e71-54818327fa69',
              'data-domains': 'commoneragame.com',
            },
          },
        ],
      },
    ],
    // define: Vite replaces this name with the value wherever the code uses
    // it, so the version is fixed into the bundle (see vite/appVersion.ts and
    // src/app/version.ts).
    define: {
      __APP_VERSION__: JSON.stringify(appVersion()),
    },
    resolve: {
      alias: {
        // Alias @ to the src directory
        '@': path.resolve(__dirname, './src'),
      },
    },

    // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
    assetsInclude: ['**/*.svg', '**/*.csv'],

    // Test configuration for Vitest
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mjs,cts,jsx,tsx}'],
      coverage: {
        provider: 'v8',
        reporter: ['text', 'json', 'html'],
      },
    },
  }
})
