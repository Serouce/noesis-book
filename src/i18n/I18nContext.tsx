import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  detectInitialLang,
  getCachedLocale,
  getLanguageMeta,
  loadLocaleDict,
  persistLang,
  setActiveLocale,
  tr,
  trf,
  type Lang,
} from './translate';

export interface I18nContextValue {
  lang: Lang;
  setLang: (next: Lang) => void;
  t: (ruText: string) => string;
  tf: (ruTemplate: string, vars: Record<string, string | number>) => string;
  ready: boolean;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => {},
  t: tr,
  tf: trf,
  ready: true,
});

const META_DESCRIPTIONS: Record<Lang, string> = {
  en: 'NOESIS — An interactive monograph on the neuroscience and philosophy of consciousness: 4 Acts, 8 Chapters, 3D MRI atlas & optical experiments.',
  zh: 'NOESIS — 意识神经科学与哲学互动专著：四幕八章、3D 核磁共振脑图谱与视觉光学实验。',
  es: 'NOESIS — Monografía interactiva sobre la neurociencia y filosofía de la conciencia: 4 Actos, 8 Capítulos, atlas cerebral 3D y experimentos ópticos.',
  ru: 'NOESIS — Интерактивная книга о философии и нейронауке сознания: 4 Акта, 8 Глав, 3D МРТ-атлас и оптические эксперименты.',
};

export function I18nProvider({ children }: { children: ReactNode }) {
  const initialLang = useMemo(() => detectInitialLang(), []);
  const [lang, setLangState] = useState<Lang>(initialLang);
  const [dictVersion, setDictVersion] = useState(0);
  const [ready, setReady] = useState<boolean>(() => {
    if (initialLang === 'ru') {
      setActiveLocale('ru', {});
      return true;
    }
    const cached = getCachedLocale(initialLang);
    if (cached) {
      setActiveLocale(initialLang, cached);
      return true;
    }
    return false;
  });

  const reqSeqRef = useRef(0);

  const applyLanguage = useCallback((nextLang: Lang, save: boolean) => {
    const seq = ++reqSeqRef.current;
    if (save) persistLang(nextLang);

    const applyDomMeta = (code: Lang) => {
      const meta = getLanguageMeta(code);
      document.documentElement.lang = meta.htmlLang;
      const descEl = document.querySelector('meta[name="description"]');
      if (descEl) descEl.setAttribute('content', META_DESCRIPTIONS[code]);
    };

    if (nextLang === 'ru') {
      setActiveLocale('ru', {});
      applyDomMeta('ru');
      setLangState('ru');
      setDictVersion((v) => v + 1);
      setReady(true);
      return;
    }

    const cached = getCachedLocale(nextLang);
    if (cached) {
      setActiveLocale(nextLang, cached);
      applyDomMeta(nextLang);
      setLangState(nextLang);
      setDictVersion((v) => v + 1);
      setReady(true);
      return;
    }

    loadLocaleDict(nextLang)
      .then((dict) => {
        if (reqSeqRef.current !== seq) return;
        setActiveLocale(nextLang, dict);
        applyDomMeta(nextLang);
        setLangState(nextLang);
        setDictVersion((v) => v + 1);
        setReady(true);
      })
      .catch(() => {
        if (reqSeqRef.current !== seq) return;
        setActiveLocale(nextLang, {});
        applyDomMeta(nextLang);
        setLangState(nextLang);
        setReady(true);
      });
  }, []);

  useEffect(() => {
    applyLanguage(initialLang, false);
  }, [initialLang, applyLanguage]);

  const setLang = useCallback(
    (next: Lang) => {
      applyLanguage(next, true);
    },
    [applyLanguage],
  );

  // Recreate t/tf identity on language switch so memoized consumers re-evaluate cleanly
  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      t: (ruText: string) => tr(ruText),
      tf: (ruTemplate: string, vars: Record<string, string | number>) => trf(ruTemplate, vars),
      ready,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, setLang, ready, dictVersion],
  );

  if (!ready) {
    return <div className="min-h-screen bg-[#FAF9F5]" aria-busy="true" />;
  }

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
