import type { Environment } from './access';

export type RecipientEnvironment = Environment & {
  WORKOS_CLIENT_ID: string;
  WORKOS_ISSUER: string;
  WORKOS_COOKIE_PASSWORD: string;
  PUBLIC_RECIPIENT_LEGACY_ORIGIN?: string;
};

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

export function recipientEnvironmentForOrigin(bindings: RecipientEnvironment, origin: string): RecipientEnvironment | null {
  const primary = bindings.APP_ORIGIN;
  const legacy = bindings.PUBLIC_RECIPIENT_LEGACY_ORIGIN;
  if (origin !== primary && origin !== legacy) return null;
  if (!legacy || legacy === primary || bindings.PUBLIC_RECIPIENT_ORIGIN !== primary ||
      bindings.PUBLIC_PROJECT_REQUEST_ORIGIN === legacy ||
      (bindings.REQUEST_APPLICATION_MODE === 'verified-email-applicant-v1' && bindings.PUBLIC_PROJECT_REQUEST_ORIGIN !== primary) ||
      !httpsOrigin(primary) || !httpsOrigin(legacy) || primary.includes('*') || legacy.includes('*')) {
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

export function isProjectSiteOrigin(env: RoutedOrigin & Pick<Environment, 'PUBLIC_RECIPIENT_ORIGIN' | 'PUBLIC_PROJECT_REQUEST_ORIGIN'>, origin: string) {
  const hosts = env[recipientHosts];
  return origin === env.APP_ORIGIN || origin === env.PUBLIC_RECIPIENT_ORIGIN || origin === env.PUBLIC_PROJECT_REQUEST_ORIGIN ||
    origin === hosts?.primary || origin === hosts?.legacy;
}

// Keep reservations already charged on the previous host when both names serve this Worker.
export function reviewBudgetOrigin(env: RoutedOrigin) {
  return env[recipientHosts]?.legacy ?? env.APP_ORIGIN;
}
