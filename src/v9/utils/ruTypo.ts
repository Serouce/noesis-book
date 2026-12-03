import { getLang, tr } from '../../i18n/translate';

/**
 * Editorial micro-typographic filter (Stripe Press x Arzamas standard):
 * Translates via active i18n locale first, then applies language-appropriate non-breaking spaces (\u00A0):
 * - RU: binds short Russian prepositions, conjunctions, particles, units, and folios.
 * - EN / ES: binds numbers + scientific units (nm, ms, um, Hz, %) and folio markers.
 * - ZH: returns crisp CJK typography untouched.
 */
const RU_PREP_REGEX =
  /(^|[\s(«„—])(в|во|без|до|из|к|ко|на|по|о|об|от|под|при|про|с|со|у|за|над|для|и|а|но|да|или|ли|бы|же|то|не|ни|как|что|чем)\s+/gi;

const RU_UNIT_REGEX = /(\d)\s+(нм|мс|мкм|мм|см|мВ|мА|Гц|ТГц|Вт|млрд|млн|тыс\.|сут\.|мин|сек|стр\.|%|°)/g;
const RU_FOLIO_REGEX = /(стр\.|Гл\.|Табл\.|Акт|№)\s+(\d+|I{1,3}|IV|V|VI{0,3})/g;

const LATIN_UNIT_REGEX = /(\d)\s+(nm|ms|µm|μm|mm|cm|mV|mA|Hz|THz|W|B|M|s|sec|min|p\.|%|°)/g;
const LATIN_FOLIO_REGEX = /(Act|Acto|Ch\.|Cap\.|Pl\.|p\.|No\.|Nº)\s+(\d+|I{1,3}|IV|V|VI{0,3})/g;

export function ruTypo(text: string): string {
  const localized = tr(text);
  const lang = getLang();

  if (lang === 'zh') {
    return localized;
  }

  if (lang === 'ru') {
    const pass1 = localized.replace(RU_PREP_REGEX, '$1$2\u00A0');
    const pass2 = pass1.replace(RU_PREP_REGEX, '$1$2\u00A0');
    return pass2.replace(RU_UNIT_REGEX, '$1\u00A0$2').replace(RU_FOLIO_REGEX, '$1\u00A0$2');
  }

  return localized.replace(LATIN_UNIT_REGEX, '$1\u00A0$2').replace(LATIN_FOLIO_REGEX, '$1\u00A0$2');
}
