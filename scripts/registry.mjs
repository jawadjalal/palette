// Writes the shadcn registry items into dist/r (run after `vite build`).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const out = new URL('../dist/r/', import.meta.url);
mkdirSync(out, { recursive: true });

const items = [
  {
    name: 'palette-preview',
    type: 'registry:component',
    title: 'Palette preview',
    description: 'A palette applied to a small app screen and a poster, driven only by twelve CSS variables. React 19, no other dependencies.',
    files: [{ path: 'src/ui/palette-preview.tsx', type: 'registry:component', target: 'components/palette-preview.tsx' }],
  },
  {
    name: 'palette-engine',
    type: 'registry:lib',
    title: 'Palette engine',
    description: 'OKLCH maths, gamut mapping, WCAG contrast fixing, light and dark themes, and exports (agent prompt, CSS, Tailwind v4, JSON tokens). No dependencies.',
    files: ['space', 'palette', 'export', 'ramp', 'brand-export'].map((f) => ({ path: `src/color/${f}.ts`, type: 'registry:lib', target: `lib/palette/${f}.ts` })),
  },
];

const index = { $schema: 'https://ui.shadcn.com/schema/registry.json', name: 'palette', homepage: 'https://github.com/jawadjalal/palette', items: [] };
for (const item of items) {
  const full = {
    $schema: 'https://ui.shadcn.com/schema/registry-item.json',
    ...item,
    files: item.files.map((f) => ({ ...f, content: read(f.path) })),
  };
  writeFileSync(new URL(`${item.name}.json`, out), JSON.stringify(full, null, 2));
  index.items.push({ ...item });
  console.log(`r/${item.name}.json`);
}
writeFileSync(new URL('registry.json', out), JSON.stringify(index, null, 2));
