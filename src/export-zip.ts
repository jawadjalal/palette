/** Capture post tiles at their export size and zip them with the caption. Runs in the browser. */
import { strToU8, zipSync } from 'fflate';
import { domToBlob } from 'modern-screenshot';

export async function captureTile(node: HTMLElement, w: number, h: number): Promise<Uint8Array> {
  const blob = await domToBlob(node, { width: w, height: h, scale: 1, type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

export async function zipTiles(nodes: HTMLElement[], w: number, h: number, caption: string, base: string, onProgress?: (done: number) => void): Promise<Blob> {
  await document.fonts.ready;
  const files: Record<string, Uint8Array> = {};
  for (const [i, node] of nodes.entries()) {
    files[`${base}-${String(i + 1).padStart(2, '0')}.png`] = await captureTile(node, w, h);
    onProgress?.(i + 1);
  }
  files['caption.txt'] = strToU8(`${caption}\n`);
  files['README.txt'] = strToU8(
    `Post the images in this order, all in one post (X takes up to 20). They share one aspect ratio, so X shows them as one row.\nMade with palette: https://palette-for-agents.vercel.app\n`,
  );
  const zipped = zipSync(files, { level: 0 });
  return new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
}

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
