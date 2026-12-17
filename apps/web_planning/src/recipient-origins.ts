import type { Environment } from './access';

export type RecipientEnvironment = Environment & {
  WORKOS_CLIENT_ID: string;
  WORKOS_ISSUER: string;
  WORKOS_COOKIE_PASSWORD: string;
};

type PublicOrigins = Pick<Environment, 'PUBLIC_RECIPIENT_ORIGIN' | 'PUBLIC_RECIPIENT_LEGACY_ORIGIN' |
  'PUBLIC_PROJECT_REQUEST_ORIGIN' | 'REQUEST_APPLICATION_MODE'>;
const recipientHosts = Symbol('recipient deployment origins');
type RoutedOrigin = {APP_ORIGIN: string; [recipientHosts]?: {primary: string; legacy: string}};
type RoutedRecipient = RecipientEnvironment & RoutedOrigin;
const routes = new WeakMap<RecipientEnvironment, {primary: RoutedRecipient; legacy: RoutedRecipient}>();

export function httpsOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.origin === value ? value : null;
  } catch { return null; }
}

function configuredLegacyOrigin(env: PublicOrigins): string | null {
  const primary = env.PUBLIC_RECIPIENT_ORIGIN, legacy = env.PUBLIC_RECIPIENT_LEGACY_ORIGIN;
  if (!primary || !legacy || legacy === primary || env.PUBLIC_PROJECT_REQUEST_ORIGIN === legacy ||
      (env.REQUEST_APPLICATION_MODE === 'verified-email-applicant-v1' && env.PUBLIC_PROJECT_REQUEST_ORIGIN !== primary) ||
      !httpsOrigin(primary) || !httpsOrigin(legacy) || primary.includes('*') || legacy.includes('*')) return null;
  return legacy;
}

export function recipientEnvironmentForOrigin(bindings: RecipientEnvironment, origin: string): RecipientEnvironment | null {
  const primary = bindings.APP_ORIGIN, legacy = bindings.PUBLIC_RECIPIENT_LEGACY_ORIGIN;
  if (origin !== primary && origin !== legacy) return null;
  if (!legacy || bindings.PUBLIC_RECIPIENT_ORIGIN !== primary || configuredLegacyOrigin(bindings) !== legacy) {
    return origin === primary ? bindings : null;
  }
  let pair = routes.get(bindings);
  if (!pair) {
    const hosts = {primary, legacy};
    const official = {...bindings, [recipientHosts]: hosts};
    const previous = {...official, APP_ORIGIN: legacy, PUBLIC_RECIPIENT_ORIGIN: legacy,
      PUBLIC_PROJECT_REQUEST_ORIGIN: bindings.PUBLIC_PROJECT_REQUEST_ORIGIN === primary ? legacy : bindings.PUBLIC_PROJECT_REQUEST_ORIGIN};
    pair = {primary: official, legacy: previous};
    routes.set(bindings, pair);
  }
  return origin === primary ? pair.primary : pair.legacy;
}

// Public readers keep local links on the origin they visited. Shared
// metadata on a configured former host points to the primary site.
export function publicOrigin(env:RoutedOrigin) {
  return env[recipientHosts]?.primary ?? env.APP_ORIGIN;
}

export function isProjectSiteOrigin(env: RoutedOrigin & PublicOrigins, origin: string) {
  const hosts = env[recipientHosts];
  if (origin === env.APP_ORIGIN || origin === env.PUBLIC_RECIPIENT_ORIGIN || origin === env.PUBLIC_PROJECT_REQUEST_ORIGIN ||
      origin === hosts?.primary || origin === hosts?.legacy) return true;
  // A separate owner Worker validates listing links against the public pair while serving only its own APP_ORIGIN.
  return env.APP_ORIGIN !== env.PUBLIC_RECIPIENT_ORIGIN && origin === env.PUBLIC_RECIPIENT_LEGACY_ORIGIN &&
    configuredLegacyOrigin(env) === origin;
}

// Keep reservations already charged on the previous host when both names serve this Worker.
export function reviewBudgetOrigin(env: RoutedOrigin) {
  return env[recipientHosts]?.legacy ?? env.APP_ORIGIN;
}
