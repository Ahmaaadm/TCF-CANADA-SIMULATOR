import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** Serves the scraped document images from ../data/media (optional: the app works on text alone). */
const MEDIA_DIR = process.env.MEDIA_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), '..', 'data', 'media');
const TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };

export async function GET(_req: Request, ctx: RouteContext<'/media/[...path]'>) {
  const { path: parts } = await ctx.params;
  if (!parts.every((p) => /^[\w-]+(\.\w+)?$/.test(p))) return new Response('Not found', { status: 404 });
  const file = path.join(/*turbopackIgnore: true*/ MEDIA_DIR, ...parts);
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) return new Response('Not found', { status: 404 });
  try {
    const body = await readFile(file);
    return new Response(new Uint8Array(body), {
      headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable' },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
