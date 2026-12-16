import { appearance, appearanceFile } from './web-appearance';
import indigo from '../../../docs/brand/augnes-indigo.png?inline' with { type: 'bytes' };
import white from '../../../docs/brand/augnes-white.png?inline' with { type: 'bytes' };
import sora from '../assets/fonts/sora.woff2?inline' with { type: 'bytes' };
import geist from '../assets/fonts/geist.woff2?inline' with { type: 'bytes' };
import plexMono from '../assets/fonts/ibm-plex-mono.woff2?inline' with { type: 'bytes' };
import { workspaceAssetRoot } from './workspace-brand';
import { publicStyle } from './public-style';

// Vite inlines these files as data URLs. The recipient bundle imports their bytes.
const assets = new Map([
  ['mark-indigo.png', indigo], ['mark-white.png', white],
  ['sora.woff2', sora], ['geist.woff2', geist], ['ibm-plex-mono.woff2', plexMono],
]);

export function workspaceAssetResponse(request: Request, url: URL, origin: string) {
  if (!url.pathname.startsWith(workspaceAssetRoot)) return;
  const name = url.pathname.slice(workspaceAssetRoot.length);
  const data = assets.get(name);
  const stylesheet = name === 'workspace.css' || name === 'workspace-v2.css';
  const script = name === appearanceFile;
  const headers = {
    'Cache-Control': 'no-store', 'Vary': 'Origin', 'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff', 'X-Web-Planning-Response': '1',
  };
  if (url.origin !== origin || (request.headers.has('Origin') && request.headers.get('Origin') !== origin))
    return new Response(null, {status: 403, headers});
  if ((!data && !stylesheet && !script) || url.search) return new Response(null, {status: 404, headers});
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, {status: 405, headers: {...headers, Allow: 'GET, HEAD'}});
  const contentType = script ? 'text/javascript; charset=utf-8' : stylesheet ? 'text/css; charset=utf-8' : name.endsWith('.png') ? 'image/png' : 'font/woff2';
  const publicHeaders = {...headers, 'Cache-Control': 'public, max-age=86400', 'Content-Type': contentType};
  if (request.method === 'HEAD') return new Response(null, {headers: publicHeaders});
  const body = typeof data === 'string'
    ? Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), ch => ch.charCodeAt(0))
    : data ?? (script ? appearance : publicStyle);
  return new Response(body, {headers: publicHeaders});
}
