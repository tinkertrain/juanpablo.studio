import type { APIRoute } from 'astro';
import { cmsConfig } from '../../config/cms';

// JSON is valid YAML, and Decap only loads config.yml.
export const GET: APIRoute = () =>
  new Response(JSON.stringify(cmsConfig, null, 2), {
    headers: { 'content-type': 'text/yaml; charset=utf-8' },
  });
