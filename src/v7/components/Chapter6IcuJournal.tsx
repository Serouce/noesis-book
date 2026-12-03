import { useEffect, useMemo, useRef, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import { line, curveMonotoneX } from 'd3-shape';
import { CheckCircle2, FileArchive, Lock, XCircle, Zap } from 'lucide-react';
import { ICU_TRUTH, useExplorer, type IcuVerdict } from '../context/ExplorerContext';
import { DossierTrigger } from '../../v9/components/NoesisDossierSheet';
import { LabHonestyBadge } from '../../v9/components/NoesisInstrumentFrame';
import { NoesisBrainStage3D } from '../../v10/webgl/NoesisBrainStage3D';
import { ruTypo } from '../../v9/utils/ruTypo';

import { useI18n } from '../../i18n/I18nContext';
import { localizeDeep, tr, trf } from '../../i18n/translate';

interface Chapter6IcuJournalProps {
  onDarkInView: (inView: boolean) => void;
  onNextChapter: () => void;
}

interface PatientCase {
  id: 'p1' | 'p2' | 'p3';
  code: string;
  genitive: string;
  bedTitle: string;
  clinicalChart: string;
  pci: number;
  zipRetainedPct: number; // How much of the signal survives ZIP compression (high = complex, low = stereotyped!)
  decay: number;
  complexity: number;
  spread: number;
  echoPatternHint: string;
  revealFact: string;
}

interface PciAnalogyCase {
  id: 'pillow' | 'bell' | 'orchestra';
  title: string;
  stateLabel: string;
  pci: number;
  zipRatio: string;
  explain: string;
  wavePath: string;
  above: boolean;
}

const _RAW_PCI_ANALOGIES: PciAnalogyCase[] = [
  {
    id: 'pillow',
    title: '1. Удар по подушке',
    stateLabel: 'Кома / Пропофол · нет связности',
    pci: 0.18,
    zipRatio: 'ZIP сжал на 82%',
    explain:
      'Магнитный импульс даёт глухой, короткий всплеск в одной точке и сразу гаснет. Простой узор сжимается как крошечный ZIP-файл — внутри темно.',
    wavePath: 'M 4 22 L 26 22 L 36 8 L 48 25 L 62 21 L 196 22',
    above: false,
  },
  {
    id: 'bell',
    title: '2. Один большой колокол',
    stateLabel: 'Глубокий сон (NREM) · нет разнообразия',
    pci: 0.24,
    zipRatio: 'ZIP сжал на 76%',
    explain:
      'Волна разлетается по всей коре, НО все зоны гудят монотонно в унисон. Повторяющийся ритм ZIP снова легко сжимает — сознания всё ещё нет.',
    wavePath: 'M 4 22 Q 20 6, 36 22 T 68 22 T 100 22 T 132 22 T 164 22 T 196 22',
    above: false,
  },
  {
    id: 'orchestra',
    title: '3. Оркестр колокольчиков',
    stateLabel: 'Бодрствование / Скрытое сознание',
    pci: 0.54,
    zipRatio: 'ZIP почти бессилен',
    explain:
      'Импульс запускает сложный, неповторяющийся перезвон по обоим полушариям: есть и связность, и разнообразие. Сжать это невозможно — внутри кто-то есть!',
    wavePath:
      'M 4 22 L 22 22 L 30 6 L 40 34 L 52 12 L 66 28 L 80 9 L 94 31 L 110 14 L 126 26 L 142 11 L 158 29 L 176 17 L 196 22',
    above: true,
  },
];

const _RAW_PATIENTS: PatientCase[] = [
  {
    id: 'p1',
    code: 'ПАЦИЕНТ № 01',
    genitive: 'ПАЦИЕНТА № 01',
    bedTitle: 'Койка 04 · Травма головы · 6 сут.',
    clinicalChart:
      'Глаза закрыты, на голос и прикосновения не реагирует. Родственники спрашивают, слышит ли он их.',
    pci: 0.21,
    zipRetainedPct: 24,
    decay: 3.1,
    complexity: 0.14,
    spread: 0.24,
    echoPatternHint: 'Эхо гаснет вблизи Pz за 60 мс; ZIP сжал 76% записи.',
    revealFact:
      'Глубокая бессознательная кома (PCI* = 0.21 < 0.31). Магнитный импульс вызывает лишь глухой локальный удар («подушка») без сложного эха по коре.',
  },
  {
    id: 'p2',
    code: 'ПАЦИЕНТ № 02',
    genitive: 'ПАЦИЕНТА № 02',
    bedTitle: 'Койка 09 · Инсульт ствола · 19 сут.',
    clinicalChart:
      'Полная внешняя неподвижность. По внешним тестам поставлен диагноз «вегетативное состояние».',
    pci: 0.44,
    zipRetainedPct: 72,
    decay: 0.72,
    complexity: 0.92,
    spread: 0.95,
    echoPatternHint: 'Разнообразный перезвон охватил все 5 каналов; ZIP почти не сжал запись.',
    revealFact:
      'Скрытое сознание (PCI* = 0.44 > 0.31)! Как доказало исследование NEJM (август 2024), каждый четвёртый такой пациент (60 из 241 — ровно 25%) полностью понимает речь врача внутри парализованного тела.',
  },
  {
    id: 'p3',
    code: 'ПАЦИЕНТ № 03',
    genitive: 'ПАЦИЕНТА № 03',
    bedTitle: 'Койка 12 · Остановка сердца',
    clinicalChart:
      'Внешне нет ни моргания, ни сжатия руки по команде. Пограничный случай — оцените форму волны и сжимаемость эха.',
    pci: 0.37,
    zipRetainedPct: 59,
    decay: 0.96,
    complexity: 0.76,
    spread: 0.84,
    echoPatternHint: 'Сложное, неповторяющееся эхо дошло до Fz и T4; ZIP оставил 59% объёма.',
    revealFact:
      'Выше золотого порога Массимини (PCI* = 0.37 > 0.31)! Сложная волна пересекает оба полушария: здесь сохраняется остров внутреннего опыта, и пациенту нужны бережное общение и нейрореабилитация.',
  },
];

const CHANNEL_COUNT = 5;
const SAMPLES = 96;

/**
 * ACT IV · CHAPTER VI: "Тихий свет в реанимации" (Bug #9 Fixes!):
 * 1. REMOVED head-ring alpha leak (ring opacity is strictly neutral before verdict!).
 * 2. HIDES exact PCI* number and 0.31 gauge UNTIL after the reader inspects the 5-channel EEG + runs live visual ZIP compression and commits to a diagnosis!
 *    (Eliminates trivial "0.44 > 0.31" arithmetic spoiler and turns the shift into genuine clinical reasoning!)
 * 3. Adds dark Level-2 Archival Dossier trigger ("icu-cmd-2024" — Owen Tennis Test + NEJM Aug 2024).
 */
export function Chapter6IcuJournal({
  onDarkInView,
  onNextChapter: _onNextChapter,
}: Chapter6IcuJournalProps) {
  const { lang } = useI18n();
  void lang;
  const PCI_ANALOGIES = localizeDeep(_RAW_PCI_ANALOGIES);
  const PATIENTS = localizeDeep(_RAW_PATIENTS);
  const { state, setIcuDiagnosis, icuStats } = useExplorer();
  const sectionRef = useRef<HTMLElement | null>(null);
  // Start 3-pole prelude from silence -> bell -> orchestra (natural beginner ramp!)
  const [analogyId, setAnalogyId] = useState<'pillow' | 'bell' | 'orchestra'>('pillow');
  const [activeId, setActiveId] = useState<'p1' | 'p2' | 'p3'>('p1');
  // Method P0-1 Fix: Initialize zappedMap & zippedMap from persisted icuDiagnoses so F5 / returning from Passport NEVER desyncs EEG!
  const [zappedMap, setZappedMap] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const k of Object.keys(state.icuDiagnoses)) init[k] = true;
    return init;
  });
  const [zippedMap, setZippedMap] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const k of Object.keys(state.icuDiagnoses)) init[k] = true;
    return init;
  });
  const [pulseKey, setPulseKey] = useState(0);
  const [sweepProgress, setSweepProgress] = useState(() => (state.icuDiagnoses.p1 ? 1 : 0));

  const analogy = PCI_ANALOGIES.find((a) => a.id === analogyId) ?? PCI_ANALOGIES[0];
  const patient = PATIENTS.find((p) => p.id === activeId) ?? PATIENTS[0];
  const userVerdict = state.icuDiagnoses[patient.id];
  const isDiagnosed = Boolean(userVerdict);
  const isZapped = Boolean(zappedMap[patient.id] || isDiagnosed);
  const isZipped = Boolean(zippedMap[patient.id] || isDiagnosed);
  const truth = ICU_TRUTH[patient.id];
  const isAbove = patient.pci >= 0.31;

  // Strictly neutral clinical amber until diagnosed!
  const activeWaveColor = isDiagnosed ? (isAbove ? '#34D399' : '#94A3B8') : '#E5C67A';

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => onDarkInView(entry.isIntersecting),
      { rootMargin: '-8% 0px -75% 0px', threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onDarkInView]);

  // Keep local zapped/zipped maps synchronized if persisted diagnoses hydrate or reset
  useEffect(() => {
    const diagnosedIds = Object.keys(state.icuDiagnoses);
    if (diagnosedIds.length === 0) return;
    setZappedMap((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const k of diagnosedIds) {
        if (!next[k]) {
          next[k] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    setZippedMap((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const k of diagnosedIds) {
        if (!next[k]) {
          next[k] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [state.icuDiagnoses]);

  // Real-time TMS-EEG oscilloscope sweep when ZAP is fired — OR immediate full wave (1.0) when viewing an already-diagnosed persisted patient!
  useEffect(() => {
    const alreadyDiagnosed = Boolean(state.icuDiagnoses[activeId]);
    if (!zappedMap[activeId] && !alreadyDiagnosed) {
      setSweepProgress(0);
      return;
    }
    if (alreadyDiagnosed && pulseKey === 0) {
      setSweepProgress(1);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const duration = 920;
    setSweepProgress(0);

    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      setSweepProgress(eased);
      if (t < 1) rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [activeId, pulseKey, zappedMap, state.icuDiagnoses]);

  const handleZap = () => {
    setZappedMap((prev) => ({ ...prev, [patient.id]: true }));
    setPulseKey((k) => k + 1);
  };

  const handleRunZip = () => {
    if (!isZapped) return;
    setZippedMap((prev) => ({ ...prev, [patient.id]: true }));
  };

  const handleDiagnose = (verdict: IcuVerdict) => {
    if (!isZapped) return;
    setZippedMap((prev) => ({ ...prev, [patient.id]: true }));
    setIcuDiagnosis(patient.id, verdict);
  };

  const { channelPaths, xScale } = useMemo(() => {
    const width = 680;
    const xs = scaleLinear().domain([0, SAMPLES - 1]).range([28, width - 18]);

    const paths: string[] = [];
    for (let ch = 0; ch < CHANNEL_COUNT; ch += 1) {
      const baseY = 36 + ch * 44;
      const ys = scaleLinear().domain([-1, 1]).range([baseY + 19, baseY - 19]);
      const pts: [number, number][] = [];

      for (let i = 0; i < SAMPLES; i += 1) {
        const dt = (i - 10) / 26;
        let val = 0;
        if (dt < 0) {
          val = Math.sin(i * 0.7 + ch * 1.3) * 0.04;
        } else {
          const envelope = Math.exp(-dt * patient.decay);
          const primary = Math.sin(dt * 8.5 + ch * 0.85) * 0.72;
          const harmonic1 = Math.sin(dt * (16 + ch * 3.1) - ch * 1.7) * 0.34 * patient.complexity;
          const harmonic2 = Math.cos(dt * (27 - ch * 2.4) + ch * 2.2) * 0.22 * patient.complexity;
          const spatialGain =
            ch === 2 ? 1 : Math.max(0.12, patient.spread - Math.abs(ch - 2) * (1 - patient.spread) * 0.45);
          val = envelope * (primary + harmonic1 + harmonic2) * spatialGain;
        }
        pts.push([xs(i), ys(Math.max(-1, Math.min(1, val)))]);
      }

      const gen = line<[number, number]>()
        .x((d) => d[0])
        .y((d) => d[1])
        .curve(curveMonotoneX);

      paths.push(gen(pts) ?? '');
    }

    return { channelPaths: paths, xScale: xs };
  }, [patient]);

  const pciBarPct = isDiagnosed ? Math.min(100, (patient.pci / 0.65) * 100) : 0;
  const thresholdPct = (0.31 / 0.65) * 100;
  const zapX = xScale(10);

  return (
    <section
      id="ch-6"
      ref={sectionRef}
      data-hud-theme="dark"
      className="relative bg-[#0B0D11] text-[#FAF9F5] pt-14 pb-20 md:pt-18 md:pb-24 overflow-hidden scroll-mt-0"
      aria-label={tr("Глава 07 — Тихий свет в реанимации")}
    >
      <div className="max-w-[1240px] mx-auto px-5 md:px-12 lg:px-20">
        {/* Dark Folio Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#FAF9F5]/14 font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#B2BDD0]">
          <span className="text-[#34D399] font-semibold">{tr('АКТ IV · ГРАНИЦЫ РАЗУМА · ГЛАВА 07')}</span>
          <span>{tr('ДЕЖУРСТВО В РЕАНИМАЦИИ · NEJM 2024 · стр. 108')}</span>
        </div>

        {/* Clinical Opening */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-7">
            <h2 className="text-[clamp(30px,4vw,52px)] leading-[1.06] tracking-[-0.03em]">
              <span className="font-display font-bold block text-[#FAF9F5]">{tr('Постучать по мозгу')}</span>
              <span className="font-serif-display italic font-normal text-[#C8D0DC] block mt-1">
                {tr('и услышать эхо разума.')}</span>
            </h2>
          </div>
          <div className="lg:col-span-5 text-[15px] leading-[1.62] text-[#B8C2D2]">
            <p>
              {ruTypo(
                tr('В августе 2024 года журнал NEJM потряс медицину: у '),
              )}
              <strong className="text-[#34D399]">{tr('25% неподвижных пациентов в коме')}</strong>
              {lang === 'zh' ? '' : ' '}
              {tr('(60 из 241) сохраняется скрытое сознание — они слышат врачей, но не могут подать знак. Как их найти?')}
            </p>
          </div>
        </div>

        {/* 15-SECOND PRELUDE: 3-POLE PCI* = 0.31 + ZIP INTUITION */}
        <div className="mt-9 rounded-[22px] bg-[#181C23] border border-[#FAF9F5]/12 p-5 md:p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <div className="font-mono-tech text-[10.5px] uppercase tracking-[0.14em] text-[#FACC15] font-semibold">
                {tr('КАК РАБОТАЕТ ИНДЕКС PCI* И ОТКУДА ВЗЯЛОСЬ ЧИСЛО 0.31 (15 СЕК)')}</div>
              <p className="text-[14px] leading-[1.6] text-[#C8D0DC] mt-1.5 max-w-3xl">
                {ruTypo(
                  tr('Врач подносит к голове магнитную катушку (ТМС — безболезненный щелчок), а датчики ЭЭГ записывают эхо. Затем компьютер сжимает запись как ZIP-архив (алгоритм Лемпеля — Зива) и выдаёт число от 0 до 1 — '),
                )}
                <code className="text-[#FACC15]">PCI*</code>{tr('. Команда Марчелло Массимини проверила прибор на 150 людях в сознании и под наркозом: ровно на отметке')} <strong className="text-[#FACC15]">0.31</strong> {tr('прошла почти безошибочная граница.')}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {PCI_ANALOGIES.map((item) => {
                const active = item.id === analogy.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAnalogyId(item.id)}
                    className={`v6-pill text-left p-3.5 rounded-xl border cursor-pointer transition-all ${
                      active
                        ? 'bg-[#FAF9F5] text-[#141413] border-[#FAF9F5]'
                        : 'bg-[#111419] hover:bg-[#1E232C] text-[#D8DEE9] border-[#FAF9F5]/12'
                    }`}
                  >
                    <div className="font-display font-bold text-[13.5px]">{item.title}</div>
                    <div className={`font-mono-tech text-[10.5px] mt-1 ${active ? 'text-[#4B4A46]' : 'text-[#C6CFE0]'}`}>
                      {item.stateLabel}
                    </div>
                    <div
                      className={`font-mono-tech text-[12px] font-bold mt-2 ${
                        item.above
                          ? active
                            ? 'text-[#0D7A5F]'
                            : 'text-[#34D399]'
                          : active
                            ? 'text-[#C83509]'
                            : 'text-[#CBD5E1]'
                      }`}
                    >
                      PCI* = {item.pci.toFixed(2)} {item.above ? '> 0.31' : '< 0.31'}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-5 rounded-xl bg-[#0D1015] border border-[#FAF9F5]/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between font-mono-tech text-[10.5px] uppercase tracking-[0.11em]">
                <span className="text-[#FACC15]">{analogy.zipRatio}</span>
                <span className={analogy.above ? 'text-[#34D399] font-semibold' : 'text-[#B8C4D6]'}>
                  {analogy.above ? tr('ВЫШЕ ПОРОГА 0.31 · СОЗНАНИЕ') : tr('НИЖЕ ПОРОГА 0.31 · ТИШИНА')}
                </span>
              </div>
              <svg viewBox="0 0 200 42" className="w-full h-10 block">
                <line x1="0" y1="22" x2="200" y2="22" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
                <path
                  d={analogy.wavePath}
                  fill="none"
                  stroke={analogy.above ? '#34D399' : '#94A3B8'}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <p className="text-[12.5px] leading-[1.52] text-[#B7C0CE]">{ruTypo(analogy.explain)}</p>
            </div>
          </div>
        </div>

        {/* HANDS-ON ICU SHIFT: 3 ANONYMOUS PATIENTS */}
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#B4C0D2] mr-1">
              {tr('ВАШЕ ДЕЖУРСТВО:')}</span>
            {PATIENTS.map((p) => {
              const active = p.id === activeId;
              const verdict = state.icuDiagnoses[p.id];
              const isRight = verdict && verdict === ICU_TRUTH[p.id];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActiveId(p.id)}
                  className={`v6-pill px-4 py-2 rounded-full border text-[13px] font-medium inline-flex items-center gap-2.5 cursor-pointer ${
                    active
                      ? 'bg-[#FAF9F5] text-[#141413] border-[#FAF9F5]'
                      : 'bg-[#FAF9F5]/6 text-[#D8DEE9] border-[#FAF9F5]/14 hover:bg-[#FAF9F5]/12'
                  }`}
                >
                  <span>{p.code}</span>
                  {verdict && (
                    <span className={isRight ? 'text-[#0D7A5F]' : 'text-[#FC4109]'}>
                      {isRight ? '✓' : '✕'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <LabHonestyBadge badge="reconstruction" dark />
            <div className="px-4 py-2 rounded-full bg-[#181C23] border border-[#FAF9F5]/12 font-mono-tech text-[11px] text-[#C8D0DC]">
              <span>{tr('ТОЧНОСТЬ ДЕЖУРСТВА:')} </span>
              <span className="text-[#34D399] font-semibold">
                {icuStats.correct} / {icuStats.total}
              </span>
            </div>
          </div>
        </div>

        {/* MAIN CLINICAL CONSOLE */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 4 cols: Patient Chart (Visual P0-2 Fix: 2 crisp stacked lines — ZERO text clipping!) */}
          <div className="lg:col-span-4 rounded-[22px] bg-[#181C23] border border-[#FAF9F5]/10 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="space-y-1 font-mono-tech text-[11px]">
                <div className="text-[#DCE3EE] font-medium">{patient.bedTitle}</div>
                <div
                  className="text-[10.5px] uppercase tracking-[0.11em] font-semibold"
                  style={{ color: isDiagnosed ? activeWaveColor : isZapped ? '#E5C67A' : '#9AA7BA' }}
                >
                  {isDiagnosed
                    ? trf('РАСКРЫТО: PCI* = {pci}', { pci: patient.pci.toFixed(2) })
                    : isZapped
                      ? tr('● ЭХО СНЯТО · СЛЕПОЙ ТЕСТ')
                      : tr('○ НЕТ ЗАМЕРА')}
                </div>
              </div>
              <p className="text-[13px] leading-[1.52] text-[#A8B2C1]">{ruTypo(patient.clinicalChart)}</p>
            </div>

            {/* Real Darkroom 122k PBR 3D MRI Brain (TMS-EEG PCI* cortical propagation wave from Pz — neutral amber before diagnosis!) */}
            <div className="relative w-full h-[220px] rounded-xl overflow-hidden bg-[#0E1117] border border-[#FAF9F5]/10">
              <NoesisBrainStage3D
                mode="tms"
                dark
                focusMode={isDiagnosed ? (patient.spread > 0.5 ? 1 : 0) : patient.spread > 0.5 ? 3 : 2}
                pulseKey={isZapped ? pulseKey + (patient.id === 'p1' ? 10 : patient.id === 'p2' ? 20 : 30) : 0}
                className="w-full h-full"
                caption={tr("МРТ · СТИМУЛ Pz (ТЕМЯ)")}
              />
            </div>

            <button
              type="button"
              onClick={handleZap}
              className="v6-pill w-full py-2.5 px-4 rounded-full bg-[#FC4109] hover:bg-[#E53906] text-[#FAF9F5] font-sans-ui text-[13.5px] font-medium inline-flex items-center justify-center gap-2 shadow-[0_12px_30px_rgba(252,65,9,0.28)] cursor-pointer"
            >
              <Zap className="w-4 h-4 fill-current" />
              <span>{isZapped ? tr('Повторить магнитный импульс') : tr('Шаг 1 · Подать магнитный импульс (ZAP)')}</span>
            </button>
          </div>

          {/* Right 8 cols: 5-Channel EEG + Visual ZIP Compression Check + Blind Diagnosis -> Reveal PCI* */}
          <div className="lg:col-span-8 rounded-[22px] bg-[#181C23] border border-[#FAF9F5]/10 p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 font-mono-tech text-[11px]">
              <span className="text-[#DCE3EE]">
                {isZapped
                  ? tr('5-КАНАЛЬНАЯ ЭЭГ (Fz лоб · Pz темя · T4 висок) · 0 → 300 МС')
                  : tr('НАЖМИТЕ «ШАГ 1 · ПОДАТЬ ИМПУЛЬС», ЧТОБЫ СНЯТЬ ЭХО КОРЫ')}
              </span>
              <span className="text-[#FACC15]">{tr('ПОРОГ МАССИМИНИ: PCI* = 0.31')}</span>
            </div>

            <div className="relative rounded-2xl bg-[#0D1015] border border-[#FAF9F5]/8 p-2.5 overflow-hidden">
              <svg viewBox="0 0 680 250" className="w-full h-[170px] md:h-[180px] block">
                <defs>
                  <clipPath id="icuSweepClip">
                    <rect x="0" y="0" width={Math.max(0, 680 * sweepProgress)} height="250" />
                  </clipPath>
                </defs>

                {[10, 32, 54, 76, 94].map((sampleIdx) => (
                  <line
                    key={sampleIdx}
                    x1={xScale(sampleIdx)}
                    y1="10"
                    x2={xScale(sampleIdx)}
                    y2="240"
                    stroke="rgba(255,255,255,0.05)"
                    strokeWidth="1"
                  />
                ))}

                <line x1={zapX} y1="8" x2={zapX} y2="242" stroke="#FC4109" strokeWidth="1.5" strokeDasharray="4 4" />
                <text x={zapX + 6} y="20" fill="#FC4109" fontSize="10" fontFamily="JetBrains Mono Variable, monospace">
                  {tr('ZAP · 0 мс')}</text>

                {['Fz', 'Cz', 'Pz', 'O1', 'T4'].map((lbl, ch) => (
                  <text
                    key={lbl}
                    x="4"
                    y={40 + ch * 44}
                    fill="#B6C2D4"
                    fontSize="12"
                    fontWeight="600"
                    fontFamily="JetBrains Mono Variable, monospace"
                  >
                    {lbl}
                  </text>
                ))}

                {isZapped ? (
                  <g clipPath="url(#icuSweepClip)">
                    {channelPaths.map((d, ch) => (
                      <path
                        key={ch}
                        d={d}
                        fill="none"
                        stroke={activeWaveColor}
                        strokeWidth={ch === 2 ? 2.15 : 1.35}
                        opacity={ch === 2 ? 0.96 : 0.48}
                      />
                    ))}
                  </g>
                ) : (
                  <text
                    x="355"
                    y="128"
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="13"
                    fontFamily="JetBrains Mono Variable, monospace"
                  >
                    {tr('ОЖИДАНИЕ МАГНИТНОГО ИМПУЛЬСА…')}
                  </text>
                )}
              </svg>
            </div>

            {/* BUG #9 FIX: Live Visual ZIP Compression Probe BEFORE Diagnosis -> Exact PCI* Reveals AFTER Diagnosis! */}
            <div className="rounded-xl bg-[#0D1015] border border-[#FAF9F5]/10 p-4 space-y-3">
              {!isDiagnosed ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-tech text-[10.5px] uppercase tracking-[0.11em] text-[#9AA3B2]">
                      {tr('ОЦЕНКА СЛОЖНОСТИ ЭХА (ЧИСЛО PCI* СКРЫТО ДО ВАШЕГО ВЕРДИКТА)')}</span>
                    <button
                      type="button"
                      disabled={!isZapped}
                      onClick={handleRunZip}
                      className={`v6-pill px-3 py-1 rounded-full border font-mono-tech text-[10px] uppercase tracking-[0.1em] inline-flex items-center gap-1.5 ${
                        !isZapped
                          ? 'bg-[#FAF9F5]/4 text-[#64748B] border-[#FAF9F5]/8 cursor-not-allowed'
                          : isZipped
                            ? 'bg-[#E5C67A]/16 text-[#E5C67A] border-[#E5C67A]/40 cursor-pointer'
                            : 'bg-[#FAF9F5]/10 hover:bg-[#FAF9F5]/18 text-[#FAF9F5] border-[#FAF9F5]/20 cursor-pointer'
                      }`}
                    >
                      <FileArchive className="w-3.5 h-3.5" />
                      <span>{isZipped ? tr('ZIP-тест выполнен') : tr('Проверить сжатие ZIP')}</span>
                    </button>
                  </div>

                  {isZipped ? (
                    <div className="space-y-2 animate-[beatRise_220ms_ease]">
                      <div className="flex items-center justify-between font-mono-tech text-[11px]">
                        <span className="text-[#C8D0DC]">{tr('Объём записи после ZIP-сжатия:')}</span>
                        <span className="text-[#E5C67A] font-semibold">
                          {trf('осталось {pct}% сигнала', { pct: patient.zipRetainedPct })}
                        </span>
                      </div>
                      {/* Neutral segmented compression bar (no green/red answer leak!) */}
                      <div className="h-2.5 w-full rounded-full bg-[#FAF9F5]/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#E5C67A] transition-all duration-500"
                          style={{ width: `${patient.zipRetainedPct}%` }}
                        />
                      </div>
                      <p className="text-[12.5px] text-[#9AA3B2]">
                        {ruTypo(patient.echoPatternHint)}{' '}
                        {tr('Сделайте вывод сами по форме волн и шкале сжатия выше.')}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[12.5px] text-[#7D8796]">
                      {isZapped
                        ? tr('Изучите 5 каналов ЭЭГ выше: эхо замерло локально («подушка») или разлетелось сложным перезвоном («оркестр»)? При желании нажмите «Проверить сжатие ZIP».')
                        : tr('Сначала подайте магнитный импульс (ZAP), чтобы увидеть 5-канальное эхо.')}
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between font-mono-tech text-[11px] mb-2">
                    <span className="text-[#9AA3B2]">{tr('РАСКРЫТЫЙ ИНДЕКС PCI* (ПОРОГ МАССИМИНИ 0.31)')}</span>
                    <span className="text-base font-semibold" style={{ color: activeWaveColor }}>
                      PCI* = {patient.pci.toFixed(2)} {isAbove ? '> 0.31' : '< 0.31'}
                    </span>
                  </div>
                  <div className="relative h-3 w-full rounded-full bg-[#FAF9F5]/10 overflow-visible mb-4">
                    <div
                      className="h-full rounded-full transition-all duration-500 ease-out"
                      style={{
                        width: `${pciBarPct}%`,
                        backgroundColor: activeWaveColor,
                      }}
                    />
                    <div className="absolute -top-1.5 -bottom-1.5 w-[2px] bg-[#FACC15]" style={{ left: `${thresholdPct}%` }}>
                      <span className="absolute top-5 -translate-x-1/2 font-mono-tech text-[10px] font-semibold text-[#FACC15] whitespace-nowrap">
                        0.31
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Step 2: Physician's Diagnosis Decision */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 font-mono-tech text-[10.5px] uppercase tracking-[0.12em] text-[#9AA3B2]">
                <span>
                  {trf('ШАГ 2 · ВАШ КЛИНИЧЕСКИЙ ДИАГНОЗ ДЛЯ {patient}:', { patient: patient.genitive })}
                </span>
                {!isZapped && (
                  <span className="inline-flex items-center gap-1 text-[#FACC15]">
                    <Lock className="w-3 h-3" />
                    <span>{tr('Сначала подайте импульс')}</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={!isZapped}
                  onClick={() => handleDiagnose('coma')}
                  className={`v6-pill px-4 py-3 rounded-xl border text-left text-[13.5px] font-medium ${
                    !isZapped
                      ? 'bg-[#FAF9F5]/4 text-[#64748B] border-[#FAF9F5]/8 cursor-not-allowed'
                      : userVerdict === 'coma'
                        ? 'bg-[#FAF9F5] text-[#141413] border-[#FAF9F5] cursor-pointer'
                        : 'bg-[#FAF9F5]/6 hover:bg-[#FAF9F5]/12 text-[#FAF9F5] border-[#FAF9F5]/16 cursor-pointer'
                  }`}
                >
                  {tr('Глубокая кома (нет сознания)')}
                </button>
                <button
                  type="button"
                  disabled={!isZapped}
                  onClick={() => handleDiagnose('cmd')}
                  className={`v6-pill px-4 py-3 rounded-xl border text-left text-[13.5px] font-medium ${
                    !isZapped
                      ? 'bg-[#FAF9F5]/4 text-[#64748B] border-[#FAF9F5]/8 cursor-not-allowed'
                      : userVerdict === 'cmd'
                        ? 'bg-[#34D399] text-[#081A14] border-[#34D399] cursor-pointer'
                        : 'bg-[#FAF9F5]/6 hover:bg-[#FAF9F5]/12 text-[#FAF9F5] border-[#FAF9F5]/16 cursor-pointer'
                  }`}
                >
                  {tr('Скрытое сознание (пациент слышит!)')}
                </button>
              </div>

              {userVerdict && (
                <div
                  className={`p-4 rounded-xl border text-[13.5px] leading-[1.58] flex items-start gap-3 animate-[beatRise_300ms_ease] ${
                    userVerdict === truth
                      ? 'bg-[#34D399]/12 border-[#34D399]/35 text-[#D8F5E8]'
                      : 'bg-[#FC4109]/14 border-[#FC4109]/40 text-[#FFE2D9]'
                  }`}
                >
                  {userVerdict === truth ? (
                    <CheckCircle2 className="w-5 h-5 text-[#34D399] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-[#FC4109] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-mono-tech text-[10.5px] uppercase tracking-[0.11em] font-semibold mb-1">
                      {userVerdict === truth ? tr('ДИАГНОЗ ПОДТВЕРЖДЁН ПРОТОКОЛОМ') : tr('КЛИНИЧЕСКАЯ ОШИБКА — СВЕРЬТЕ С ПОРОГОМ 0.31')}
                    </div>
                    <p>{ruTypo(patient.revealFact)}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Dark Archival Dossier Trigger (Single Act V transition lives cleanly in ActBottomTurn below!) */}
        <div className="mt-10 pt-6 border-t border-[#FAF9F5]/14 flex flex-wrap items-center justify-between gap-6">
          <DossierTrigger
            dossier="icu-cmd-2024"
            label={tr("Командный тест Оуэна («Теннис vs Дом») и данные NEJM авг. 2024 (60/241)")}
            meta={tr("Архивное досье IV.1 · Уровень 2")}
            dark
          />
          <p className="font-serif-editorial italic text-[14.5px] text-[#9AA3B2] max-w-md">
            {ruTypo('Но человек — лишь одна случайная ветка эволюции. Пора выйти из реанимации за пределы человеческой коры.')}
          </p>
        </div>
      </div>
    </section>
  );
}
