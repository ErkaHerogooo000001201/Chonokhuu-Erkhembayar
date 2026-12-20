import { useEffect, useId, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  Cloud,
  HeartPulse,
  Info,
  Minus,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  MEDICAL_CONDITIONS,
  MedicalConditionId,
  Station,
  VULNERABLE_GROUPS,
  evaluateForMedicalProfile,
  getAqiTier,
  getLocalDateKey,
  safeParseJson,
} from '../data/airQuality';

interface AdviceViewProps {
  selectedStation: Station;
  medicalConditions: MedicalConditionId[];
  onOpenMedicalModal: () => void;
}

const CHECKLIST_ITEMS = [
  {
    id: 'mask',
    label: 'Утаа ихтэй цагаар гадаа удаан гараагүй',
    borderClass: 'border-electric-cyan/45',
    checkClass: 'bg-electric-cyan border-electric-cyan text-[#0f172a]',
  },
  {
    id: 'purifier',
    label: 'Өрөөгөө чийгтэй цэвэрлэж, бүлээн ус уусан',
    borderClass: 'border-vivid-lime/45',
    checkClass: 'bg-vivid-lime border-vivid-lime text-[#0f172a]',
  },
  {
    id: 'windows',
    label: 'Утаа өтгөрөхөд цонхоо хаалттай байлгасан',
    borderClass: 'border-deep-violet/45',
    checkClass: 'bg-deep-violet border-deep-violet text-white',
  },
] as const;

const SYMPTOM_OPTIONS = [
  'Хэвийн',
  'Хамар битүүрсэн',
  'Хоолой аргасан',
  'Толгой өвдсөн',
  'Ханиалгах',
];

export function AdviceView({
  selectedStation,
  medicalConditions,
  onOpenMedicalModal,
}: AdviceViewProps) {
  const gaugeUid = useId().replace(/:/g, '');
  const exposureGradId = `${gaugeUid}-exposure`;
  const tier = getAqiTier(selectedStation.aqi);
  const assessment = evaluateForMedicalProfile(selectedStation, medicalConditions);
  const todayKey = getLocalDateKey();

  const [activeGroupId, setActiveGroupId] = useState<string | null>(VULNERABLE_GROUPS[0]?.id ?? null);
  const [outdoorMins, setOutdoorMins] = useState<number>(45);

  const [checkedProtection, setCheckedProtection] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`ub_air_protection_${todayKey}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return ['purifier'];
  });

  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`ub_air_symptoms_${todayKey}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return ['Хэвийн'];
  });

  const { user, authReady, profileReadyUid, loadDailyHealthLog, saveDailyHealthLog } =
    useFirebase();
  const hydratedLogKeyRef = useRef<string | null>(null);
  const isDirtyRef = useRef<boolean>(false);

  useEffect(() => {
    if (!authReady || !user || profileReadyUid !== user.uid) {
      if (!user) {
        hydratedLogKeyRef.current = null;
        isDirtyRef.current = false;
      }
      return;
    }

    const logKey = `${user.uid}_${todayKey}`;
    if (hydratedLogKeyRef.current === logKey) return;
    hydratedLogKeyRef.current = logKey;
    isDirtyRef.current = false;

    let cancelled = false;
    loadDailyHealthLog(user.uid, todayKey)
      .then((cloudLog) => {
        if (cancelled || !cloudLog) return;
        isDirtyRef.current = false;
        setCheckedProtection(cloudLog.checkedProtection);
        setSelectedSymptoms(cloudLog.selectedSymptoms);
        setOutdoorMins(cloudLog.outdoorMins);
      })
      .catch((err) => {
        console.error('Failed to load daily health log:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user, profileReadyUid, todayKey, loadDailyHealthLog]);

  useEffect(() => {
    try {
      localStorage.setItem(`ub_air_protection_${todayKey}`, JSON.stringify(checkedProtection));
    } catch {
      // ignore
    }
  }, [checkedProtection, todayKey]);

  useEffect(() => {
    try {
      localStorage.setItem(`ub_air_symptoms_${todayKey}`, JSON.stringify(selectedSymptoms));
    } catch {
      // ignore
    }
  }, [selectedSymptoms, todayKey]);

  useEffect(() => {
    if (!authReady || !user || profileReadyUid !== user.uid || !isDirtyRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      isDirtyRef.current = false;
      saveDailyHealthLog(user.uid, todayKey, {
        checkedProtection,
        selectedSymptoms,
        outdoorMins,
      }).catch((err) => {
        console.error('Failed to save daily health log:', err);
      });
    }, 1200);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    authReady,
    user,
    profileReadyUid,
    todayKey,
    checkedProtection,
    selectedSymptoms,
    outdoorMins,
    saveDailyHealthLog,
  ]);

  const toggleProtection = (id: string) => {
    isDirtyRef.current = true;
    setCheckedProtection((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSymptom = (sym: string) => {
    isDirtyRef.current = true;
    if (sym === 'Хэвийн') {
      setSelectedSymptoms(['Хэвийн']);
      return;
    }
    setSelectedSymptoms((prev) => {
      const withoutNormal = prev.filter((s) => s !== 'Хэвийн');
      if (withoutNormal.includes(sym)) {
        const next = withoutNormal.filter((s) => s !== sym);
        return next.length === 0 ? ['Хэвийн'] : next;
      }
      return [...withoutNormal, sym];
    });
  };

  // Exposure Gauge calculation (AQI + outdoor time minus mask/purifier protection)
  const maskReduction = checkedProtection.includes('mask') ? 0.42 : 1.0;
  const indoorReduction =
    (checkedProtection.includes('purifier') ? 0.1 : 0) +
    (checkedProtection.includes('windows') ? 0.08 : 0);
  const rawExposure =
    (selectedStation.aqi / Math.max(80, assessment.dangerLimit)) *
    (outdoorMins / 60) *
    65 *
    maskReduction *
    (1 - indoorReduction);
  const exposurePct = Math.max(8, Math.min(98, Math.round(rawExposure)));
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (exposurePct / 100) * ringCircumference;

  interface SavedAiAdviceItem {
    id: string;
    question: string;
    answer: string;
    stationName: string;
    aqi: number;
  }

  const ADVICE_HISTORY_KEY = 'ub_air_ai_advice_history_v1';
  const ADVICE_DRAFT_KEY = 'ub_air_ai_advice_draft_v1';

  const [aiQuestion, setAiQuestion] = useState<string>(() => {
    try {
      return localStorage.getItem(ADVICE_DRAFT_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [aiHistory, setAiHistory] = useState<SavedAiAdviceItem[]>(() => {
    try {
      const saved = localStorage.getItem(ADVICE_HISTORY_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed
            .filter(
              (item): item is SavedAiAdviceItem =>
                Boolean(item) &&
                typeof item.id === 'string' &&
                typeof item.question === 'string' &&
                typeof item.answer === 'string'
            )
            .slice(0, 8);
        }
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(ADVICE_DRAFT_KEY, aiQuestion);
    } catch {
      // ignore
    }
  }, [aiQuestion]);

  useEffect(() => {
    try {
      localStorage.setItem(ADVICE_HISTORY_KEY, JSON.stringify(aiHistory.slice(0, 8)));
    } catch {
      // ignore
    }
  }, [aiHistory]);

  const conditionLabels = medicalConditions
    .filter((id) => id !== 'none')
    .map((id) => MEDICAL_CONDITIONS.find((m) => m.id === id)?.label ?? id);

  const requestAiAdvice = async (customQ?: string) => {
    const questionText = (customQ ?? aiQuestion).trim();
    const displayQuestion =
      questionText || `${selectedStation.name} (AQI ${selectedStation.aqi}) · Өнөөдрийн зөвлөгөө`;
    const itemId = `adv_${Date.now()}`;

    setAiLoading(true);
    setAiNotice(null);
    if (questionText) setAiQuestion('');

    try {
      const response = await fetch('/api/ai/advice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stream: true,
          selectedStation: {
            name: selectedStation.name,
            fullDistrict: selectedStation.fullDistrict,
            aqi: selectedStation.aqi,
            pm25: selectedStation.pm25,
            temp: selectedStation.temp,
            wind: selectedStation.wind,
            isPredicted: selectedStation.isPredicted,
          },
          medicalConditions: conditionLabels,
          stayLimitText: assessment.stayLimitText,
          customQuestion: questionText,
        }),
      });

      const contentType = response.headers.get('content-type') || '';

      if (response.ok && contentType.includes('text/plain') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = '';
        let inserted = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunkText = decoder.decode(value, { stream: true });
          if (!chunkText) continue;
          accumulated += chunkText;
          if (!inserted) {
            inserted = true;
            setAiHistory((prev) => [
              {
                id: itemId,
                question: displayQuestion,
                answer: accumulated,
                stationName: selectedStation.name,
                aqi: selectedStation.aqi,
              },
              ...prev.slice(0, 7),
            ]);
          } else {
            const snapshot = accumulated;
            setAiHistory((prev) =>
              prev.map((item) => (item.id === itemId ? { ...item, answer: snapshot } : item))
            );
          }
        }

        const flush = decoder.decode();
        if (flush) {
          accumulated += flush;
          const snapshot = accumulated;
          setAiHistory((prev) =>
            prev.map((item) => (item.id === itemId ? { ...item, answer: snapshot } : item))
          );
        }

        if (!accumulated.trim()) {
          setAiNotice('AI зөвлөгөө авч чадсангүй. Дахин оролдоно уу.');
        }
        return;
      }

      const parsed = await safeParseJson<{
        advice?: string;
        error?: string;
        code?: string;
      }>(response);

      if (parsed.isHtmlFallback || !parsed.ok || !parsed.data) {
        setAiNotice(
          'AI сервер рүү шууд холбогдож чадсангүй. Settings > Secrets хэсэгт API түлхүүрээ нэмээд үндсэн Preview дээрээс оролдоно уу.'
        );
        return;
      }

      const data = parsed.data;
      if (response.status === 503 || data.code === 'AI_UNCONFIGURED') {
        setAiNotice(
          'AI туслахыг ашиглахын тулд Settings → Secrets хэсэгт Gemini API түлхүүрээ нэмээд хадгална уу.'
        );
        return;
      }
      if (!response.ok || !data.advice) {
        setAiNotice(data.error || 'AI зөвлөгөө авч чадсангүй.');
        return;
      }
      setAiHistory((prev) => [
        {
          id: itemId,
          question: displayQuestion,
          answer: data.advice as string,
          stationName: selectedStation.name,
          aqi: selectedStation.aqi,
        },
        ...prev.slice(0, 7),
      ]);
    } catch {
      setAiNotice('Сүлжээний холболтоо шалгаад дахин оролдоно уу.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="flex-1 w-full max-w-md md:max-w-[960px] mx-auto px-4 md:px-5 pt-6 pb-28 md:pb-12 flex flex-col gap-5">
      {/* Page Header & Current AQI Status */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] md:text-[32px] leading-[38px] font-bold tracking-[-0.02em] text-on-surface">
            Эрүүл мэнд ба Зөвлөгөө
          </h1>
          <p className="text-xs text-on-surface-variant mt-0.5">
            {selectedStation.name} · {selectedStation.fullDistrict}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div
            className={`inline-flex items-center px-3.5 py-1.5 rounded-xl border text-sm font-bold tabular-nums whitespace-nowrap ${tier.badgeClass}`}
          >
            AQI {selectedStation.aqi} · {tier.shortLabel}
          </div>
          <div
            className={`inline-flex items-center px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap ${assessment.verdictBadgeClass}`}
          >
            {assessment.verdictLabel}
          </div>
        </div>
      </section>

      {/* Эрүүл мэндийн өртөлт ба Хамгаалалтын Хяналт (Health Exposure Gauge + Daily Protection Checklist) */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Circular Exposure Gauge Card */}
        <div className="md:col-span-5 bg-surface-container-low/95 border border-electric-cyan/45 neon-glow-cyan rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-on-surface flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-electric-cyan-text" aria-hidden="true" />
              Өдрийн өртөлт (Exposure)
            </h2>
            <span className="text-xs font-semibold text-on-surface-variant tabular-nums">
              {outdoorMins} мин гадаа
            </span>
          </div>

          <div className="flex items-center gap-5">
            <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90">
                <defs>
                  <linearGradient id={exposureGradId} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="var(--neon-cyan)" />
                    <stop offset="100%" stopColor="var(--neon-amber)" />
                  </linearGradient>
                </defs>
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--color-surface-container-highest)"
                  strokeWidth="10"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke={`url(#${exposureGradId})`}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-on-surface tabular-nums">
                  {exposurePct}%
                </span>
                <span className="text-[10px] text-on-surface-variant">Эрсдэл</span>
              </div>
            </div>

            <div className="flex flex-col gap-2 min-w-0">
              <p className="text-xs leading-relaxed text-on-surface-variant">
                {checkedProtection.includes('mask')
                  ? 'Оргил утаатай цагаар гадаа гараагүй тул амьсгалын замын ачаалал мэдэгдэхүйц буурлаа.'
                  : 'Утаа ихтэй цагаар гадаа байх хугацаагаа багасгах нь эрүүл мэндийн эрсдэлийг хамгийн их бууруулна.'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Гадаа байх хугацааг 15 минутаар багасгах"
                  onClick={() => {
                    isDirtyRef.current = true;
                    setOutdoorMins((m) => Math.max(15, m - 15));
                  }}
                  className="w-8 h-8 rounded-lg bg-surface-container border border-outline-variant/65 flex items-center justify-center text-on-surface hover:border-electric-cyan cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-bold text-electric-cyan-text tabular-nums">
                  {outdoorMins} мин
                </span>
                <button
                  type="button"
                  aria-label="Гадаа байх хугацааг 15 минутаар нэмэх"
                  onClick={() => {
                    isDirtyRef.current = true;
                    setOutdoorMins((m) => Math.min(240, m + 15));
                  }}
                  className="w-8 h-8 rounded-lg bg-surface-container border border-outline-variant/65 flex items-center justify-center text-on-surface hover:border-electric-cyan cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Daily Protection Checklist + Symptom Quick Log */}
        <div className="md:col-span-7 bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-on-surface flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-vivid-lime-text" aria-hidden="true" />
                  Өдрийн хамгаалалт
                </h2>
                {user && profileReadyUid === user.uid && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-electric-cyan/12 border border-electric-cyan/35 text-[10px] font-semibold text-electric-cyan-text">
                    <Cloud className="w-3 h-3" aria-hidden="true" />
                    Үүлэн синк
                  </span>
                )}
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-vivid-lime/15 border border-vivid-lime/45 text-xs font-bold text-vivid-lime-text tabular-nums">
                {checkedProtection.length} / {CHECKLIST_ITEMS.length} биелсэн
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {CHECKLIST_ITEMS.map((item) => {
                const isChecked = checkedProtection.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleProtection(item.id)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-surface-container flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
                      isChecked ? item.borderClass : 'border-outline-variant/50 opacity-80'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold ${
                        isChecked ? 'text-on-surface' : 'text-on-surface-variant'
                      }`}
                    >
                      {item.label}
                    </span>
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        isChecked
                          ? item.checkClass
                          : 'border-outline bg-surface-container-lowest'
                      }`}
                    >
                      {isChecked && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-outline-variant/45">
            <p className="text-xs font-semibold text-on-surface-variant mb-2">
              Өнөөдрийн шинж тэмдэг тэмдэглэх:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SYMPTOM_OPTIONS.map((sym) => {
                const active = selectedSymptoms.includes(sym);
                return (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => toggleSymptom(sym)}
                    className={`px-2.5 py-1 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? sym === 'Хэвийн'
                          ? 'bg-vivid-lime/15 border-vivid-lime/55 text-vivid-lime-text'
                          : 'bg-neon-magenta/15 border-neon-magenta/55 text-neon-magenta-text'
                        : 'bg-surface-container border-outline-variant/55 text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Personalized Disease + Today's AQI Health Action Card */}
      <section
        className={`rounded-2xl border p-4 flex items-start gap-3 ${
          assessment.alertLevel === 'high'
            ? 'bg-aqi-unhealthy/12 border-hot-coral/50 glow-urgent text-neon-magenta-text'
            : assessment.alertLevel === 'moderate'
            ? 'bg-glowing-amber/12 border-glowing-amber/50 neon-glow-amber text-glowing-amber-text'
            : 'bg-surface-container-low border-vivid-lime/40 text-vivid-lime-text'
        }`}
      >
        <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-bold">{assessment.actionHeadline}</h2>
          <p className="text-xs mt-0.5 leading-relaxed text-on-surface-variant">
            {assessment.actionDetail}
          </p>
        </div>
      </section>

      {/* Personalized Medical Profile Banner */}
      <section className="bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-neon-magenta/15 border border-neon-magenta/40 text-neon-magenta-text flex items-center justify-center shrink-0">
            <HeartPulse className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-on-surface-variant">
              Эрүүл мэндийн тохиргоо (Аюулгүй хязгаар: ≤ {assessment.safeLimit} AQI)
            </p>
            <p className="text-sm font-bold text-on-surface truncate">
              {assessment.activeConditionLabels.length > 0
                ? assessment.activeConditionLabels.join(', ')
                : 'Онцгой эмгэггүй (Стандарт горим)'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenMedicalModal}
          className="px-4 py-2 rounded-xl bg-electric-cyan text-[#0f172a] text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
        >
          Мэдээлэл өөрчлөх
        </button>
      </section>

      {/* 3 Numbered Neon Advice Cards */}
      <section className="grid grid-cols-1 gap-3">
        {assessment.adviceItems.map((item, idx) => {
          const styles = [
            {
              card: 'border-electric-cyan/45 neon-glow-cyan',
              num: 'bg-electric-cyan/15 text-electric-cyan-text border-electric-cyan/40',
            },
            {
              card: 'border-neon-magenta/45 neon-glow-magenta',
              num: 'bg-neon-magenta/15 text-neon-magenta-text border-neon-magenta/40',
            },
            {
              card: 'border-deep-violet/45 neon-glow-violet',
              num: 'bg-deep-violet/15 text-deep-violet-text border-deep-violet/40',
            },
          ] as const;
          const st = styles[idx % styles.length] ?? styles[0];
          return (
            <div
              key={idx}
              className={`bg-surface-container-low/95 border rounded-2xl p-4 flex items-start gap-3.5 ${st.card}`}
            >
              <span
                className={`w-7 h-7 rounded-lg border text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${st.num}`}
              >
                {idx + 1}
              </span>
              <p className="text-[15px] leading-[22px] text-on-surface">{item}</p>
            </div>
          );
        })}
      </section>

      {/* Warning Card */}
      <section className="bg-aqi-unhealthy/12 border border-hot-coral/50 glow-urgent rounded-2xl px-4 py-3.5 flex flex-col gap-1">
        <p className="text-[15px] leading-[22px] font-semibold text-neon-magenta-text">
          {assessment.warningText}
        </p>
        <p className="text-xs text-on-surface-variant">
          Гадаа байх зөвлөмжит хугацаа:{' '}
          <strong className="text-on-surface">{assessment.stayLimitText}</strong>
        </p>
      </section>

      {/* 2x2 Vulnerable Groups */}
      <section className="flex flex-col gap-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
          Эмзэг бүлгийн зөвлөмж
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {VULNERABLE_GROUPS.map((group) => {
            const isActive = activeGroupId === group.id;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => setActiveGroupId(isActive ? null : group.id)}
                className={`text-left bg-surface-container-low/95 border rounded-2xl px-4 py-3.5 flex flex-col justify-center gap-1.5 transition-all duration-150 cursor-pointer ${
                  isActive
                    ? group.borderClass
                    : 'border-outline-variant/65 hover:border-electric-cyan/45'
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-bold text-on-surface">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${group.dotClass}`} />
                  {group.label}
                </span>
                {isActive && (
                  <span className="text-xs leading-relaxed text-on-surface-variant">
                    {group.note}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Integrated AI Advice Panel */}
      <section className="bg-surface-container-low/95 border border-electric-cyan/45 neon-glow-cyan rounded-2xl p-4 md:p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-outline-variant/45">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-electric-cyan-text" aria-hidden="true" />
            <h2 className="text-base font-bold text-on-surface">AI Хувийн зөвлөгөө</h2>
          </div>
          <button
            type="button"
            disabled={aiLoading}
            onClick={() => requestAiAdvice()}
            className="px-3.5 py-1.5 rounded-xl bg-electric-cyan text-[#0f172a] text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            {aiLoading ? 'Боловсруулж байна...' : 'AI-аар зөвлөгөө гаргах'}
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (aiQuestion.trim()) requestAiAdvice(aiQuestion);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={aiQuestion}
            onChange={(e) => setAiQuestion(e.target.value)}
            placeholder="Жишээ нь: Хүүхэдтэйгээ гадуур 1 цаг алхахад яах вэ?"
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-electric-cyan"
          />
          <button
            type="submit"
            disabled={aiLoading || !aiQuestion.trim()}
            aria-label="Асуух"
            className="px-4 py-2.5 rounded-xl border border-electric-cyan/45 text-electric-cyan-text text-sm font-bold hover:bg-electric-cyan/15 disabled:opacity-45 cursor-pointer flex items-center gap-1.5 shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>Асуух</span>
          </button>
        </form>

        {aiNotice && (
          <div className="rounded-xl p-3 text-xs flex items-start gap-2 border bg-surface-container border-outline-variant/65 text-on-surface-variant">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-electric-cyan-text" aria-hidden="true" />
            <span>{aiNotice}</span>
          </div>
        )}

        {aiHistory.length > 0 && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Хадгалсан хүсэлт ба хариулт ({aiHistory.length})
              </span>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => setAiHistory([])}
                className="text-[11px] font-semibold text-on-surface-variant hover:text-hot-coral-text inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
                <span>Цэвэрлэх</span>
              </button>
            </div>
            {aiHistory.map((item) => (
              <div
                key={item.id}
                className="bg-surface-container border border-electric-cyan/40 rounded-xl p-4 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-electric-cyan-text truncate">
                    {item.question}
                  </span>
                  <span className="shrink-0 text-[11px] text-on-surface-variant tabular-nums">
                    {item.stationName} · AQI {item.aqi}
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-electric-cyan/15 border border-electric-cyan/40 text-electric-cyan-text flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div className="text-sm leading-relaxed text-on-surface whitespace-pre-wrap">
                    {item.answer}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
