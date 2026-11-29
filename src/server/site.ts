/** Read a brand's site: its title, description and the colours it actually uses. */
import { hexToOklch } from '../color/space.js';

export interface SiteInfo {
  title: string;
  description: string;
  colors: string[];
}

const LIMIT = 700_000;

async function text(url: URL, ms: number): Promise<string> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(ms),
    redirect: 'follow',
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; palette-bot/1.0; +https://github.com/jawadjalal/palette)', accept: 'text/html,text/css,*/*' },
  });
  if (!res.ok || !res.body) return '';
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let out = '';
  while (out.length < LIMIT) {
    const { done, value } = await reader.read();
    if (done) break;
    out += dec.decode(value, { stream: true });
  }
  void reader.cancel().catch(() => undefined);
  return out;
}

const meta = (html: string, key: string): string => {
  const re = new RegExp(`<meta[^>]+(?:name|property)=["']${key}["'][^>]*content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]*(?:name|property)=["']${key}["']`, 'i');
  const m = re.exec(html);
  return (m?.[1] ?? m?.[2] ?? '').trim();
};

/** Most-used distinct colours, with near-duplicates (ΔE in OKLab < 0.04) merged. */
export function topColors(css: string, max = 8): string[] {
  const counts = new Map<string, number>();
  for (const m of css.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
    let h = m[1]!.toUpperCase();
    if (h.length === 3) h = h.replace(/(.)/g, '$1$1');
    counts.set(`#${h}`, (counts.get(`#${h}`) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([h]) => h);
  const picked: { hex: string; l: number; a: number; b: number }[] = [];
  for (const hex of ranked) {
    const o = hexToOklch(hex);
    const a = o.c * Math.cos((o.h * Math.PI) / 180);
    const b = o.c * Math.sin((o.h * Math.PI) / 180);
    if (picked.some((p) => Math.hypot(p.l - o.l, p.a - a, p.b - b) < 0.04)) continue;
    picked.push({ hex, l: o.l, a, b });
    if (picked.length >= max) break;
  }
  return picked.map((p) => p.hex);
}

export async function readSite(url: URL): Promise<SiteInfo | null> {
  try {
    const html = await text(url, 3500);
    if (!html) return null;
    const title = (meta(html, 'og:site_name') || /<title[^>]*>([^<]{1,120})/i.exec(html)?.[1] || url.hostname).replace(/\s+/g, ' ').trim();
    const description = (meta(html, 'description') || meta(html, 'og:description')).slice(0, 240);
    const theme = meta(html, 'theme-color');
    let css = html;
    const sheets = [...html.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]*href=["']([^"']+)["']/gi)].map((m) => m[1]!).slice(0, 2);
    const fetched = await Promise.all(
      sheets.map((href) => {
        try {
          const u = new URL(href, url);
          return u.hostname === url.hostname || u.hostname.endsWith(`.${url.hostname.replace(/^www\./, '')}`) ? text(u, 2500).catch(() => '') : Promise.resolve('');
        } catch {
          return Promise.resolve('');
        }
      }),
    );
    css += fetched.join('\n');
    const colors = topColors(`${/^#[0-9a-f]{3,6}$/i.test(theme) ? `${theme} `.repeat(20) : ''}${css}`);
    return { title, description, colors };
  } catch {
    return null;
  }
}
