// UI strings only. Tags describe translation targets, not released site languages.
export const locales = /** @type {const} */ ([
  { tag: 'en', name: 'English', dir: 'ltr' },
  { tag: 'ko', name: '한국어', dir: 'ltr' },
  { tag: 'ja', name: '日本語', dir: 'ltr' },
  { tag: 'zh-Hans', name: '简体中文', dir: 'ltr' },
  { tag: 'zh-Hant', name: '繁體中文', dir: 'ltr' },
  { tag: 'es', name: 'Español', dir: 'ltr' },
  { tag: 'pt-BR', name: 'Português (Brasil)', dir: 'ltr' },
  { tag: 'fr', name: 'Français', dir: 'ltr' },
  { tag: 'de', name: 'Deutsch', dir: 'ltr' },
  { tag: 'ru', name: 'Русский', dir: 'ltr' },
  { tag: 'id', name: 'Bahasa Indonesia', dir: 'ltr' },
  { tag: 'ar', name: 'العربية', dir: 'rtl' },
]);

/** Match one BCP 47 tag. Never infer a user's language from their location.
 * @param {string} tag
 */
export function resolveLocale(tag) {
  if (typeof tag !== 'string') return 'en';
  const exact = locales.find(locale => locale.tag === tag);
  if (exact) return exact.tag;
  try {
    const input = new Intl.Locale(tag);
    // An explicit script takes precedence over a region such as TW or CN.
    const script = input.maximize().script;
    const target = locales.find(({ tag }) => {
      const locale = new Intl.Locale(tag);
      return locale.language === input.language && locale.maximize().script === script &&
        (!locale.region || !input.region || locale.region === input.region);
    });
    return target?.tag ?? 'en';
  } catch {
    return 'en';
  }
}

export const messages = {
  'home.explore': 'Explore',
  'home.startProject': 'Start a project',
  'home.startQuestion': 'Start a question',
  'home.resume': 'Resume',
  'home.agentGuide': 'Agent guide',
  'home.ways': 'Ways to work',
};

/** @typedef {keyof typeof messages} MessageKey */
/** @typedef {Partial<Record<typeof locales[number]['tag'], Partial<Record<MessageKey, string>>>>} Catalogue */
/** @typedef {Record<string, string | number>} Params */

// Keep duplicates so translators can move, but cannot omit or repeat, a value.
const token = /\{([A-Za-z][A-Za-z0-9_]*)\}|[{}]/g;
/** @param {string} text */
export function placeholders(text) {
  return Array.from(text.matchAll(token), ([, name]) => {
    if (!name) throw new TypeError('invalid_placeholder');
    return name;
  }).sort();
}

/** Plain text only. Escape for the output context or assign to textContent.
 * @param {string} text
 * @param {Params} [params]
 */
export function formatMessage(text, params = {}) {
  return text.replace(token, (_, name) => {
    if (!name) throw new TypeError('invalid_placeholder');
    if (!Object.hasOwn(params, name)) throw new TypeError('missing_parameter');
    const value = params[name];
    if (typeof value !== 'string' && !Number.isFinite(value)) throw new TypeError('invalid_parameter');
    return String(value);
  });
}

/** @param {Catalogue} catalogue @param {string} tag @param {MessageKey} key @param {Params} params */
export function lookup(catalogue, tag, key, params) {
  if (!Object.hasOwn(messages, key)) throw new RangeError('unknown_message');
  const target = catalogue[resolveLocale(tag)]?.[key];
  return formatMessage(target?.trim() ? target : messages[key], params);
}

// A release must supply reviewed strings explicitly. A new draft cannot activate itself.
/** @type {Catalogue} */
const released = {};

/** @param {string} tag @param {MessageKey} key @param {Params} [params] */
export function translate(tag, key, params = {}) {
  return lookup(released, tag, key, params);
}
