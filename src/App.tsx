import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CloudSun,
  HeartPulse,
  LogIn,
  Map,
  MapPin,
  MessageCircle,
  Palette,
  Search,
  ShieldCheck,
  UserCheck,
  Wind,
  X,
} from 'lucide-react';
import { getMessaging, isSupported, onMessage } from 'firebase/messaging';
import { AdminPage } from './components/AdminPage';
import { AdviceView } from './components/AdviceView';
import { AiChatView } from './components/AiChatView';
import { InstallPwaButton } from './components/InstallPwaButton';
import { LoginView } from './components/LoginView';
import { MapView } from './components/MapView';
import { app } from './firebase';
import {
  AlertPrefs,
  ColorThemeModal,
  MedicalOnboardingModal,
  NotificationsModal,
  StationModal,
} from './components/Modals';
import { SearchOverlay } from './components/SearchOverlay';
import { TodayView } from './components/TodayView';
import { WeatherView } from './components/WeatherView';
import { type AirReadingPoint, useFirebase } from './contexts/FirebaseContext';
import {
  COLOR_THEMES,
  CityAirSummary,
  ColorThemeId,
  MEDICAL_CONDITIONS,
  MedicalConditionId,
  OfficialWeatherData,
  STATION_COORDS,
  Station,
  TabId,
  WaqiStatus,
  buildDailyStations,
  evaluateForMedicalProfile,
  fetchAndMergeOfficialLiveStations,
  getLocalDateKey,
  haversineKm,
} from './data/airQuality';
import {
  type AppNotificationItem,
  type BrowserNotificationStatus,
  type NotificationSeverity,
  dispatchBrowserNotification,
  formatNotificationTime,
  getNotificationPermissionStatus,
  loadNotificationHistory,
  playNotificationChime,
  requestBrowserNotificationPermission,
  saveNotificationHistory,
} from './utils/notifications';
import { getUlaanbaatarHour } from './utils/time';

const MEDICAL_STORAGE_KEY = 'ub_air_medical_conditions_v1';
const THEME_STORAGE_KEY = 'ub_air_color_theme_v1';
const LAST_DATE_STORAGE_KEY = 'ub_air_last_date_v1';
const SAVED_STATIONS_STORAGE_KEY = 'ub_air_saved_stations_v1';
const ALERT_PREFS_STORAGE_KEY = 'ub_air_alert_prefs_v1';
const VISITOR_MODE_STORAGE_KEY = 'ub_air_visitor_mode_v1';

const DEFAULT_SAVED_STATIONS = ['sukhbaatar_duureg', 'zaisan_hill', 'bayanzurkh_duureg'];

const NAV_ITEMS: Array<{ id: TabId; label: string; mobileLabel: string }> = [
  { id: 'today', label: 'Өнөөдөр', mobileLabel: 'Өнөөдөр' },
  { id: 'map', label: 'Газрын зураг', mobileLabel: 'Газрын зураг' },
  { id: 'weather', label: 'Цаг агаар', mobileLabel: 'Урьдчилсан' },
  { id: 'advice', label: 'Зөвлөгөө', mobileLabel: 'Зөвлөгөө' },
  { id: 'ai', label: 'AI Туслах', mobileLabel: 'AI Туслах' },
];

function NavIcon({ id, active }: { id: TabId; active: boolean }) {
  const strokeWidth = active ? 2.25 : 1.75;
  switch (id) {
    case 'today':
      return <Wind className="w-5 h-5" strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'map':
      return <Map className="w-5 h-5" strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'weather':
      return <CloudSun className="w-5 h-5" strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'advice':
      return <ShieldCheck className="w-5 h-5" strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'ai':
      return <MessageCircle className="w-5 h-5" strokeWidth={strokeWidth} aria-hidden="true" />;
  }
}

export default function App() {
  const {
    user,
    authReady,
    profileReadyUid,
    loadOrInitUserProfile,
    updateUserProfileFields,
    loadRecentReadings24h,
  } = useFirebase();

  const [hasEnteredAsVisitor, setHasEnteredAsVisitor] = useState<boolean>(() => {
    try {
      return localStorage.getItem(VISITOR_MODE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [isLoginViewOpen, setIsLoginViewOpen] = useState<boolean>(false);

  const handleContinueAsVisitor = useCallback(() => {
    setHasEnteredAsVisitor(true);
    setIsLoginViewOpen(false);
    try {
      localStorage.setItem(VISITOR_MODE_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (user) {
      setIsLoginViewOpen(false);
    }
  }, [user]);

  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.location.hash.startsWith('#/admin')
  );

  useEffect(() => {
    const syncHash = () => {
      setIsAdminRoute(window.location.hash.startsWith('#/admin'));
    };
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const [activeTab, setActiveTab] = useState<TabId>('today');

  // Daily auto-reset key (YYYY-MM-DD) & manual refresh counter
  const [dateKey, setDateKey] = useState<string>(() => getLocalDateKey());
  const [refreshNonce, setRefreshNonce] = useState<number>(0);

  const fallbackStations = useMemo(
    () => buildDailyStations(dateKey, refreshNonce),
    [dateKey, refreshNonce]
  );

  const [liveStations, setLiveStations] = useState<Station[] | null>(null);
  const [citySummary, setCitySummary] = useState<CityAirSummary | null>(null);
  const [officialWeather, setOfficialWeather] = useState<OfficialWeatherData | null>(null);
  const [waqiStatus, setWaqiStatus] = useState<WaqiStatus | null>(null);
  const [waqiError, setWaqiError] = useState<string | null>(null);
  const [readings24h, setReadings24h] = useState<AirReadingPoint[]>([]);
  const stations = liveStations ?? fallbackStations;

  // Hydrate /api/air (Firestore cache + WAQI) + Official UB Weather & 24h Firestore readings history
  useEffect(() => {
    let cancelled = false;
    fetchAndMergeOfficialLiveStations(fallbackStations, refreshNonce > 0)
      .then((res) => {
        if (cancelled) return;
        if (res.sourceLabel) {
          setLiveStations(res.stations);
        }
        if (res.citySummary) {
          setCitySummary(res.citySummary);
        }
        if (res.officialWeather !== undefined) {
          setOfficialWeather(res.officialWeather);
        }
        setWaqiStatus(res.waqiStatus);
        setWaqiError(res.waqiError);
      })
      .finally(() => {
        if (cancelled) return;
        loadRecentReadings24h()
          .then((pts) => {
            if (!cancelled) {
              setReadings24h(pts);
            }
          })
          .catch((err) => {
            console.warn('Could not load 24h readings history:', err);
          });
      });
    return () => {
      cancelled = true;
    };
  }, [fallbackStations, refreshNonce, loadRecentReadings24h]);

  const [selectedStationId, setSelectedStationId] = useState<string>('sukhbaatar_square');
  const [predictedStation, setPredictedStation] = useState<Station | null>(null);

  const selectedStation = useMemo(() => {
    if (predictedStation) return predictedStation;
    return stations.find((s) => s.id === selectedStationId) ?? stations[0];
  }, [stations, selectedStationId, predictedStation]);

  const waqiStations = useMemo(() => citySummary?.stations ?? [], [citySummary]);
  const [activeInsightUid, setActiveInsightUid] = useState<string | null>(null);
  const [isGpsActive, setIsGpsActive] = useState(false);
  const [gpsDistanceKm, setGpsDistanceKm] = useState<number | null>(null);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const resolveWaqiUidForStation = useCallback(
    (station: Station): string | null => {
      if (waqiStations.length === 0) return null;
      if (
        station.waqiUid !== undefined &&
        waqiStations.some((w) => w.uid === station.waqiUid)
      ) {
        return String(station.waqiUid);
      }
      const coord =
        station.lat !== undefined && station.lon !== undefined
          ? { lat: station.lat, lon: station.lon }
          : STATION_COORDS[station.id];
      if (coord) {
        const nearest = [...waqiStations].sort(
          (a, b) =>
            haversineKm(coord.lat, coord.lon, a.lat, a.lon) -
            haversineKm(coord.lat, coord.lon, b.lat, b.lon)
        )[0];
        if (nearest) return String(nearest.uid);
      }
      const firstWaqi = waqiStations[0];
      return firstWaqi ? String(firstWaqi.uid) : null;
    },
    [waqiStations]
  );

  // Initialize active insight station UID once /api/air (cache/latest) stations hydrate
  useEffect(() => {
    if (waqiStations.length === 0 || !selectedStation) return;
    setActiveInsightUid((prev) => {
      if (prev && waqiStations.some((w) => String(w.uid) === prev)) {
        return prev;
      }
      return resolveWaqiUidForStation(selectedStation);
    });
  }, [waqiStations, selectedStation, resolveWaqiUidForStation]);

  // GPS nearest-station finder: coordinates stay purely in local memory and are never persisted
  const handleLocateNearestStation = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsError('Таны хөтөч GPS байршил тодорхойлохыг дэмжихгүй байна.');
      return;
    }

    setIsLocatingGps(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const userLat = position.coords.latitude;
        const userLon = position.coords.longitude;

        // Match nearest UI station on the map
        const withUiDist = stations
          .map((st) => {
            const coord =
              st.lat !== undefined && st.lon !== undefined
                ? { lat: st.lat, lon: st.lon }
                : STATION_COORDS[st.id];
            if (!coord) return null;
            return { st, distKm: haversineKm(userLat, userLon, coord.lat, coord.lon) };
          })
          .filter((item): item is { st: Station; distKm: number } => Boolean(item))
          .sort((a, b) => a.distKm - b.distKm);

        let matchedDistKm: number | null = null;
        const firstUi = withUiDist[0];
        if (firstUi) {
          setPredictedStation(null);
          setSelectedStationId(firstUi.st.id);
          matchedDistKm = Number(firstUi.distKm.toFixed(1));
        }

        // Match nearest live WAQI station from cache/latest for /api/insight?station=<uid>
        if (waqiStations.length > 0) {
          const withWaqiDist = waqiStations
            .map((w) => ({ w, distKm: haversineKm(userLat, userLon, w.lat, w.lon) }))
            .sort((a, b) => a.distKm - b.distKm);
          const firstWaqi = withWaqiDist[0];
          if (firstWaqi) {
            setActiveInsightUid(String(firstWaqi.w.uid));
            matchedDistKm = Number(firstWaqi.distKm.toFixed(1));
          }
        }

        setIsGpsActive(true);
        setGpsDistanceKm(matchedDistKm);
        setIsLocatingGps(false);
      },
      (geoErr) => {
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setGpsError('Байршлын зөвшөөрөл татгалзлаа. Газрын зургаас станцаа сонгоно уу.');
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setGpsError('Байршил тодорхойлох хугацаа дууслаа. Дахин оролдоно уу.');
        } else {
          setGpsError('GPS байршил тодорхойлж чадсангүй. Газрын зургаас станцаа сонгоно уу.');
        }
        setIsLocatingGps(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }, [stations, waqiStations]);

  const handleSelectInsightUid = useCallback(
    (uid: string) => {
      setActiveInsightUid(uid);
      setIsGpsActive(false);
      setGpsDistanceKm(null);
      setGpsError(null);

      const targetWaqi = waqiStations.find((w) => String(w.uid) === uid);
      if (targetWaqi) {
        const nearestUi = stations
          .map((st) => {
            const coord =
              st.lat !== undefined && st.lon !== undefined
                ? { lat: st.lat, lon: st.lon }
                : STATION_COORDS[st.id];
            if (!coord) return null;
            return { st, d: haversineKm(targetWaqi.lat, targetWaqi.lon, coord.lat, coord.lon) };
          })
          .filter((item): item is { st: Station; d: number } => Boolean(item))
          .sort((a, b) => a.d - b.d)[0];
        if (nearestUi) {
          setPredictedStation(null);
          setSelectedStationId(nearestUi.st.id);
        }
      }
    },
    [waqiStations, stations]
  );

  const [isStationModalOpen, setIsStationModalOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isColorModalOpen, setIsColorModalOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchInitialQuery, setSearchInitialQuery] = useState('');

  // Real Notification Engine state (Browser Notification API + live in-app toast & history)
  const [notificationPermission, setNotificationPermission] = useState<BrowserNotificationStatus>(
    () => getNotificationPermissionStatus()
  );
  const [notificationHistory, setNotificationHistory] = useState<AppNotificationItem[]>(() =>
    loadNotificationHistory()
  );
  const [activeToasts, setActiveToasts] = useState<AppNotificationItem[]>([]);
  const [fcmBanner, setFcmBanner] = useState<{
    title: string;
    body: string;
    url?: string;
  } | null>(null);
  const sentAutoAlertsRef = useRef<Set<string>>(new Set());
  const toastTimersRef = useRef<Record<string, number>>({});
  const fcmBannerTimerRef = useRef<number | null>(null);

  const [savedStationIds, setSavedStationIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(SAVED_STATIONS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter((id): id is string => typeof id === 'string');
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_SAVED_STATIONS;
  });

  const [alertPrefs, setAlertPrefs] = useState<AlertPrefs>(() => {
    try {
      const saved = localStorage.getItem(ALERT_PREFS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return {
            aqi150: parsed.aqi150 !== false,
            morning08: parsed.morning08 !== false,
            windDrop: Boolean(parsed.windDrop),
          };
        }
      }
    } catch {
      // ignore
    }
    return { aqi150: true, morning08: true, windDrop: false };
  });

  const [colorTheme, setColorTheme] = useState<ColorThemeId>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') {
        return 'dark';
      }
      if (saved && COLOR_THEMES.some((t) => t.id === saved)) {
        return saved as ColorThemeId;
      }
    } catch {
      // ignore storage access errors
    }
    return 'original';
  });

  const [medicalConditions, setMedicalConditions] = useState<MedicalConditionId[]>(() => {
    try {
      const saved = localStorage.getItem(MEDICAL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const validIds = new Set(MEDICAL_CONDITIONS.map((m) => m.id));
          const cleaned = parsed.filter(
            (id): id is MedicalConditionId =>
              typeof id === 'string' && validIds.has(id as MedicalConditionId)
          );
          if (cleaned.length > 0) {
            return cleaned;
          }
        }
      }
    } catch {
      // ignore storage access errors
    }
    return ['none'];
  });

  const [hasCompletedMedicalSetup, setHasCompletedMedicalSetup] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(MEDICAL_STORAGE_KEY));
    } catch {
      return true;
    }
  });

  const [isMedicalModalOpen, setIsMedicalModalOpen] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(MEDICAL_STORAGE_KEY);
    } catch {
      return false;
    }
  });

  // Hydrate cloud preferences once per authenticated user session
  const hydratedUidRef = useRef<string | null>(null);
  const localProfileRef = useRef({
    medicalConditions,
    savedStationIds,
    colorTheme,
    alertPrefs,
    selectedStationId,
  });
  localProfileRef.current = {
    medicalConditions,
    savedStationIds,
    colorTheme,
    alertPrefs,
    selectedStationId,
  };

  useEffect(() => {
    if (!authReady || isAdminRoute) return;
    if (!user) {
      hydratedUidRef.current = null;
      return;
    }
    if (!user.emailVerified) return;

    let cancelled = false;
    const syncProfile = () => {
      if (cancelled || hydratedUidRef.current === user.uid) return;
      hydratedUidRef.current = user.uid;

      loadOrInitUserProfile(user, localProfileRef.current)
        .then((cloudProfile) => {
          if (cancelled) return;
          setMedicalConditions(cloudProfile.medicalConditions);
          setSavedStationIds(cloudProfile.savedStationIds);
          setColorTheme(cloudProfile.colorTheme);
          setAlertPrefs(cloudProfile.alertPrefs);
          setSelectedStationId(cloudProfile.selectedStationId);
          setHasCompletedMedicalSetup(true);
          try {
            localStorage.setItem(
              MEDICAL_STORAGE_KEY,
              JSON.stringify(cloudProfile.medicalConditions)
            );
            localStorage.setItem(
              SAVED_STATIONS_STORAGE_KEY,
              JSON.stringify(cloudProfile.savedStationIds)
            );
            localStorage.setItem(THEME_STORAGE_KEY, cloudProfile.colorTheme);
            localStorage.setItem(ALERT_PREFS_STORAGE_KEY, JSON.stringify(cloudProfile.alertPrefs));
          } catch {
            // ignore
          }
        })
        .catch((err) => {
          hydratedUidRef.current = null;
          console.error('Failed to sync Firebase profile:', err);
        });
    };

    syncProfile();

    const handleOnline = () => {
      if (profileReadyUid !== user.uid) {
        hydratedUidRef.current = null;
        syncProfile();
      }
    };
    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
    };
  }, [authReady, isAdminRoute, user, profileReadyUid, loadOrInitUserProfile]);

  const handleSelectStation = (station: Station) => {
    setIsGpsActive(false);
    setGpsDistanceKm(null);
    setGpsError(null);
    const nextUid = resolveWaqiUidForStation(station);
    if (nextUid) {
      setActiveInsightUid(nextUid);
    }

    if (station.isPredicted) {
      setPredictedStation(station);
    } else {
      setPredictedStation(null);
      setSelectedStationId(station.id);
      if (user && profileReadyUid === user.uid && station.id !== selectedStationId) {
        updateUserProfileFields(user.uid, { selectedStationId: station.id }).catch((err) => {
          console.warn('Selected station sync skipped:', err);
        });
      }
    }
  };

  const toggleSavedStation = (stationId: string) => {
    const next = savedStationIds.includes(stationId)
      ? savedStationIds.filter((id) => id !== stationId)
      : [...savedStationIds, stationId].slice(0, 25);
    setSavedStationIds(next);
    try {
      localStorage.setItem(SAVED_STATIONS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    if (user && profileReadyUid === user.uid) {
      updateUserProfileFields(user.uid, { savedStationIds: next }).catch((err) => {
        console.warn('Saved stations sync skipped:', err);
      });
    }
  };

  const dismissToast = useCallback((id: string) => {
    setActiveToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = toastTimersRef.current[id];
    if (timer) {
      window.clearTimeout(timer);
      delete toastTimersRef.current[id];
    }
  }, []);

  const dispatchAppNotification = useCallback(
    (payload: {
      title: string;
      body: string;
      severity: NotificationSeverity;
      stationId?: string;
      aqi?: number;
      tag?: string;
      withChime?: boolean;
    }) => {
      const deliveredViaBrowser = dispatchBrowserNotification(
        payload.title,
        payload.body,
        payload.tag
      );
      if (payload.withChime) {
        playNotificationChime(payload.severity);
      }
      const item: AppNotificationItem = {
        id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: payload.title,
        body: payload.body,
        severity: payload.severity,
        stationId: payload.stationId,
        aqi: payload.aqi,
        createdAt: formatNotificationTime(),
        deliveredViaBrowser,
        read: false,
      };
      setNotificationHistory((prev) => {
        const next = [item, ...prev].slice(0, 15);
        saveNotificationHistory(next);
        return next;
      });
      setActiveToasts((prev) => [item, ...prev].slice(0, 3));
      toastTimersRef.current[item.id] = window.setTimeout(() => {
        dismissToast(item.id);
      }, 7000);
      return item;
    },
    [dismissToast]
  );

  const handleRequestNotificationPermission = useCallback(async () => {
    const status = await requestBrowserNotificationPermission();
    setNotificationPermission(status);
    if (status === 'granted') {
      dispatchAppNotification({
        title: 'Мэдэгдэл амжилттай идэвхжлээ',
        body: 'Агаарын чанар аюултай түвшинд хүрмэгц хөтөч болон апп дээр шууд анхааруулга ирнэ.',
        severity: 'info',
        tag: 'ub-air-permission-granted',
        withChime: true,
      });
    } else {
      dispatchAppNotification({
        title: 'Апп доторх мэдэгдэл идэвхтэй',
        body: 'Хөтчийн зөвшөөрөл хязгаарлагдсан тул анхааруулгыг дэлгэцийн буланд шууд харуулна.',
        severity: 'info',
        tag: 'ub-air-inapp-active',
        withChime: true,
      });
    }
  }, [dispatchAppNotification]);

  const handleSendTestNotification = useCallback(() => {
    if (!selectedStation) return;
    const worst = [...stations].sort((a, b) => b.aqi - a.aqi)[0] ?? selectedStation;
    const assessment = evaluateForMedicalProfile(worst, medicalConditions);
    const selectedAssessment = evaluateForMedicalProfile(selectedStation, medicalConditions);
    const isDanger = worst.aqi > assessment.dangerLimit;
    const target = isDanger ? worst : selectedStation;
    const targetAssessment = isDanger ? assessment : selectedAssessment;

    dispatchAppNotification({
      title: isDanger
        ? `Анхааруулга · ${target.name} (AQI ${target.aqi})`
        : `Агаарын мэдээ · ${target.name} (AQI ${target.aqi})`,
      body: `Нарийн тоос (PM2.5) ${target.pm25} мкг/м³. ${targetAssessment.actionHeadline}. ${targetAssessment.stayLimitText}.`,
      severity: isDanger ? 'danger' : 'info',
      stationId: target.id,
      aqi: target.aqi,
      tag: `ub-air-manual-${Date.now()}`,
      withChime: true,
    });
  }, [stations, selectedStation, medicalConditions, dispatchAppNotification]);

  const handleClearNotificationHistory = useCallback(() => {
    setNotificationHistory([]);
    saveNotificationHistory([]);
  }, []);

  const handleOpenNotifications = useCallback(() => {
    setIsNotificationsOpen(true);
    setNotificationPermission(getNotificationPermissionStatus());
    setNotificationHistory((prev) => {
      if (!prev.some((n) => !n.read)) return prev;
      const next = prev.map((n) => ({ ...n, read: true }));
      saveNotificationHistory(next);
      return next;
    });
  }, []);

  // Cleanup active toast timers on unmount
  useEffect(() => {
    return () => {
      Object.values(toastTimersRef.current).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  // Sync browser notification permission when returning to tab
  useEffect(() => {
    const syncPerm = () => setNotificationPermission(getNotificationPermissionStatus());
    window.addEventListener('focus', syncPerm);
    return () => window.removeEventListener('focus', syncPerm);
  }, []);

  // Listen for foreground Firebase Cloud Messaging notifications
  useEffect(() => {
    let unsubscribe: (() => void) | null = null;
    let cancelled = false;

    async function listenForegroundFcm() {
      try {
        const supported = await isSupported();
        if (!supported || cancelled) return;
        const messaging = getMessaging(app);
        unsubscribe = onMessage(messaging, (payload) => {
          const title =
            payload.notification?.title?.trim() ||
            payload.data?.title?.trim() ||
            'Агаар';
          const body =
            payload.notification?.body?.trim() ||
            payload.data?.body?.trim() ||
            'Агаарын чанарын шинэ мэдэгдэл';
          const rawUrl = payload.data?.url?.trim();
          const url =
            rawUrl && rawUrl.startsWith('/') && !rawUrl.startsWith('//')
              ? rawUrl
              : undefined;

          setFcmBanner({ title, body, url });
          if (fcmBannerTimerRef.current !== null) {
            window.clearTimeout(fcmBannerTimerRef.current);
          }
          fcmBannerTimerRef.current = window.setTimeout(() => {
            setFcmBanner(null);
            fcmBannerTimerRef.current = null;
          }, 10000);
        });
      } catch {
        // Ignore if FCM is unavailable in current browser environment
      }
    }

    void listenForegroundFcm();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
      if (fcmBannerTimerRef.current !== null) {
        window.clearTimeout(fcmBannerTimerRef.current);
        fcmBannerTimerRef.current = null;
      }
    };
  }, []);

  // Automatic real-time AQI, wind-drop & morning-08:00 alert triggers
  useEffect(() => {
    const worstStation = [...stations].sort((a, b) => b.aqi - a.aqi)[0];
    if (!worstStation || !selectedStation) return;

    const worstAssessment = evaluateForMedicalProfile(worstStation, medicalConditions);
    const selectedAssessment = evaluateForMedicalProfile(selectedStation, medicalConditions);

    if (alertPrefs.aqi150 && worstStation.aqi > worstAssessment.dangerLimit) {
      const key = `aqi-${dateKey}-${refreshNonce}-${worstStation.id}`;
      if (!sentAutoAlertsRef.current.has(key)) {
        sentAutoAlertsRef.current.add(key);
        dispatchAppNotification({
          title: `Бохирдол аюултай түвшинд · ${worstStation.name}`,
          body: `AQI ${worstStation.aqi} (Нарийн тоос ${worstStation.pm25} мкг/м³). ${worstAssessment.actionHeadline}.`,
          severity: 'danger',
          stationId: worstStation.id,
          aqi: worstStation.aqi,
          tag: key,
          withChime: false,
        });
      }
    }

    if (
      alertPrefs.windDrop &&
      selectedStation.wind <= 1 &&
      selectedStation.aqi > selectedAssessment.safeLimit
    ) {
      const key = `wind-${dateKey}-${refreshNonce}-${selectedStation.id}`;
      if (!sentAutoAlertsRef.current.has(key)) {
        sentAutoAlertsRef.current.add(key);
        dispatchAppNotification({
          title: `Салхи тогтуун · Утаа хуримтлагдах эрсдэл`,
          body: `${selectedStation.name} орчимд салхи сул (${selectedStation.wind} м/с), бохирдол ${selectedStation.aqi}. ${selectedAssessment.summaryAdvice}`,
          severity: 'warning',
          stationId: selectedStation.id,
          aqi: selectedStation.aqi,
          tag: key,
          withChime: false,
        });
      }
    }

    const currentHour = getUlaanbaatarHour();
    if (alertPrefs.morning08 && currentHour >= 7 && currentHour <= 9) {
      const key = `morning-${dateKey}`;
      if (!sentAutoAlertsRef.current.has(key)) {
        sentAutoAlertsRef.current.add(key);
        dispatchAppNotification({
          title: `Өглөөний агаарын мэдээ · ${selectedStation.name}`,
          body: `Өнөөдөр өглөө бохирдол ${selectedStation.aqi}, ${selectedStation.temp}°C. ${selectedAssessment.actionHeadline}.`,
          severity: selectedStation.aqi > selectedAssessment.dangerLimit ? 'danger' : 'info',
          stationId: selectedStation.id,
          aqi: selectedStation.aqi,
          tag: key,
          withChime: false,
        });
      }
    }
  }, [
    stations,
    selectedStation,
    alertPrefs,
    medicalConditions,
    dateKey,
    refreshNonce,
    dispatchAppNotification,
  ]);

  const toggleAlertPref = (key: keyof AlertPrefs) => {
    const enabledNext = !alertPrefs[key];
    const next = { ...alertPrefs, [key]: enabledNext };
    setAlertPrefs(next);
    try {
      localStorage.setItem(ALERT_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    if (user && profileReadyUid === user.uid) {
      updateUserProfileFields(user.uid, { alertPrefs: next }).catch((err) => {
        console.warn('Alert prefs sync skipped:', err);
      });
    }
    if (enabledNext) {
      if (notificationPermission === 'default') {
        void requestBrowserNotificationPermission().then((st) => setNotificationPermission(st));
      }
      const labels: Record<keyof AlertPrefs, string> = {
        aqi150: 'AQI аюултай түвшинд хүрэхэд анхааруулга идэвхжлээ.',
        morning08: 'Өглөөний 08:00 цагийн мэдэгдэл идэвхжлээ.',
        windDrop: 'Салхины хурд буурах үеийн сэрэмжлүүлэг идэвхжлээ.',
      };
      dispatchAppNotification({
        title: 'Мэдэгдлийн тохиргоо хадгалагдлаа',
        body: labels[key],
        severity: 'info',
        tag: `ub-air-pref-${key}`,
        withChime: true,
      });
    }
  };

  const handleSelectTheme = (nextTheme: ColorThemeId) => {
    setColorTheme(nextTheme);
    if (user && profileReadyUid === user.uid && nextTheme !== colorTheme) {
      updateUserProfileFields(user.uid, { colorTheme: nextTheme }).catch((err) => {
        console.warn('Theme sync skipped:', err);
      });
    }
  };

  const openSearchOverlay = (initialQuery = '') => {
    setSearchInitialQuery(initialQuery);
    setIsSearchOpen(true);
  };

  // Daily midnight/calendar check: automatically resets pollution data every new calendar day
  useEffect(() => {
    const syncDate = () => {
      const todayKey = getLocalDateKey();
      try {
        const storedDate = localStorage.getItem(LAST_DATE_STORAGE_KEY);
        if (storedDate !== todayKey) {
          localStorage.setItem(LAST_DATE_STORAGE_KEY, todayKey);
          setPredictedStation(null);
        }
      } catch {
        // ignore storage access errors
      }
      setDateKey((prev) => (prev !== todayKey ? todayKey : prev));
    };

    syncDate();
    const intervalId = window.setInterval(syncDate, 60_000);
    window.addEventListener('focus', syncDate);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncDate);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-color-theme', colorTheme);
    if (colorTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, colorTheme);
    } catch {
      // ignore storage access errors
    }
  }, [colorTheme]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setIsStationModalOpen(false);
        setIsNotificationsOpen(false);
        setIsColorModalOpen(false);
        if (hasCompletedMedicalSetup) {
          setIsMedicalModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasCompletedMedicalSetup]);

  const handleSaveMedicalConditions = (conditions: MedicalConditionId[]) => {
    setMedicalConditions(conditions);
    setHasCompletedMedicalSetup(true);
    setIsMedicalModalOpen(false);
    try {
      localStorage.setItem(MEDICAL_STORAGE_KEY, JSON.stringify(conditions));
    } catch {
      // ignore storage access errors
    }
    if (user && profileReadyUid === user.uid) {
      updateUserProfileFields(user.uid, { medicalConditions: conditions }).catch((err) => {
        console.warn('Medical conditions sync skipped:', err);
      });
    }
  };

  const handleRefreshDaily = () => {
    setDateKey(getLocalDateKey());
    setRefreshNonce((n) => n + 1);
  };

  const hasDangerAlerts = useMemo(() => {
    const firstStation = stations[0];
    if (!firstStation) return false;
    const sample = evaluateForMedicalProfile(firstStation, medicalConditions);
    return stations.some((s) => s.aqi > sample.dangerLimit);
  }, [stations, medicalConditions]);

  const unreadNotificationCount = useMemo(
    () => notificationHistory.filter((n) => !n.read).length,
    [notificationHistory]
  );

  if (isAdminRoute) {
    return (
      <AdminPage
        onExitAdmin={() => {
          window.location.hash = '';
        }}
      />
    );
  }

  // Show LoginView immediately on first entry (before medical modal or dashboard)
  if ((!user && !hasEnteredAsVisitor) || (!user && isLoginViewOpen)) {
    return (
      <LoginView
        previewStation={selectedStation}
        onContinueAsVisitor={handleContinueAsVisitor}
      />
    );
  }

  if (!selectedStation) return null;

  return (
    <div className="min-h-dvh flex flex-col bg-surface neon-canvas-bg transition-colors duration-300">
      {/* Compact foreground FCM message bar */}
      {fcmBanner && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-2 left-1/2 -translate-x-1/2 z-[60] w-[min(560px,calc(100vw-16px))] rounded-xl bg-surface-container-low/95 backdrop-blur-md border border-electric-cyan/60 shadow-lg px-3.5 py-2 flex items-center gap-2.5"
        >
          <BellRing className="w-4 h-4 text-electric-cyan-text shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1 text-xs leading-snug truncate">
            <span className="font-bold text-on-surface mr-1.5">{fcmBanner.title}</span>
            <span className="text-on-surface-variant">{fcmBanner.body}</span>
          </div>
          {fcmBanner.url && (
            <a
              href={fcmBanner.url}
              onClick={() => setFcmBanner(null)}
              className="shrink-0 text-[11px] font-bold text-electric-cyan-text hover:underline"
            >
              Нээх
            </a>
          )}
          <button
            type="button"
            aria-label="Мэдэгдэл хаах"
            onClick={() => setFcmBanner(null)}
            className="shrink-0 p-1 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* TopAppBar */}
      <header className="sticky top-0 z-40 w-full bg-surface-container-low/90 backdrop-blur-md border-b border-outline-variant/45">
        <div className="max-w-[1280px] mx-auto flex justify-between items-center w-full px-4 md:px-5 py-2.5 gap-3 md:gap-6">
          {/* Left: Location & Saved Stations button + City wordmark */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="Байршил ба тохиргоо"
              onClick={() => setIsStationModalOpen(true)}
              className="flex items-center justify-center w-9 h-9 rounded-lg bg-electric-cyan/15 border border-electric-cyan/35 text-electric-cyan-text hover:bg-electric-cyan/25 active:scale-95 transition-all duration-150 cursor-pointer"
            >
              <MapPin className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="hidden md:inline text-lg font-bold tracking-tight text-on-surface whitespace-nowrap">
              Улаанбаатар
            </span>
          </div>

          {/* Mobile Centered Wordmark */}
          <span className="md:hidden text-base font-bold tracking-tight text-on-surface whitespace-nowrap">
            Улаанбаатар
          </span>

          {/* Desktop Navigation Cluster (5 single-line tabs) */}
          <nav aria-label="Үндсэн цэс" className="hidden md:flex items-center gap-1.5 lg:gap-2.5">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`text-sm font-medium px-3 py-1.5 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer border ${
                    isActive
                      ? 'bg-electric-cyan/15 text-electric-cyan-text border-electric-cyan/45 neon-glow-cyan font-semibold'
                      : 'border-transparent text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              aria-label="Бүх дүүрэг ба газар хайх"
              title="Бүтэн дэлгэцийн хайлт"
              onClick={() => openSearchOverlay()}
              className="flex items-center justify-center w-9 h-9 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-electric-cyan-text active:scale-95 transition-all duration-150 cursor-pointer"
            >
              <Search className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Эрүүл мэндийн мэдээлэл"
              title="Эрүүл мэндийн мэдээлэл"
              onClick={() => setIsMedicalModalOpen(true)}
              className="flex items-center justify-center w-9 h-9 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-neon-magenta-text active:scale-95 transition-all duration-150 cursor-pointer"
            >
              <HeartPulse className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Өнгөний сонголт"
              title="Өнгөний сонголт"
              onClick={() => setIsColorModalOpen(true)}
              className="flex items-center justify-center w-9 h-9 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-electric-cyan-text active:scale-95 transition-all duration-150 cursor-pointer"
            >
              <Palette className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Сэрэмжлүүлэг ба Мэдэгдэл"
              title="Сэрэмжлүүлэг ба Мэдэгдэл"
              onClick={handleOpenNotifications}
              className="relative flex items-center justify-center w-9 h-9 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-neon-magenta-text active:scale-95 transition-all duration-150 cursor-pointer"
            >
              <Bell className="w-5 h-5" aria-hidden="true" />
              {unreadNotificationCount > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-neon-magenta text-white text-[10px] font-bold flex items-center justify-center shadow-[0_0_8px_#ff007f] tabular-nums">
                  {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                </span>
              ) : (
                hasDangerAlerts &&
                alertPrefs.aqi150 && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-neon-magenta shadow-[0_0_8px_#ff007f]" />
                )
              )}
            </button>

            <InstallPwaButton />

            {user ? (
              <button
                type="button"
                aria-label="Хэрэглэгчийн бүртгэл ба үүлэн синк"
                title={`${user.displayName ?? user.email ?? 'Хэрэглэгч'} · Үүлэн синк идэвхтэй`}
                onClick={() => setIsStationModalOpen(true)}
                className="relative flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-vivid-lime/15 border border-vivid-lime/45 text-vivid-lime-text text-xs font-bold hover:bg-vivid-lime/25 active:scale-95 transition-all cursor-pointer ml-0.5"
              >
                <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline max-w-[90px] truncate">
                  {user.displayName?.split(' ')[0] ?? 'Синк'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                aria-label="Нэвтрэх цонх нээх"
                title="Нэвтэрч үүлэнд хадгалах"
                onClick={() => setIsLoginViewOpen(true)}
                className="flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-electric-cyan/15 border border-electric-cyan/45 text-electric-cyan-text text-xs font-bold hover:bg-electric-cyan/25 active:scale-95 transition-all cursor-pointer ml-0.5 whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Нэвтрэх</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Active View Content */}
      <main className="flex-1 flex flex-col">
        {activeTab === 'today' && (
          <TodayView
            stations={stations}
            selectedStation={selectedStation}
            medicalConditions={medicalConditions}
            dateKey={dateKey}
            readings24h={readings24h}
            citySummary={citySummary}
            waqiStatus={waqiStatus}
            waqiError={waqiError}
            activeInsightUid={activeInsightUid}
            waqiStations={waqiStations}
            isGpsActive={isGpsActive}
            gpsDistanceKm={gpsDistanceKm}
            isLocatingGps={isLocatingGps}
            gpsError={gpsError}
            onLocateMe={handleLocateNearestStation}
            onSelectInsightUid={handleSelectInsightUid}
            onRefreshDaily={handleRefreshDaily}
            onSelectStation={handleSelectStation}
            onNavigateTab={setActiveTab}
            onOpenMedicalModal={() => setIsMedicalModalOpen(true)}
            onOpenSearch={openSearchOverlay}
          />
        )}
        {activeTab === 'map' && (
          <MapView
            stations={stations}
            selectedStation={selectedStation}
            medicalConditions={medicalConditions}
            activeInsightUid={activeInsightUid}
            waqiStations={waqiStations}
            isGpsActive={isGpsActive}
            gpsDistanceKm={gpsDistanceKm}
            isLocatingGps={isLocatingGps}
            gpsError={gpsError}
            onLocateMe={handleLocateNearestStation}
            onSelectInsightUid={handleSelectInsightUid}
            onSelectStation={handleSelectStation}
            onNavigateTab={setActiveTab}
            onOpenSearch={openSearchOverlay}
          />
        )}
        {activeTab === 'weather' && (
          <WeatherView
            stations={stations}
            selectedStation={selectedStation}
            officialWeather={officialWeather}
          />
        )}
        <div className={activeTab === 'advice' ? 'flex-1 flex flex-col' : 'hidden'}>
          <AdviceView
            selectedStation={selectedStation}
            medicalConditions={medicalConditions}
            onOpenMedicalModal={() => setIsMedicalModalOpen(true)}
          />
        </div>
        <div className={activeTab === 'ai' ? 'flex-1 flex flex-col' : 'hidden'}>
          <AiChatView
            stations={stations}
            selectedStation={selectedStation}
            medicalConditions={medicalConditions}
          />
        </div>
      </main>

      {/* Mobile BottomNavBar */}
      <nav
        aria-label="Гар утасны цэс"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-container-low/95 backdrop-blur-md border-t border-outline-variant/45 grid grid-cols-5 items-center px-1 py-1.5"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center min-h-[44px] px-1 py-1.5 rounded-xl border active:scale-95 transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-electric-cyan/15 text-electric-cyan-text border-electric-cyan/40'
                  : 'border-transparent text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              <NavIcon id={item.id} active={isActive} />
              <span className="text-[10px] font-medium mt-0.5 whitespace-nowrap truncate max-w-full">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Full-Screen Search Overlay */}
      <SearchOverlay
        isOpen={isSearchOpen}
        stations={stations}
        selectedStation={selectedStation}
        medicalConditions={medicalConditions}
        initialQuery={searchInitialQuery}
        onSelectStation={handleSelectStation}
        onClose={() => setIsSearchOpen(false)}
      />

      {/* Interactive Modals */}
      <StationModal
        isOpen={isStationModalOpen}
        stations={stations}
        selectedStation={selectedStation}
        medicalConditions={medicalConditions}
        savedStationIds={savedStationIds}
        colorTheme={colorTheme}
        onToggleSaveStation={toggleSavedStation}
        onSelectTheme={handleSelectTheme}
        onSelectStation={handleSelectStation}
        onClose={() => setIsStationModalOpen(false)}
      />

      <NotificationsModal
        isOpen={isNotificationsOpen}
        stations={stations}
        alertPrefs={alertPrefs}
        medicalConditions={medicalConditions}
        notificationPermission={notificationPermission}
        notificationHistory={notificationHistory}
        onToggleAlertPref={toggleAlertPref}
        onRequestNotificationPermission={handleRequestNotificationPermission}
        onSendTestNotification={handleSendTestNotification}
        onClearNotificationHistory={handleClearNotificationHistory}
        onSelectStation={handleSelectStation}
        onClose={() => setIsNotificationsOpen(false)}
      />

      {/* Live Floating Notification Toasts (works in both standalone browser & iframe) */}
      {activeToasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-16 right-3 sm:right-5 z-50 w-[min(360px,calc(100vw-24px))] flex flex-col gap-2.5 pointer-events-none"
        >
          {activeToasts.map((toast) => {
            const targetStation = toast.stationId
              ? stations.find((s) => s.id === toast.stationId)
              : undefined;
            const accentBorder =
              toast.severity === 'danger'
                ? 'border-neon-magenta/70 neon-glow-magenta'
                : toast.severity === 'warning'
                  ? 'border-aqi-sensitive/70'
                  : 'border-electric-cyan/65 neon-glow-cyan';
            const iconWrap =
              toast.severity === 'danger'
                ? 'bg-neon-magenta/15 text-neon-magenta-text border-neon-magenta/40'
                : toast.severity === 'warning'
                  ? 'bg-aqi-sensitive/15 text-aqi-sensitive border-aqi-sensitive/40'
                  : 'bg-electric-cyan/15 text-electric-cyan-text border-electric-cyan/40';

            return (
              <div
                key={toast.id}
                role="status"
                className={`pointer-events-auto rounded-2xl bg-surface-container-low/95 backdrop-blur-md border ${accentBorder} p-3.5 shadow-xl flex items-start gap-3 transition-all`}
              >
                <div
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${iconWrap}`}
                >
                  {toast.severity === 'danger' || toast.severity === 'warning' ? (
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <BellRing className="w-4 h-4" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-on-surface leading-snug">
                      {toast.title}
                    </p>
                    <button
                      type="button"
                      aria-label="Мэдэгдэл хаах"
                      onClick={() => dismissToast(toast.id)}
                      className="shrink-0 p-0.5 rounded text-on-surface-variant hover:text-on-surface cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] text-on-surface-variant mt-0.5 leading-relaxed">
                    {toast.body}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-2">
                    <span className="text-[10px] text-on-surface-variant tabular-nums">
                      {toast.createdAt} · {toast.deliveredViaBrowser ? 'Хөтөч + Апп' : 'Апп мэдэгдэл'}
                    </span>
                    {targetStation && (
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectStation(targetStation);
                          dismissToast(toast.id);
                        }}
                        className="text-[11px] font-bold text-electric-cyan-text hover:underline cursor-pointer"
                      >
                        Станц харах →
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <MedicalOnboardingModal
        isOpen={isMedicalModalOpen}
        initialConditions={medicalConditions}
        isFirstTime={!hasCompletedMedicalSetup}
        onSave={handleSaveMedicalConditions}
        onClose={() => setIsMedicalModalOpen(false)}
      />

      <ColorThemeModal
        isOpen={isColorModalOpen}
        activeTheme={colorTheme}
        onSelectTheme={handleSelectTheme}
        onClose={() => setIsColorModalOpen(false)}
      />
    </div>
  );
}
