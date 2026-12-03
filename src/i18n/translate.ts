export type Lang = 'en' | 'zh' | 'es' | 'ru';

export interface LanguageMeta {
  code: Lang;
  isoCode: string;
  shortLabel: string;
  nativeName: string;
  htmlLang: string;
}

/**
 * Exact user-specified dropdown order:
 * English (default fallback) -> Simplified Chinese -> Spanish -> Russian.
 */
export const LANGUAGES: readonly LanguageMeta[] = [
  { code: 'en', isoCode: 'EN', shortLabel: 'EN', nativeName: 'English', htmlLang: 'en' },
  { code: 'zh', isoCode: 'ZH', shortLabel: '中文', nativeName: '中文', htmlLang: 'zh-Hans' },
  { code: 'es', isoCode: 'ES', shortLabel: 'ES', nativeName: 'Español', htmlLang: 'es' },
  { code: 'ru', isoCode: 'RU', shortLabel: 'RU', nativeName: 'Русский', htmlLang: 'ru' },
] as const;

const STORAGE_KEY = 'noesis_lang_v1';

export type LocaleDict = Record<string, string>;

const DICT_CACHE: Partial<Record<Lang, LocaleDict>> = {
  ru: {},
};

let activeLang: Lang = 'en';
let activeDict: LocaleDict = {};

export function isValidLang(value: string | null | undefined): value is Lang {
  return value === 'en' || value === 'zh' || value === 'es' || value === 'ru';
}

export function getLanguageMeta(lang: Lang): LanguageMeta {
  return LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0];
}

/**
 * Normalizes keys so non-breaking spaces (\u00A0), non-breaking hyphens (\u2011),
 * CRLF, and JSX multi-line whitespace always hit the exact translation entry.
 */
export function normalizeI18nKey(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/\u2011/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseQueryLang(): Lang | null {
  if (typeof window === 'undefined') return null;
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const fromSearch = searchParams.get('lang')?.toLowerCase();
    if (isValidLang(fromSearch)) return fromSearch;

    const hash = window.location.hash || '';
    const qIdx = hash.indexOf('?');
    if (qIdx >= 0) {
      const hashParams = new URLSearchParams(hash.slice(qIdx + 1));
      const fromHash = hashParams.get('lang')?.toLowerCase();
      if (isValidLang(fromHash)) return fromHash;
    }
  } catch {
    // ignore malformed URL
  }
  return null;
}

export function detectInitialLang(): Lang {
  const fromQuery = parseQueryLang();
  if (fromQuery) return fromQuery;

  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (isValidLang(saved)) return saved;
    } catch {
      // storage blocked in private mode
    }

    const candidates: string[] = [];
    if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
      candidates.push(...navigator.languages);
    }
    if (navigator.language) {
      candidates.push(navigator.language);
    }

    for (const raw of candidates) {
      const base = raw.toLowerCase().split(/[-_]/)[0];
      if (base === 'en') return 'en';
      if (base === 'zh') return 'zh';
      if (base === 'es') return 'es';
      if (base === 'ru') return 'ru';
    }
  }

  return 'en';
}

export function persistLang(lang: Lang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

export function getLang(): Lang {
  return activeLang;
}

export function setActiveLocale(lang: Lang, dict: LocaleDict): void {
  activeLang = lang;
  activeDict = dict;
  DICT_CACHE[lang] = dict;
}

export function getCachedLocale(lang: Lang): LocaleDict | undefined {
  return DICT_CACHE[lang];
}

export async function loadLocaleDict(lang: Lang): Promise<LocaleDict> {
  if (lang === 'ru') return {};
  const cached = DICT_CACHE[lang];
  if (cached) return cached;

  let mod: { default: LocaleDict };
  if (lang === 'en') {
    mod = await import('./locales/en');
  } else if (lang === 'zh') {
    mod = await import('./locales/zh');
  } else {
    mod = await import('./locales/es');
  }
  const normalized: LocaleDict = {};
  for (const [k, v] of Object.entries(mod.default)) {
    normalized[normalizeI18nKey(k)] = v;
  }
  DICT_CACHE[lang] = normalized;
  return normalized;
}

/**
 * Synchronous lookup for canonical Russian source strings.
 * Preserves leading/trailing single whitespace if present in JSX inline text.
 */
export function tr(ruText: string): string {
  if (!ruText || activeLang === 'ru') return ruText;
  const key = normalizeI18nKey(ruText);
  if (!key) return ruText;
  const hit = activeDict[key];
  if (hit === undefined) return ruText;

  const leadSpace = /^\s/.test(ruText) ? ' ' : '';
  const trailSpace = /\s$/.test(ruText) ? ' ' : '';
  return `${leadSpace}${hit}${trailSpace}`;
}

/**
 * Parameterized translation helper:
 * trf('Кадр {n} / 4', { n: 2 }) -> EN: 'Frame 2 / 4'
 */
export function trf(ruTemplate: string, vars: Record<string, string | number>): string {
  let out = tr(ruTemplate);
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{${k}}`).join(String(v));
  }
  return out;
}

/**
 * Recursively localizes every string inside a module-level constant array/object
 * when wrapped in `useMemo(() => localizeDeep(CONST), [lang])`.
 * Non-Cyrillic identifiers, hex colors, numbers, and booleans remain untouched.
 */
export function localizeDeep<T>(value: T): T {
  if (activeLang === 'ru' || value === null || value === undefined) return value;
  if (typeof value === 'string') return tr(value) as T;
  if (Array.isArray(value)) return value.map((item) => localizeDeep(item)) as T;
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = localizeDeep(v);
    }
    return out as T;
  }
  return value;
}
