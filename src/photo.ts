/**
 * Colours from a photo, on the device: the image never leaves the browser. Pixels go to OKLab and
 * k-means finds the main colours; only their hex values are sent with the request.
 */
import { oklchToHex, rgbToOklch } from './color/space';

type Lab = [number, number, number];

function toLab(r: number, g: number, b: number): Lab {
  const o = rgbToOklch({ r: r / 255, g: g / 255, b: b / 255 });
  const h = (o.h * Math.PI) / 180;
  return [o.l, o.c * Math.cos(h), o.c * Math.sin(h)];
}

function toHexLab([l, a, b]: Lab): string {
  return oklchToHex({ l, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 });
}

const d2 = (p: Lab, q: Lab): number => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;

/** k-means++ in OKLab; returns cluster centres as hex, biggest cluster first. */
export function kmeans(points: Lab[], k: number, iters = 12, seed = 7): string[] {
  if (!points.length) return [];
  let s = seed;
  const rand = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
  const centres: Lab[] = [points[Math.floor(rand() * points.length)]!];
  while (centres.length < k) {
    const ds = points.map((p) => Math.min(...centres.map((c) => d2(p, c))));
    const sum = ds.reduce((a, b) => a + b, 0);
    let t = rand() * sum;
    let i = 0;
    while (i < ds.length - 1 && (t -= ds[i]!) > 0) i++;
    centres.push(points[i]!);
  }
  let counts = new Array<number>(k).fill(0);
  for (let it = 0; it < iters; it++) {
    const acc = centres.map((): Lab => [0, 0, 0]);
    counts = new Array<number>(k).fill(0);
    for (const p of points) {
      let best = 0;
      for (let j = 1; j < k; j++) if (d2(p, centres[j]!) < d2(p, centres[best]!)) best = j;
      const a = acc[best]!;
      a[0] += p[0];
      a[1] += p[1];
      a[2] += p[2];
      counts[best]!++;
    }
    centres.forEach((c, j) => {
      const n = counts[j]!;
      if (n) centres[j] = [acc[j]![0] / n, acc[j]![1] / n, acc[j]![2] / n];
    });
  }
  return centres
    .map((c, j) => ({ hex: toHexLab(c), n: counts[j]! }))
    .filter((c) => c.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((c) => c.hex);
}

export async function photoColors(file: File, k = 6): Promise<{ colors: string[]; url: string }> {
  const bmp = await createImageBitmap(file);
  const size = 72;
  const scale = Math.min(1, size / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const pts: Lab[] = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3]! > 200) pts.push(toLab(data[i]!, data[i + 1]!, data[i + 2]!));
  const url = canvas.toDataURL('image/jpeg', 0.8);
  bmp.close();
  return { colors: kmeans(pts, k), url };
}
