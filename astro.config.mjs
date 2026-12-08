// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import sitemap from '@astrojs/sitemap';

import cloudflare from "@astrojs/cloudflare";
import ogImages from "./src/integrations/og-images.ts";

// https://astro.build/config
export default defineConfig({
    site: 'https://juanpablo.studio',
    integrations: [sitemap(), ogImages()],
    // Downloaded at build time and served from this domain, so pages make no
    // request to Google.
    fonts: [
        {
            provider: fontProviders.google(),
            name: 'Averia Libre',
            cssVariable: '--font-averia',
            weights: [300, 400, 700],
            styles: ['normal', 'italic'],
            fallbacks: ['Georgia', 'serif'],
        },
        {
            provider: fontProviders.google(),
            name: 'League Spartan',
            cssVariable: '--font-league-spartan',
            weights: ['300 700'],
            fallbacks: ['Trebuchet MS', 'Arial', 'sans-serif'],
        },
        {
            provider: fontProviders.google(),
            name: 'Permanent Marker',
            cssVariable: '--font-permanent-marker',
            weights: [400],
            fallbacks: ['cursive'],
        },
    ],
    // `compile` resizes with sharp at build time and ships plain files. The
    // default would defer to a /_image endpoint, and sharp cannot run in a
    // Worker.
    adapter: cloudflare({ imageService: 'compile' })
});