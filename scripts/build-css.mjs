// Compiles Tailwind v4 utilities used in index.html -> assets/tailwind.css (no CDN needed at runtime)
import { compile } from 'tailwindcss';
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const twDir = path.dirname(require.resolve('tailwindcss/package.json'));
const html = fs.readFileSync('index.html', 'utf8') + fs.readFileSync('assets/app.js', 'utf8') + fs.readFileSync('assets/sync.js', 'utf8');
const cands = new Set();
(html.match(/[^\s"'`<>=]+/g) || []).forEach(t => { cands.add(t); cands.add(t.replace(/^[\$\{\(]+|[\)\}\],;:.]+$/g, '')); });
const src = `@layer theme, base, components, utilities;
@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/preflight.css" layer(base);
@import "tailwindcss/utilities.css" layer(utilities);
@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));
@theme { --default-font-family: var(--font-bn); }`;
const c = await compile(src, { base: twDir, loadStylesheet: async (id, base) => {
  const f = id.startsWith('tailwindcss/') ? path.join(twDir, id.slice(12)) : path.join(twDir, id);
  return { path: f, base: path.dirname(f), content: fs.readFileSync(f, 'utf8') };
}});
fs.mkdirSync('assets', { recursive: true });
fs.writeFileSync('assets/tailwind.css', c.build([...cands]));
console.log('tailwind.css', fs.statSync('assets/tailwind.css').size, 'bytes');
