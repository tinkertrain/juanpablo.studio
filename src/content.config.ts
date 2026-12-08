import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';
import { SECTION_SLUGS } from './config/sections';

// A typo here should fail the build, not silently drop the cross-listing.
const sectionSlug = z.enum(SECTION_SLUGS as [string, ...string[]]);

// Text pasted from maps and chat apps can carry invisible direction marks,
// which then leak into titles, URLs and share previews.
const text = () => z.string().transform((s) => s.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').trim());

const paintingSchema = z.object({
  title: text(),
  date: z.coerce.date().optional(),
  location: text().optional(),
  medium: text().optional(),
  width: z.coerce.number().positive().optional(),
  height: z.coerce.number().positive().optional(),
  category: z.string().optional(),
  // Extra sections this piece appears in, on top of its own.
  alsoIn: z.array(sectionSlug).default([]),
  cover: z.string(),
  images: z.array(z.string()).default([]),
});

const painting = (dir: string) =>
  defineCollection({
    loader: glob({ pattern: '**/*.md', base: `./src/content/${dir}` }),
    schema: paintingSchema,
  });

const pages = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/pages' }),
  schema: z.object({
    title: z.string(),
    background: z.string().optional(),
    instagram: z.string().optional(),
    email: z.string().optional(),
  }),
});

export const collections = {
  studio: painting('studio'),
  urban: painting('urban'),
  pleinair: painting('pleinair'),
  artifacts: painting('artifacts'),
  pages,
};
