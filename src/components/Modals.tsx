import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Bookmark,
  Check,
  CheckCircle2,
  Cloud,
  Database,
  ExternalLink,
  HeartPulse,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Newspaper,
  Palette,
  Plus,
  Search,
  Send,
  Sparkles,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import type { AppNotificationItem, BrowserNotificationStatus } from '../utils/notifications';
import { PushAlertButton } from './PushAlertButton';
import {
  COLOR_THEMES,
  ColorThemeId,
  MEDICAL_CONDITIONS,
  MedicalConditionId,
  Station,
  evaluateForMedicalProfile,
  getAqiTier,
  predictUnrecordedPlace,
  scoreStationMatch,
} from '../data/airQuality';

export interface AlertPrefs {
  aqi150: boolean;
  morning08: boolean;
  windDrop: boolean;
}

interface StationModalProps {
  isOpen: boolean;
  stations: Station[];
  selectedStation: Station;
  medicalConditions: MedicalConditionId[];
  savedStationIds: string[];
  colorTheme: ColorThemeId;
  onToggleSaveStation: (stationId: string) => void;
  onSelectTheme: (theme: ColorThemeId) => void;
  onSelectStation: (station: Station) => void;
  onClose: () => void;
}

type ModalCategory = 'all' | 'duureg' | 'crowded' | 'area';

export function StationModal({
  isOpen,
  stations,
  selectedStation,
  medicalConditions,
  savedStationIds,
  colorTheme,
  onToggleSaveStation,
  onSelectTheme,
  onSelectStation,
  onClose,
}: StationModalProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ModalCategory>('all');
  const [showAddHint, setShowAddHint] = useState(false);
  const { user, isSigningIn, authError, clearAuthError, signInWithGoogle, signOutUser } =
    useFirebase();

  if (!isOpen) return null;

  const q = query.trim();
  const savedStations = stations.filter((s) => savedStationIds.includes(s.id));

  const filtered = stations
    .filter((s) => {
      if (category !== 'all' && s.category !== category) return false;
      return scoreStationMatch(s, q) > 0;
    })
    .sort((a, b) => {
      if (q) {
        const diff = scoreStationMatch(b, q) - scoreStationMatch(a, q);
        if (diff !== 0) return diff;
      }
      return a.aqi - b.aqi;
    });

  // ONLY predict when ZERO recorded stations match!
  const predicted =
    q.length >= 2 && filtered.length === 0 ? predictUnrecordedPlace(q, stations) : null;

  const activeThemeObj = COLOR_THEMES.find((t) => t.id === colorTheme) ?? COLOR_THEMES[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[3px] p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="station-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-surface-container-low border border-outline-variant/75 neon-glow-cyan rounded-t-2xl md:rounded-2xl p-5 flex flex-col gap-4 max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-outline-variant/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-electric-cyan/15 border border-electric-cyan/40 flex items-center justify-center text-electric-cyan-text">
              <MapPin className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="station-modal-title" className="text-base font-bold text-on-surface">
                Байршил ба Тохиргоо
              </h2>
              <p className="text-[11px] text-on-surface-variant">
                Хадгалсан цэгүүд болон бүх {stations.length} станц
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Хаах"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto pr-1">
          {/* Firebase үүлэн синк (Cloud Sync) */}
          <section className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              Үүлэн синк (Firebase)
            </h3>
            <div className="rounded-xl bg-surface-container border border-outline-variant/55 p-3.5 flex flex-col gap-2.5">
              {user ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-vivid-lime/15 border border-vivid-lime/45 text-vivid-lime-text flex items-center justify-center shrink-0">
                      <Cloud className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold text-on-surface truncate">
                          {user.displayName || 'Хэрэглэгч'}
                        </p>
                        <span className="px-1.5 py-0.5 rounded-md bg-vivid-lime/15 border border-vivid-lime/40 text-[10px] font-bold text-vivid-lime-text whitespace-nowrap">
                          Синк идэвхтэй
                        </span>
                      </div>
                      <p className="text-[11px] text-on-surface-variant truncate">{user.email}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    className="px-3 py-1.5 rounded-lg border border-outline-variant/75 text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:border-hot-coral/60 flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    Гарах
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-lg bg-electric-cyan/15 border border-electric-cyan/40 text-electric-cyan-text flex items-center justify-center shrink-0">
                      <Cloud className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <p className="text-xs text-on-surface-variant leading-snug">
                      Эрүүл мэндийн профайл, хадгалсан байршил, өдрийн тэмдэглэлээ Google бүртгэлээр хадгалах.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isSigningIn}
                    onClick={() => void signInWithGoogle()}
                    className="px-3.5 py-2 rounded-xl bg-electric-cyan text-[#0f172a] text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {isSigningIn ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {isSigningIn ? 'Нэвтэрч байна...' : 'Google-ээр нэвтрэх'}
                  </button>
                </div>
              )}

              {authError && (
                <div className="rounded-lg bg-aqi-unhealthy/10 border border-hot-coral/50 px-3 py-2 flex items-start justify-between gap-2 text-[11px] text-neon-magenta-text">
                  <div className="space-y-1">
                    <p>{authError}</p>
                    {(authError.includes('auth/unauthorized-domain') ||
                      authError.includes('auth/operation-not-allowed') ||
                      authError.includes('auth/configuration-not-found') ||
                      authError.includes('auth/internal-error')) && (
                      <a
                        href={
                          authError.includes('auth/unauthorized-domain')
                            ? 'https://console.firebase.google.com/project/arboreal-advice-bxtlg/authentication/settings'
                            : 'https://console.firebase.google.com/project/arboreal-advice-bxtlg/authentication/providers'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold underline text-electric-cyan-text"
                      >
                        <span>
                          {authError.includes('auth/unauthorized-domain')
                            ? 'Firebase Authorized domains нээх'
                            : 'Firebase Sign-in method нээх'}
                        </span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Алдааны мэдэгдлийг хаах"
                    onClick={clearAuthError}
                    className="p-0.5 rounded hover:bg-surface-container-high cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Хадгалсан байршил (Saved Locations) */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Хадгалсан байршил ({savedStations.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowAddHint((prev) => !prev)}
                className="text-xs font-semibold text-electric-cyan-text hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                {showAddHint ? 'Жагсаалтаас хасах/нэмэх' : 'Байршил нэмэх'}
              </button>
            </div>

            {savedStations.length > 0 ? (
              <div className="flex flex-col gap-2">
                {savedStations.map((st) => {
                  const stTier = getAqiTier(st.aqi);
                  const isSelected = st.id === selectedStation.id;
                  return (
                    <div
                      key={st.id}
                      className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-electric-cyan/10 border-electric-cyan/60 neon-glow-cyan'
                          : 'bg-surface-container border-outline-variant/55 hover:border-electric-cyan/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectStation(st);
                          onClose();
                        }}
                        className="flex-1 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: stTier.dotColorHex,
                            boxShadow: `0 0 8px ${stTier.dotColorHex}`,
                          }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-on-surface truncate">{st.name}</p>
                          <p className="text-[11px] text-on-surface-variant truncate">
                            {stTier.shortLabel} · {st.temp}°C · Салхи {st.wind} м/с
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-lg font-bold tabular-nums ${stTier.neonTextClass}`}>
                          {st.aqi}
                        </span>
                        <button
                          type="button"
                          aria-label={`${st.name} хадгалснаас хасах`}
                          onClick={() => onToggleSaveStation(st.id)}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-electric-cyan-text hover:bg-surface-container-high cursor-pointer"
                        >
                          <Bookmark className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-on-surface-variant bg-surface-container rounded-xl p-3 border border-outline-variant/45">
                Доорх жагсаалтаас хадгалах товч дарж байршлаа нэмнэ үү.
              </p>
            )}
          </section>

          {/* Ерөнхий тохиргоо (Preferences) */}
          <section className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              Ерөнхий тохиргоо
            </h3>
            <div className="rounded-xl bg-surface-container border border-outline-variant/55 divide-y divide-outline-variant/40">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-on-surface flex items-center gap-2">
                  <Thermometer className="w-3.5 h-3.5 text-electric-cyan-text" aria-hidden="true" />
                  Хэмжих нэгж
                </span>
                <span className="text-xs font-semibold text-on-surface-variant tabular-nums">
                  °C · мкг/м³ · м/с · мм.муб
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-on-surface flex items-center gap-2">
                  <Palette className="w-3.5 h-3.5 text-neon-magenta-text" aria-hidden="true" />
                  Харагдах горим
                </span>
                <button
                  type="button"
                  onClick={() => onSelectTheme(colorTheme === 'dark' ? 'original' : 'dark')}
                  className="px-2.5 py-1 rounded-lg bg-electric-cyan/15 border border-electric-cyan/40 text-xs font-semibold text-electric-cyan-text hover:bg-electric-cyan/25 cursor-pointer transition-colors"
                >
                  {activeThemeObj?.name ?? 'Тохиргоо'}
                </button>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-on-surface flex items-center gap-2">
                  <Database className="w-3.5 h-3.5 text-vivid-lime-text" aria-hidden="true" />
                  Мэдрэгчийн эх сурвалж
                </span>
                <span className="text-xs font-medium text-on-surface-variant">
                  УБ Станц + Хиймэл дагуул
                </span>
              </div>
            </div>
          </section>

          {/* Бүх станц хайх */}
          <section className="flex flex-col gap-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              Бүх дүүрэг ба газрууд ({stations.length})
            </h3>

            <div className="relative flex items-center">
              <Search
                className="w-4 h-4 text-on-surface-variant absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Хайх (songinohairhan duureg, zaisan, talbai...)"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-electric-cyan"
              />
            </div>

            <div className="grid grid-cols-4 gap-1 bg-surface-container p-1 rounded-xl">
              {(
                [
                  { id: 'all', label: 'Бүгд' },
                  { id: 'duureg', label: '9 Дүүрэг' },
                  { id: 'crowded', label: 'Олон хүн' },
                  { id: 'area', label: 'Бүсүүд' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    category === tab.id
                      ? 'bg-electric-cyan text-[#0f172a] font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {predicted && (
              <button
                type="button"
                onClick={() => {
                  onSelectStation(predicted);
                  onClose();
                }}
                className="w-full text-left p-3 rounded-xl bg-electric-cyan/12 border border-electric-cyan/45 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-electric-cyan-text flex items-center gap-1">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    Ойролцоогоос таамаглах
                  </p>
                  <p className="text-sm font-medium text-on-surface truncate">{predicted.name}</p>
                </div>
                <span className="px-2 py-0.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-xs font-semibold tabular-nums">
                  ~{predicted.aqi}
                </span>
              </button>
            )}

            <ul className="divide-y divide-outline-variant/45 rounded-xl bg-surface-container-lowest border border-outline-variant/55 overflow-hidden">
              {filtered.map((station) => {
                const tier = getAqiTier(station.aqi);
                const assessment = evaluateForMedicalProfile(station, medicalConditions);
                const isSelected = station.id === selectedStation.id;
                const isSaved = savedStationIds.includes(station.id);

                return (
                  <li key={station.id}>
                    <div
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                        isSelected
                          ? 'bg-electric-cyan/12 text-on-surface font-semibold'
                          : 'hover:bg-surface-container-low text-on-surface'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectStation(station);
                          onClose();
                        }}
                        className="flex-1 flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: tier.dotColorHex,
                            boxShadow: `0 0 6px ${tier.dotColorHex}`,
                          }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm truncate">{station.name}</p>
                          <p className="text-[11px] text-on-surface-variant truncate">
                            Хөл хөдөлгөөн: {station.crowdLevel} · {assessment.verdictLabel}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-lg border text-xs font-bold tabular-nums ${tier.badgeClass}`}
                        >
                          {station.aqi}
                        </span>
                        <button
                          type="button"
                          aria-label={
                            isSaved
                              ? `${station.name} хадгалснаас хасах`
                              : `${station.name} хадгалах`
                          }
                          onClick={() => onToggleSaveStation(station.id)}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                            isSaved
                              ? 'text-electric-cyan-text bg-electric-cyan/15'
                              : 'text-on-surface-variant hover:bg-surface-container'
                          }`}
                        >
                          <Bookmark
                            className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

interface NotificationsModalProps {
  isOpen: boolean;
  stations: Station[];
  alertPrefs: AlertPrefs;
  medicalConditions: MedicalConditionId[];
  notificationPermission: BrowserNotificationStatus;
  notificationHistory: AppNotificationItem[];
  onToggleAlertPref: (key: keyof AlertPrefs) => void;
  onRequestNotificationPermission: () => Promise<void>;
  onSendTestNotification: () => void;
  onClearNotificationHistory: () => void;
  onSelectStation: (station: Station) => void;
  onClose: () => void;
}

export function NotificationsModal({
  isOpen,
  stations,
  alertPrefs,
  medicalConditions,
  notificationPermission,
  notificationHistory,
  onToggleAlertPref,
  onRequestNotificationPermission,
  onSendTestNotification,
  onClearNotificationHistory,
  onSelectStation,
  onClose,
}: NotificationsModalProps) {
  const [isRequestingPerm, setIsRequestingPerm] = useState(false);

  const firstStation = stations[0];
  if (!isOpen || !firstStation) return null;

  const sampleAssessment = evaluateForMedicalProfile(firstStation, medicalConditions);
  const highestStation = [...stations].sort((a, b) => b.aqi - a.aqi)[0];
  const dangerStations = [...stations]
    .filter((s) => s.aqi > sampleAssessment.dangerLimit)
    .sort((a, b) => b.aqi - a.aqi)
    .slice(0, 5);

  const toggleRows: Array<{
    key: keyof AlertPrefs;
    title: string;
    subtitle: string;
  }> = [
    {
      key: 'aqi150',
      title: `AQI ${sampleAssessment.dangerLimit}-аас ихсэхэд`,
      subtitle: 'Яаралтай анхааруулга илгээх',
    },
    {
      key: 'morning08',
      title: 'Өглөөний 08:00 цагийн мэдээ',
      subtitle: 'Өдрийн эхэнд агаарын байдал ба таны биед тохирсон зөвлөгөөг сануулна',
    },
    {
      key: 'windDrop',
      title: 'Салхины хурд буурахад',
      subtitle: 'Утаа тогтох нөхцөл үүсмэгц мэдэгдэх',
    },
  ];

  const handleRequestPermission = async () => {
    setIsRequestingPerm(true);
    try {
      await onRequestNotificationPermission();
    } finally {
      setIsRequestingPerm(false);
    }
  };

  const permBadge =
    notificationPermission === 'granted'
      ? {
          label: 'Хөтчийн мэдэгдэл идэвхтэй',
          cls: 'bg-vivid-lime/15 border-vivid-lime/45 text-vivid-lime-text',
        }
      : notificationPermission === 'denied'
        ? {
            label: 'Апп доторх мэдэгдэл (Хөтөч хаалттай)',
            cls: 'bg-hot-coral/15 border-hot-coral/45 text-hot-coral-text',
          }
        : notificationPermission === 'default'
          ? {
              label: 'Зөвшөөрөл өгөөгүй',
              cls: 'bg-electric-cyan/15 border-electric-cyan/45 text-electric-cyan-text',
            }
          : {
              label: 'Апп доторх шууд мэдэгдэл',
              cls: 'bg-electric-cyan/15 border-electric-cyan/45 text-electric-cyan-text',
            };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[3px] p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="alerts-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface-container-low border border-outline-variant/75 neon-glow-magenta rounded-t-2xl md:rounded-2xl p-5 flex flex-col gap-4 max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-outline-variant/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-neon-magenta/15 border border-neon-magenta/40 flex items-center justify-center text-neon-magenta-text">
              <Bell className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-2">
              <h2 id="alerts-modal-title" className="text-base font-bold text-on-surface">
                Сэрэмжлүүлэг ба Мэдэгдэл
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-neon-magenta/15 border border-neon-magenta/45 text-[10px] font-bold text-neon-magenta-text">
                Шууд
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Хаах"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto pr-1">
          {/* Мэдэгдэл илгээх удирдлага (Browser Push + In-App Live Alerts) */}
          <div className="rounded-xl bg-surface-container border border-electric-cyan/40 p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                <BellRing className="w-3.5 h-3.5 text-electric-cyan-text" aria-hidden="true" />
                Мэдэгдэл илгээх суваг
              </span>
              <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${permBadge.cls}`}>
                {permBadge.label}
              </span>
            </div>

            <PushAlertButton />

            <div className="flex flex-wrap items-center gap-2">
              {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
                <button
                  type="button"
                  disabled={isRequestingPerm}
                  onClick={() => void handleRequestPermission()}
                  className="flex-1 min-w-[140px] py-2 px-3 rounded-lg bg-electric-cyan text-[#0f172a] text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                >
                  <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                  {isRequestingPerm ? 'Зөвшөөрөл авч...' : 'Мэдэгдэл зөвшөөрөх'}
                </button>
              )}
              <button
                type="button"
                onClick={onSendTestNotification}
                className="flex-1 min-w-[140px] py-2 px-3 rounded-lg bg-neon-magenta/15 border border-neon-magenta/50 text-neon-magenta-text text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-neon-magenta/25 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Мэдэгдэл илгээх (Турших)
              </button>
            </div>

            <p className="text-[11px] text-on-surface-variant leading-relaxed">
              {notificationPermission === 'granted'
                ? 'Агаарын чанар аюултай түвшинд хүрэхэд хөтөч болон апп дотор шууд мэдэгдэл ирнэ.'
                : 'Хөтчийн зөвшөөрөл өгвөл дэлгэц дээр push мэдэгдэл гарна. Зөвшөөрөл хаалттай үед ч апп доторх шууд анхааруулга ажиллана.'}
            </p>
          </div>

          {/* Яаралтай анхааруулга (Urgent Alert Banner with Top Gradient Strip) */}
          {highestStation && highestStation.aqi > sampleAssessment.safeLimit && (
            <button
              type="button"
              onClick={() => {
                onSelectStation(highestStation);
                onClose();
              }}
              className="relative overflow-hidden text-left rounded-xl bg-surface-container border border-hot-coral/50 glow-urgent p-4 pt-5 cursor-pointer hover:bg-surface-container-high transition-colors"
            >
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-aqi-unhealthy via-neon-magenta to-aqi-sensitive" />
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neon-magenta-text">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Яаралтай анхааруулга
                </div>
                <span className="px-2 py-0.5 rounded-lg bg-aqi-unhealthy/20 border border-aqi-unhealthy/50 text-xs font-bold text-neon-magenta-text tabular-nums">
                  AQI {highestStation.aqi}
                </span>
              </div>
              <p className="text-sm font-semibold text-on-surface mt-1.5">
                {highestStation.name} орчимд бохирдол өндөр байна
              </p>
              <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                Нарийн тоос (PM2.5) {highestStation.pm25} мкг/м³ хүрлээ.{' '}
                {evaluateForMedicalProfile(highestStation, medicalConditions).actionHeadline}.
              </p>
            </button>
          )}

          {/* Мэдэгдлийн тохиргоо (3 Interactive Toggle Switches) */}
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              Мэдэгдлийн тохиргоо
            </h3>
            <div className="rounded-xl bg-surface-container border border-outline-variant/55 divide-y divide-outline-variant/40">
              {toggleRows.map((row) => {
                const enabled = alertPrefs[row.key];
                return (
                  <div key={row.key} className="px-3.5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-on-surface">{row.title}</p>
                      <p className="text-[11px] text-on-surface-variant">{row.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() => onToggleAlertPref(row.key)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                        enabled
                          ? 'bg-electric-cyan border-electric-cyan'
                          : 'bg-surface-container-highest border-outline-variant'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          enabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Өнөөдөр эрсдэлтэй бүсүүд */}
          {dangerStations.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Өнөөдөр эрсдэлтэй бүсүүд
              </p>
              {dangerStations.map((station) => {
                const assessment = evaluateForMedicalProfile(station, medicalConditions);
                return (
                  <button
                    key={station.id}
                    type="button"
                    onClick={() => {
                      onSelectStation(station);
                      onClose();
                    }}
                    className="w-full text-left p-3 rounded-xl bg-surface-container-lowest border border-outline-variant/65 hover:border-neon-magenta/45 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-on-surface truncate">{station.name}</p>
                      <p className="text-xs text-on-surface-variant truncate">
                        {assessment.actionHeadline}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-2.5 py-0.5 rounded-lg border text-xs font-bold tabular-nums ${assessment.verdictBadgeClass}`}
                    >
                      {station.aqi}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Илгээсэн мэдэгдлүүдийн түүх */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-vivid-lime-text" aria-hidden="true" />
                Илгээсэн мэдэгдлүүд ({notificationHistory.length})
              </h3>
              {notificationHistory.length > 0 && (
                <button
                  type="button"
                  onClick={onClearNotificationHistory}
                  className="text-[11px] font-semibold text-on-surface-variant hover:text-hot-coral-text flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  Цэвэрлэх
                </button>
              )}
            </div>

            {notificationHistory.length === 0 ? (
              <div className="p-3 rounded-xl bg-surface-container border border-outline-variant/50 text-xs text-on-surface-variant text-center">
                Одоогоор мэдэгдэл илгээгдээгүй байна. Дээрх &ldquo;Мэдэгдэл илгээх&rdquo; товчийг
                дарж шалгана уу.
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {notificationHistory.slice(0, 6).map((item) => {
                  const targetStation = item.stationId
                    ? stations.find((s) => s.id === item.stationId)
                    : undefined;
                  const borderCls =
                    item.severity === 'danger'
                      ? 'border-neon-magenta/45'
                      : item.severity === 'warning'
                        ? 'border-aqi-sensitive/45'
                        : 'border-electric-cyan/40';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (targetStation) {
                          onSelectStation(targetStation);
                          onClose();
                        }
                      }}
                      className={`w-full text-left p-3 rounded-xl bg-surface-container-lowest border ${borderCls} flex flex-col gap-1 transition-colors ${
                        targetStation ? 'hover:bg-surface-container cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-on-surface truncate">
                          {item.title}
                        </span>
                        <span className="shrink-0 text-[10px] text-on-surface-variant tabular-nums">
                          {item.createdAt}
                        </span>
                      </div>
                      <p className="text-[11px] text-on-surface-variant leading-relaxed">
                        {item.body}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] font-semibold text-electric-cyan-text">
                          {item.deliveredViaBrowser ? 'Хөтөч + Апп' : 'Апп доторх мэдэгдэл'}
                        </span>
                        {item.aqi !== undefined && (
                          <span className="text-[10px] font-bold text-neon-magenta-text tabular-nums">
                            AQI {item.aqi}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Сүүлийн мэдээ (News Feed) */}
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
              <Newspaper className="w-3.5 h-3.5 text-electric-cyan-text" aria-hidden="true" />
              Сүүлийн мэдээ
            </h3>
            <div className="grid grid-cols-1 gap-2">
              <div className="p-3 rounded-xl bg-surface-container border border-outline-variant/55">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-electric-cyan/15 text-electric-cyan-text border border-electric-cyan/35">
                    Дэд бүтэц
                  </span>
                  <span className="text-[11px] text-on-surface-variant">Өнөөдөр</span>
                </div>
                <p className="text-xs font-semibold text-on-surface">
                  Агаарын чанарын хяналтын станцуудын өгөгдөл 15 минут тутам шинэчлэгдэж байна
                </p>
              </div>
              <div className="p-3 rounded-xl bg-surface-container border border-outline-variant/55">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-vivid-lime/15 text-vivid-lime-text border border-vivid-lime/35">
                    Зөвлөмж
                  </span>
                  <span className="text-[11px] text-on-surface-variant">Энэ долоо хоног</span>
                </div>
                <p className="text-xs font-semibold text-on-surface">
                  Өвлийн оргил ачааллын үед 19:00–23:00 цагт гадаа дасгал хийхээс зайлсхийхийг анхааруулав
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface MedicalOnboardingModalProps {
  isOpen: boolean;
  initialConditions: MedicalConditionId[];
  isFirstTime: boolean;
  onSave: (conditions: MedicalConditionId[]) => void;
  onClose: () => void;
}

export function MedicalOnboardingModal({
  isOpen,
  initialConditions,
  isFirstTime,
  onSave,
  onClose,
}: MedicalOnboardingModalProps) {
  const [draft, setDraft] = useState<MedicalConditionId[]>(initialConditions);

  useEffect(() => {
    if (isOpen) {
      setDraft(initialConditions);
    }
  }, [isOpen, initialConditions]);

  if (!isOpen) return null;

  const toggleCondition = (id: MedicalConditionId) => {
    if (id === 'none') {
      setDraft(['none']);
      return;
    }
    setDraft((prev) => {
      const withoutNone = prev.filter((item) => item !== 'none');
      if (withoutNone.includes(id)) {
        const next = withoutNone.filter((item) => item !== id);
        return next.length === 0 ? ['none'] : next;
      }
      return [...withoutNone, id];
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-[3px] p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="medical-modal-title"
    >
      <div
        className="w-full max-w-lg bg-surface-container-low border border-outline-variant/75 neon-glow-cyan rounded-t-2xl md:rounded-2xl p-5 md:p-6 flex flex-col gap-4 max-h-[90dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant/50">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-neon-magenta/15 border border-neon-magenta/40 text-neon-magenta-text flex items-center justify-center shrink-0">
              <HeartPulse className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="medical-modal-title" className="text-lg font-bold text-on-surface">
                Эрүүл мэндийн мэдээлэл
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                Танд тохирсон агаарын чанарын үнэлгээ, аяллын хязгаар болон зөвлөмжийг гаргахын тулд
                өөрийн эсвэл гэр бүлийн онцлогийг сонгоно уу.
              </p>
            </div>
          </div>
          {!isFirstTime && (
            <button
              type="button"
              aria-label="Хаах"
              onClick={onClose}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex flex-col gap-2 overflow-y-auto pr-1">
          {MEDICAL_CONDITIONS.map((opt) => {
            const selected = draft.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleCondition(opt.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                  selected
                    ? 'border-electric-cyan bg-electric-cyan/12 neon-glow-cyan'
                    : 'border-outline-variant/65 bg-surface-container-lowest hover:bg-surface-container'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-on-surface">{opt.label}</p>
                  <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                    {opt.description}
                  </p>
                </div>
                <div
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                    selected
                      ? 'bg-electric-cyan border-electric-cyan text-[#0f172a]'
                      : 'border-outline bg-surface-container-low'
                  }`}
                >
                  {selected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-outline-variant/50">
          {!isFirstTime && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-outline-variant text-sm font-medium text-on-surface-variant hover:bg-surface-container cursor-pointer"
            >
              Цуцлах
            </button>
          )}
          <button
            type="button"
            onClick={() => onSave(draft)}
            className="w-full md:w-auto px-5 py-2.5 rounded-xl bg-electric-cyan text-[#0f172a] text-sm font-bold hover:opacity-90 transition-opacity cursor-pointer"
          >
            Хадгалах ба үргэлжлүүлэх
          </button>
        </div>
      </div>
    </div>
  );
}

interface ColorThemeModalProps {
  isOpen: boolean;
  activeTheme: ColorThemeId;
  onSelectTheme: (theme: ColorThemeId) => void;
  onClose: () => void;
}

export function ColorThemeModal({
  isOpen,
  activeTheme,
  onSelectTheme,
  onClose,
}: ColorThemeModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[3px] p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-surface-container-low border border-outline-variant/75 neon-glow-cyan rounded-t-2xl md:rounded-2xl p-5 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-2.5 border-b border-outline-variant/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-electric-cyan/15 border border-electric-cyan/40 flex items-center justify-center text-electric-cyan-text">
              <Palette className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 id="theme-modal-title" className="text-base font-bold text-on-surface">
              Өнгөний сонголт
            </h2>
          </div>
          <button
            type="button"
            aria-label="Хаах"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          {COLOR_THEMES.map((theme) => {
            const isSelected = theme.id === activeTheme;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onSelectTheme(theme.id)}
                className={`w-full flex items-center justify-between p-3.5 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'border-electric-cyan bg-electric-cyan/12 neon-glow-cyan'
                    : 'border-outline-variant/65 bg-surface-container-lowest hover:bg-surface-container'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex items-center -space-x-1.5 shrink-0">
                    <span
                      className="w-6 h-6 rounded-full border border-outline-variant"
                      style={{ backgroundColor: theme.swatchHex }}
                    />
                    <span
                      className="w-6 h-6 rounded-full border border-outline-variant"
                      style={{
                        backgroundColor: theme.accentHex,
                        boxShadow: `0 0 10px ${theme.accentHex}`,
                      }}
                    />
                  </div>
                  <span className="text-sm font-semibold text-on-surface">{theme.name}</span>
                </div>
                {isSelected && <Check className="w-4 h-4 text-electric-cyan-text" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
