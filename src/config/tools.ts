export const TOOLS_URL = '/tools';

export type Tool = {
  slug: string;
  title: string;
  summary: string;
};

export const TOOLS: Tool[] = [
  {
    slug: 'frame',
    title: 'Frame calculator',
    summary:
      'Work out the cut lengths, mat size and hardware for framing a panel or art on paper.',
  },
  {
    slug: 'mitre-sanding-jig',
    title: 'Sanding jig for mitres',
    summary:
      'Build a simple jig that sands mitre cuts to a clean 45 degrees.',
  },
];

export function toolUrl(tool: Tool): string {
  return `${TOOLS_URL}/${tool.slug}`;
}

export function isToolsPath(pathname: string): boolean {
  return pathname === TOOLS_URL || pathname.startsWith(`${TOOLS_URL}/`);
}
