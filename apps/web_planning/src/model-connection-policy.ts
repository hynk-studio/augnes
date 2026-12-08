import type {Environment} from './access';

export const modelSettingsPath = '/settings/models';
const defaultOrigins = [
  'https://api.openai.com', 'https://openrouter.ai',
  'https://api.otari.ai', 'https://eu.api.otari.ai',
];
const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);

// Only validated origins enter HTML attributes or CSP source lists. This setting
// lets an installation explicitly enable an additional gateway (including in local development).
export function modelOrigins(env: Environment): string[] {
  const allowed = new Set(defaultOrigins);
  const local = loopback.has(new URL(env.APP_ORIGIN).hostname);
  for (const entry of (env.MODEL_CONNECTION_ORIGINS ?? '').split(/\s+/)) {
    if (!entry || entry.length > 255) continue;
    try {
      const url = new URL(entry);
      if (entry !== url.origin && entry !== url.origin + '/') continue;
      if (!/^https?:$/.test(url.protocol) || !(loopback.has(url.hostname) || /^[a-z\d.-]+$/.test(url.hostname))) continue;
      if (url.origin === env.APP_ORIGIN || url.origin === 'https://otari.ai') continue;
      if (loopback.has(url.hostname) ? local : url.protocol === 'https:') allowed.add(url.origin);
    } catch { /* Ignore malformed optional origins while preserving the site model. */ }
  }
  return [...allowed];
}

export function modelOriginsMeta(env: Environment): string {
  return '<meta name="augnes-model-origins" content="' + modelOrigins(env).join(' ') + '">';
}

export function modelPageSources(env: Environment, peer?: string | null): string {
  const origins = new Set(["'self'", ...modelOrigins(env), 'https://otari.ai']);
  if (peer) origins.add(new URL(peer).origin);
  return "; script-src 'self'; worker-src 'self'; connect-src " + [...origins].join(' ');
}
