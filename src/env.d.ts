/// <reference types="astro/client" />

interface Window {
  /** Theme helpers defined by the inline script in Layout.astro. */
  __theme: {
    preferred(): 'dark' | 'light';
    apply(theme: string): void;
  };
}

// Declared by hand instead of with `wrangler types`: its runtime types
// redefine DOM globals such as Element and break the client scripts.
declare module 'cloudflare:workers' {
  export const env: {
    GITHUB_CLIENT_ID: string;
    GITHUB_CLIENT_SECRET: string;
  };
}
