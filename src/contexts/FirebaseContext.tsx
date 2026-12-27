import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromCache,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isOfflineOrUnavailableError,
} from '../firebase';
import type { ColorThemeId, MedicalConditionId } from '../data/airQuality';
import type { AlertPrefs } from '../components/Modals';
import { getUlaanbaatarTimeStamp } from '../utils/time';

export const ADMIN_EMAIL = 'erkhembayar1ch@gmail.com';

export const AQI_LEVEL_OPTIONS = [
  { value: 'Сайн', range: '0–50' },
  { value: 'Дунд', range: '51–100' },
  { value: 'Мэдрэмтгий бүлэгт муу', range: '101–150' },
  { value: 'Муу', range: '151–200' },
  { value: 'Маш муу', range: '201–300' },
  { value: 'Аюултай', range: '301+' },
] as const;

export type InsightLevelName = (typeof AQI_LEVEL_OPTIONS)[number]['value'];

export const PRODUCT_CATEGORIES = [
  'Маск',
  'Агаар цэвэршүүлэгч',
  'Шүүлтүүр',
  'Хэмжигч',
  'Бусад',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

const ALLOWED_PRODUCT_CATEGORY_SET = new Set<string>(PRODUCT_CATEGORIES);

const ALLOWED_AQI_LEVEL_SET = new Set<string>(AQI_LEVEL_OPTIONS.map((o) => o.value));

export function getInsightLevelForAqi(aqi: number): InsightLevelName {
  if (aqi <= 50) return 'Сайн';
  if (aqi <= 100) return 'Дунд';
  if (aqi <= 150) return 'Мэдрэмтгий бүлэгт муу';
  if (aqi <= 200) return 'Муу';
  if (aqi <= 300) return 'Маш муу';
  return 'Аюултай';
}

export function isHttpUrl(value: string): boolean {
  if (!value) return false;
  return /^https?:\/\/.+/i.test(value.trim());
}

export function isAdminUser(user: User | null): boolean {
  if (!user || !user.emailVerified) return false;
  return user.email?.trim().toLowerCase() === ADMIN_EMAIL;
}

export function getAuthErrorCode(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  ) {
    return (error as { code: string }).code;
  }
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i);
  return match ? match[1] : '';
}

function mapGoogleAuthError(error: unknown): string | null {
  const code = getAuthErrorCode(error);
  const raw = `${code} ${error instanceof Error ? error.message : String(error ?? '')}`;
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : '';

  if (
    raw.includes('auth/popup-closed-by-user') ||
    raw.includes('auth/cancelled-popup-request')
  ) {
    return null;
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return hostname
      ? `Энэ домэйн (${hostname}) Firebase Authentication → Settings → Authorized domains жагсаалтад бүртгэгдээгүй байна (${code || 'auth/unauthorized-domain'}).`
      : `Энэ домэйн Firebase Authentication → Settings → Authorized domains жагсаалтад бүртгэгдээгүй байна (${code || 'auth/unauthorized-domain'}).`;
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return `Firebase Console дээр Google Sign-in идэвхгүй байна. Authentication → Sign-in method хэсгээс Google-ийг асаана уу (${code || 'auth/operation-not-allowed'}).`;
  }
  if (raw.includes('auth/configuration-not-found')) {
    return `Firebase Authentication тохиргоо олдсонгүй (${code || 'auth/configuration-not-found'}). Firebase Console дээр Authentication-г эхлүүлнэ үү.`;
  }
  if (raw.includes('auth/popup-blocked')) {
    return `Хөтөч Google нэвтрэх попап цонхыг хаалаа (${code || 'auth/popup-blocked'}). Попапыг зөвшөөрөөд эсвэл апп-ыг шинэ табаар нээгээд дахин оролдоно уу.`;
  }
  if (raw.includes('auth/operation-not-supported-in-this-environment')) {
    return `Энэ хөтөч эсвэл iframe дотор попап нэвтрэлт дэмжигдэхгүй байна (${code}). Апп-ыг шинэ табаар нээгээд Google-ээр нэвтэрнэ үү.`;
  }
  if (raw.includes('auth/account-exists-with-different-credential')) {
    return `Энэ имэйл өөр нэвтрэх аргаар бүртгэгдсэн байна (${code}). Имэйл/нууц үгээрээ нэвтэрнэ үү.`;
  }
  if (raw.includes('auth/user-disabled')) {
    return `Энэ бүртгэл түр хаагдсан байна (${code}).`;
  }
  if (raw.includes('auth/web-storage-unsupported')) {
    return `Хөтөчийн cookie/storage хаалттай тул Google нэвтрэлт ажиллахгүй байна (${code}). Cookie зөвшөөрөөд дахин оролдоно уу.`;
  }
  if (raw.includes('auth/network-request-failed')) {
    return `Сүлжээний алдаа гарлаа (${code}). Интернэт холболтоо шалгаад дахин оролдоно уу.`;
  }
  if (raw.includes('auth/internal-error')) {
    return `Google нэвтрэлтийн дотоод алдаа гарлаа (${code}). Firebase Console → Authentication → Sign-in method → Google (Support email болон OAuth тохиргоо)-оо шалгана уу.`;
  }
  return code
    ? `Google бүртгэлээр нэвтэрч чадсангүй (${code}). Дахин оролдоно уу.`
    : 'Google бүртгэлээр нэвтэрч чадсангүй. Попап цонхыг зөвшөөрөөд дахин оролдоно уу.';
}

const ALLOWED_MEDICAL_IDS = new Set<string>([
  'none',
  'asthma',
  'heart',
  'respiratory',
  'allergy',
  'pregnancy',
  'sensitive_family',
]);

const ALLOWED_PROTECTION_IDS = new Set<string>(['mask', 'purifier', 'windows']);
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_DATE_KEY_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export interface CloudUserProfile {
  medicalConditions: MedicalConditionId[];
  savedStationIds: string[];
  colorTheme: ColorThemeId;
  alertPrefs: AlertPrefs;
  selectedStationId: string;
}

export interface CloudDailyHealthLog {
  checkedProtection: string[];
  selectedSymptoms: string[];
  outdoorMins: number;
}

export interface AirReadingPoint {
  id: string;
  avgAqi: number;
  level: string;
  stationCount: number;
  atMs: number;
  timeLabel: string;
}

export interface AdItem {
  id: string;
  partner: string;
  title: string;
  imageUrl: string;
  link: string;
  levels: InsightLevelName[];
  active: boolean;
  views: number;
  clicks: number;
  ctr: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdDraftPayload {
  partner: string;
  title: string;
  imageUrl: string;
  link: string;
  levels: InsightLevelName[];
  active: boolean;
}

export interface ProductItem {
  id: string;
  name: string;
  category: ProductCategory;
  price: number;
  stock: number;
  imageUrl: string;
  link: string;
  description: string;
  active: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ProductDraftPayload {
  name: string;
  category: ProductCategory;
  price: number;
  stock: number;
  imageUrl: string;
  link: string;
  description: string;
  active: boolean;
}

export interface AdminLatestInsight {
  id: string;
  station: string;
  level: string;
  text: string;
  createdAtMs: number;
}

export interface AdminDashboardSnapshot {
  avgAqi: number | null;
  level: string | null;
  stationCount: number;
  cacheUpdatedAtMs: number | null;
  readingsCount: number;
  latestInsight: AdminLatestInsight | null;
}

function timestampToMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof ts === 'object') {
    const obj = ts as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

function sanitizeMedicalConditions(items: unknown): MedicalConditionId[] {
  if (!Array.isArray(items)) return ['none'];
  const cleaned = items
    .filter((id): id is MedicalConditionId => typeof id === 'string' && ALLOWED_MEDICAL_IDS.has(id))
    .slice(0, 7);
  return cleaned.length > 0 ? cleaned : ['none'];
}

function sanitizeSavedStations(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter(
      (id): id is string =>
        typeof id === 'string' && id.length >= 1 && id.length <= 80 && VALID_ID_REGEX.test(id)
    )
    .slice(0, 25);
}

function sanitizeColorTheme(theme: unknown): ColorThemeId {
  return theme === 'dark' ? 'dark' : 'original';
}

function sanitizeStationId(stationId: unknown): string {
  if (
    typeof stationId === 'string' &&
    stationId.length >= 1 &&
    stationId.length <= 80 &&
    VALID_ID_REGEX.test(stationId)
  ) {
    return stationId;
  }
  return 'sukhbaatar_square';
}

function sanitizeAlertPrefs(prefs: unknown): AlertPrefs {
  if (prefs && typeof prefs === 'object') {
    const p = prefs as Record<string, unknown>;
    return {
      aqi150: typeof p.aqi150 === 'boolean' ? p.aqi150 : true,
      morning08: typeof p.morning08 === 'boolean' ? p.morning08 : true,
      windDrop: typeof p.windDrop === 'boolean' ? p.windDrop : false,
    };
  }
  return { aqi150: true, morning08: true, windDrop: false };
}

function sanitizeDisplayName(name: string | null | undefined): string {
  return (name ?? 'Хэрэглэгч').trim().slice(0, 100);
}

function sanitizeProtection(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((id): id is string => typeof id === 'string' && ALLOWED_PROTECTION_IDS.has(id))
    .slice(0, 5);
}

function sanitizeSymptoms(items: unknown): string[] {
  if (!Array.isArray(items)) return ['Хэвийн'];
  const cleaned = items
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s) => s.trim().slice(0, 40))
    .slice(0, 6);
  return cleaned.length > 0 ? cleaned : ['Хэвийн'];
}

function sanitizeOutdoorMins(mins: unknown): number {
  const num = typeof mins === 'number' && Number.isFinite(mins) ? Math.round(mins) : 45;
  return Math.max(0, Math.min(1440, num));
}

function sanitizeAdLevels(items: unknown): InsightLevelName[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<InsightLevelName>();
  for (const item of items) {
    if (typeof item === 'string' && ALLOWED_AQI_LEVEL_SET.has(item)) {
      seen.add(item as InsightLevelName);
    }
  }
  return Array.from(seen).slice(0, 6);
}

function sanitizeAdUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return '';
  return /^https?:\/\/.+$/i.test(trimmed) ? trimmed : '';
}

function normalizeAdDoc(id: string, raw: Record<string, unknown>): AdItem {
  const views =
    typeof raw.views === 'number' && Number.isFinite(raw.views) && raw.views >= 0
      ? Math.round(raw.views)
      : 0;
  const clicks =
    typeof raw.clicks === 'number' && Number.isFinite(raw.clicks) && raw.clicks >= 0
      ? Math.round(raw.clicks)
      : 0;
  const ctr = views > 0 ? (clicks / views) * 100 : 0;

  return {
    id,
    partner: typeof raw.partner === 'string' && raw.partner.trim() ? raw.partner.trim() : 'Хамтрагч',
    title: typeof raw.title === 'string' ? raw.title.trim() : '',
    imageUrl: sanitizeAdUrl(raw.imageUrl),
    link: sanitizeAdUrl(raw.link ?? raw.url),
    levels: sanitizeAdLevels(raw.levels),
    active: Boolean(raw.active),
    views,
    clicks,
    ctr,
    createdAtMs: timestampToMs(raw.createdAt),
    updatedAtMs: timestampToMs(raw.updatedAt),
  };
}

function normalizeAdDraft(payload: AdDraftPayload): AdDraftPayload {
  return {
    partner: payload.partner.trim().slice(0, 120),
    title: payload.title.trim().slice(0, 140),
    imageUrl: sanitizeAdUrl(payload.imageUrl),
    link: sanitizeAdUrl(payload.link),
    levels: sanitizeAdLevels(payload.levels),
    active: Boolean(payload.active),
  };
}

function sanitizeProductCategory(raw: unknown): ProductCategory {
  if (typeof raw === 'string' && ALLOWED_PRODUCT_CATEGORY_SET.has(raw)) {
    return raw as ProductCategory;
  }
  return 'Бусад';
}

function sanitizeNonNegInt(raw: unknown, max: number): number {
  const num = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : 0;
  return Math.max(0, Math.min(max, num));
}

function normalizeProductDoc(id: string, raw: Record<string, unknown>): ProductItem {
  return {
    id,
    name: typeof raw.name === 'string' ? raw.name.trim() : '',
    category: sanitizeProductCategory(raw.category),
    price: sanitizeNonNegInt(raw.price, 100000000),
    stock: sanitizeNonNegInt(raw.stock, 1000000),
    imageUrl: sanitizeAdUrl(raw.imageUrl),
    link: sanitizeAdUrl(raw.link),
    description: typeof raw.description === 'string' ? raw.description.trim().slice(0, 800) : '',
    active: Boolean(raw.active),
    createdAtMs: timestampToMs(raw.createdAt),
    updatedAtMs: timestampToMs(raw.updatedAt),
  };
}

function normalizeProductDraft(payload: ProductDraftPayload): ProductDraftPayload {
  return {
    name: payload.name.trim().slice(0, 140),
    category: sanitizeProductCategory(payload.category),
    price: sanitizeNonNegInt(payload.price, 100000000),
    stock: sanitizeNonNegInt(payload.stock, 1000000),
    imageUrl: sanitizeAdUrl(payload.imageUrl),
    link: sanitizeAdUrl(payload.link),
    description: payload.description.trim().slice(0, 800),
    active: Boolean(payload.active),
  };
}

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  profileReadyUid: string | null;
  isSigningIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  reloadCurrentUser: () => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  checkIsAdmin: (targetUser: User | null) => Promise<boolean>;
  loadOrInitUserProfile: (
    targetUser: User,
    fallbackDefaults: CloudUserProfile
  ) => Promise<CloudUserProfile>;
  updateUserProfileFields: (
    uid: string,
    fields: Partial<CloudUserProfile> & { displayName?: string }
  ) => Promise<void>;
  loadDailyHealthLog: (uid: string, dateKey: string) => Promise<CloudDailyHealthLog | null>;
  saveDailyHealthLog: (
    uid: string,
    dateKey: string,
    payload: CloudDailyHealthLog
  ) => Promise<void>;
  loadRecentReadings24h: () => Promise<AirReadingPoint[]>;
  loadAdminDashboardSnapshot: () => Promise<AdminDashboardSnapshot>;
  loadAllAdsAdmin: () => Promise<AdItem[]>;
  createAdAdmin: (payload: AdDraftPayload) => Promise<string>;
  updateAdAdmin: (adId: string, payload: AdDraftPayload) => Promise<void>;
  setAdActiveAdmin: (adId: string, active: boolean) => Promise<void>;
  loadAllProductsAdmin: () => Promise<ProductItem[]>;
  createProductAdmin: (payload: ProductDraftPayload) => Promise<string>;
  updateProductAdmin: (productId: string, payload: ProductDraftPayload) => Promise<void>;
  setProductActiveAdmin: (productId: string, active: boolean) => Promise<void>;
  deleteProductAdmin: (productId: string) => Promise<void>;
  loadActiveAdsPublic: () => Promise<AdItem[]>;
  trackAdView: (adId: string) => Promise<void>;
  trackAdClick: (adId: string) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReadyUid, setProfileReadyUid] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfileReadyUid(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = getAuthErrorCode(error);
      console.error('Firebase Google Sign-In error:', code || error, error);
      const mapped = mapGoogleAuthError(error);
      if (mapped) {
        setAuthError(mapped);
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const reloadCurrentUser = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const refreshed = auth.currentUser;
    setUser(refreshed);
    return Boolean(refreshed?.emailVerified);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch {
      setAuthError('Гарах үед алдаа гарлаа.');
    }
  }, []);

  const checkIsAdmin = useCallback(async (targetUser: User | null): Promise<boolean> => {
    return isAdminUser(targetUser);
  }, []);

  const loadOrInitUserProfile = useCallback(
    async (targetUser: User, fallbackDefaults: CloudUserProfile): Promise<CloudUserProfile> => {
      const uid = targetUser.uid;
      if (!VALID_ID_REGEX.test(uid)) {
        return fallbackDefaults;
      }
      const userPath = `users/${uid}`;
      const userRef = doc(db, 'users', uid);

      let snap;
      try {
        snap = await getDoc(userRef);
      } catch (error) {
        if (isOfflineOrUnavailableError(error)) {
          try {
            const cachedSnap = await getDocFromCache(userRef);
            if (cachedSnap.exists()) {
              const raw = cachedSnap.data();
              return {
                medicalConditions: sanitizeMedicalConditions(raw.medicalConditions),
                savedStationIds: sanitizeSavedStations(raw.savedStationIds),
                colorTheme: sanitizeColorTheme(raw.colorTheme),
                alertPrefs: sanitizeAlertPrefs(raw.alertPrefs),
                selectedStationId: sanitizeStationId(raw.selectedStationId),
              };
            }
          } catch {
            // No local Firestore cache available yet; use localStorage defaults.
          }
          console.warn('Firestore offline during profile load; using local settings until online.');
          return fallbackDefaults;
        }
        handleFirestoreError(error, OperationType.GET, userPath);
      }

      if (snap.exists()) {
        const raw = snap.data();
        setProfileReadyUid(uid);
        return {
          medicalConditions: sanitizeMedicalConditions(raw.medicalConditions),
          savedStationIds: sanitizeSavedStations(raw.savedStationIds),
          colorTheme: sanitizeColorTheme(raw.colorTheme),
          alertPrefs: sanitizeAlertPrefs(raw.alertPrefs),
          selectedStationId: sanitizeStationId(raw.selectedStationId),
        };
      }

      const initialPayload: CloudUserProfile = {
        medicalConditions: sanitizeMedicalConditions(fallbackDefaults.medicalConditions),
        savedStationIds: sanitizeSavedStations(fallbackDefaults.savedStationIds),
        colorTheme: sanitizeColorTheme(fallbackDefaults.colorTheme),
        alertPrefs: sanitizeAlertPrefs(fallbackDefaults.alertPrefs),
        selectedStationId: sanitizeStationId(fallbackDefaults.selectedStationId),
      };

      try {
        await setDoc(userRef, {
          uid,
          displayName: sanitizeDisplayName(targetUser.displayName),
          ...initialPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (isOfflineOrUnavailableError(error)) {
          console.warn('Firestore offline during profile creation; will retry when online.');
          return initialPayload;
        }
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }

      setProfileReadyUid(uid);
      return initialPayload;
    },
    []
  );

  const updateUserProfileFields = useCallback(
    async (
      uid: string,
      fields: Partial<CloudUserProfile> & { displayName?: string }
    ): Promise<void> => {
      if (!auth.currentUser || auth.currentUser.uid !== uid || !VALID_ID_REGEX.test(uid)) {
        return;
      }
      const userPath = `users/${uid}`;
      const userRef = doc(db, 'users', uid);

      const updateData: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };

      if (fields.displayName !== undefined) {
        updateData.displayName = sanitizeDisplayName(fields.displayName);
      }
      if (fields.medicalConditions !== undefined) {
        updateData.medicalConditions = sanitizeMedicalConditions(fields.medicalConditions);
      }
      if (fields.savedStationIds !== undefined) {
        updateData.savedStationIds = sanitizeSavedStations(fields.savedStationIds);
      }
      if (fields.colorTheme !== undefined) {
        updateData.colorTheme = sanitizeColorTheme(fields.colorTheme);
      }
      if (fields.alertPrefs !== undefined) {
        updateData.alertPrefs = sanitizeAlertPrefs(fields.alertPrefs);
      }
      if (fields.selectedStationId !== undefined) {
        updateData.selectedStationId = sanitizeStationId(fields.selectedStationId);
      }

      try {
        await updateDoc(userRef, updateData);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, userPath);
      }
    },
    []
  );

  const loadDailyHealthLog = useCallback(
    async (uid: string, dateKey: string): Promise<CloudDailyHealthLog | null> => {
      if (
        !auth.currentUser ||
        auth.currentUser.uid !== uid ||
        !VALID_ID_REGEX.test(uid) ||
        !VALID_DATE_KEY_REGEX.test(dateKey)
      ) {
        return null;
      }
      const logPath = `users/${uid}/dailyLogs/${dateKey}`;
      const logRef = doc(db, 'users', uid, 'dailyLogs', dateKey);
      try {
        const snap = await getDoc(logRef);
        if (!snap.exists()) return null;
        const raw = snap.data();
        return {
          checkedProtection: sanitizeProtection(raw.checkedProtection),
          selectedSymptoms: sanitizeSymptoms(raw.selectedSymptoms),
          outdoorMins: sanitizeOutdoorMins(raw.outdoorMins),
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, logPath);
      }
    },
    []
  );

  const saveDailyHealthLog = useCallback(
    async (uid: string, dateKey: string, payload: CloudDailyHealthLog): Promise<void> => {
      if (
        !auth.currentUser ||
        auth.currentUser.uid !== uid ||
        !VALID_ID_REGEX.test(uid) ||
        !VALID_DATE_KEY_REGEX.test(dateKey)
      ) {
        return;
      }
      const logPath = `users/${uid}/dailyLogs/${dateKey}`;
      const logRef = doc(db, 'users', uid, 'dailyLogs', dateKey);

      const cleanPayload = {
        checkedProtection: sanitizeProtection(payload.checkedProtection),
        selectedSymptoms: sanitizeSymptoms(payload.selectedSymptoms),
        outdoorMins: sanitizeOutdoorMins(payload.outdoorMins),
      };

      let existsAlready = false;
      try {
        const existingSnap = await getDoc(logRef);
        existsAlready = existingSnap.exists();
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, logPath);
      }

      if (existsAlready) {
        try {
          await updateDoc(logRef, {
            ...cleanPayload,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, logPath);
        }
      } else {
        try {
          await setDoc(logRef, {
            uid,
            dateKey,
            ...cleanPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, logPath);
        }
      }
    },
    []
  );

  const loadRecentReadings24h = useCallback(async (): Promise<AirReadingPoint[]> => {
    const sinceTs = Timestamp.fromMillis(Date.now() - 24 * 60 * 60 * 1000);
    const readingsQuery = query(
      collection(db, 'readings'),
      where('at', '>=', sinceTs),
      orderBy('at', 'asc'),
      limit(48)
    );

    try {
      const snap = await getDocs(readingsQuery);
      const points: AirReadingPoint[] = [];
      snap.forEach((docSnap) => {
        const raw = docSnap.data();
        const avgAqi =
          typeof raw.avgAqi === 'number' && Number.isFinite(raw.avgAqi)
            ? Math.max(0, Math.min(1000, Math.round(raw.avgAqi)))
            : null;
        if (avgAqi === null) return;

        const atMs = timestampToMs(raw.at) || Date.now();
        points.push({
          id: docSnap.id,
          avgAqi,
          level: typeof raw.level === 'string' ? raw.level : '',
          stationCount: typeof raw.stationCount === 'number' ? raw.stationCount : 0,
          atMs,
          timeLabel: getUlaanbaatarTimeStamp(new Date(atMs)),
        });
      });

      return points;
    } catch (error) {
      if (isOfflineOrUnavailableError(error)) {
        return [];
      }
      handleFirestoreError(error, OperationType.LIST, 'readings');
    }
  }, []);

  const loadAdminDashboardSnapshot = useCallback(async (): Promise<AdminDashboardSnapshot> => {
    let avgAqi: number | null = null;
    let level: string | null = null;
    let stationCount = 0;
    let cacheUpdatedAtMs: number | null = null;

    try {
      const cacheSnap = await getDoc(doc(db, 'cache', 'latest'));
      if (cacheSnap.exists()) {
        const raw = cacheSnap.data();
        if (typeof raw.avgAqi === 'number' && Number.isFinite(raw.avgAqi)) {
          avgAqi = Math.max(0, Math.min(1000, Math.round(raw.avgAqi)));
        }
        level = typeof raw.level === 'string' && raw.level.trim() ? raw.level.trim() : null;
        stationCount = Array.isArray(raw.stations) ? raw.stations.length : 0;
        const ms = timestampToMs(raw.updatedAt);
        cacheUpdatedAtMs = ms > 0 ? ms : null;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'cache/latest');
    }

    let readingsCount = 0;
    try {
      const countSnap = await getCountFromServer(collection(db, 'readings'));
      readingsCount = countSnap.data().count;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'readings');
    }

    let latestInsight: AdminLatestInsight | null = null;
    try {
      const insightSnap = await getDocs(
        query(collection(db, 'insights'), orderBy('createdAt', 'desc'), limit(1))
      );
      const firstDoc = insightSnap.docs[0];
      if (firstDoc) {
        const raw = firstDoc.data();
        latestInsight = {
          id: firstDoc.id,
          station: typeof raw.station === 'string' ? raw.station : 'Улаанбаатар станц',
          level: typeof raw.level === 'string' ? raw.level : '',
          text: typeof raw.text === 'string' ? raw.text : '',
          createdAtMs: timestampToMs(raw.createdAt),
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'insights');
    }

    return {
      avgAqi,
      level,
      stationCount,
      cacheUpdatedAtMs,
      readingsCount,
      latestInsight,
    };
  }, []);

  const loadAllAdsAdmin = useCallback(async (): Promise<AdItem[]> => {
    try {
      const snap = await getDocs(query(collection(db, 'ads'), limit(100)));
      const items = snap.docs.map((d) => normalizeAdDoc(d.id, d.data() as Record<string, unknown>));
      return items.sort(
        (a, b) => b.ctr - a.ctr || b.clicks - a.clicks || b.views - a.views
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'ads');
    }
  }, []);

  const createAdAdmin = useCallback(async (payload: AdDraftPayload): Promise<string> => {
    const clean = normalizeAdDraft(payload);
    if (!clean.partner || !clean.title) {
      throw new Error('Хамтрагч болон гарчиг заавал бөглөнө үү.');
    }
    const newRef = doc(collection(db, 'ads'));
    try {
      await setDoc(newRef, {
        partner: clean.partner,
        title: clean.title,
        imageUrl: clean.imageUrl,
        link: clean.link,
        levels: clean.levels,
        active: clean.active,
        views: 0,
        clicks: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return newRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `ads/${newRef.id}`);
    }
  }, []);

  const updateAdAdmin = useCallback(
    async (adId: string, payload: AdDraftPayload): Promise<void> => {
      if (!VALID_ID_REGEX.test(adId)) {
        throw new Error('Зарын ID буруу байна.');
      }
      const clean = normalizeAdDraft(payload);
      if (!clean.partner || !clean.title) {
        throw new Error('Хамтрагч болон гарчиг заавал бөглөнө үү.');
      }
      try {
        await updateDoc(doc(db, 'ads', adId), {
          partner: clean.partner,
          title: clean.title,
          imageUrl: clean.imageUrl,
          link: clean.link,
          levels: clean.levels,
          active: clean.active,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `ads/${adId}`);
      }
    },
    []
  );

  const setAdActiveAdmin = useCallback(async (adId: string, active: boolean): Promise<void> => {
    if (!VALID_ID_REGEX.test(adId)) return;
    try {
      await updateDoc(doc(db, 'ads', adId), {
        active,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `ads/${adId}`);
    }
  }, []);

  const loadAllProductsAdmin = useCallback(async (): Promise<ProductItem[]> => {
    try {
      const snap = await getDocs(
        query(collection(db, 'products'), orderBy('updatedAt', 'desc'), limit(200))
      );
      return snap.docs.map((d) => normalizeProductDoc(d.id, d.data() as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'products');
    }
  }, []);

  const createProductAdmin = useCallback(async (payload: ProductDraftPayload): Promise<string> => {
    const clean = normalizeProductDraft(payload);
    if (!clean.name) {
      throw new Error('Бүтээгдэхүүний нэр заавал бөглөнө үү.');
    }
    const newRef = doc(collection(db, 'products'));
    try {
      await setDoc(newRef, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return newRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `products/${newRef.id}`);
    }
  }, []);

  const updateProductAdmin = useCallback(
    async (productId: string, payload: ProductDraftPayload): Promise<void> => {
      if (!VALID_ID_REGEX.test(productId)) {
        throw new Error('Бүтээгдэхүүний ID буруу байна.');
      }
      const clean = normalizeProductDraft(payload);
      if (!clean.name) {
        throw new Error('Бүтээгдэхүүний нэр заавал бөглөнө үү.');
      }
      try {
        await updateDoc(doc(db, 'products', productId), {
          ...clean,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
      }
    },
    []
  );

  const setProductActiveAdmin = useCallback(
    async (productId: string, active: boolean): Promise<void> => {
      if (!VALID_ID_REGEX.test(productId)) return;
      try {
        await updateDoc(doc(db, 'products', productId), {
          active,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
      }
    },
    []
  );

  const deleteProductAdmin = useCallback(async (productId: string): Promise<void> => {
    if (!VALID_ID_REGEX.test(productId)) return;
    try {
      await deleteDoc(doc(db, 'products', productId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
    }
  }, []);

  const loadActiveAdsPublic = useCallback(async (): Promise<AdItem[]> => {
    try {
      const snap = await getDocs(
        query(collection(db, 'ads'), where('active', '==', true), limit(25))
      );
      return snap.docs.map((d) => normalizeAdDoc(d.id, d.data() as Record<string, unknown>));
    } catch (err) {
      console.warn('Public ads load skipped:', err);
      return [];
    }
  }, []);

  const trackAdView = useCallback(async (adId: string): Promise<void> => {
    if (!VALID_ID_REGEX.test(adId)) return;
    try {
      await updateDoc(doc(db, 'ads', adId), {
        views: increment(1),
      });
    } catch (err) {
      console.warn('Ad view increment skipped:', err);
    }
  }, []);

  const trackAdClick = useCallback(async (adId: string): Promise<void> => {
    if (!VALID_ID_REGEX.test(adId)) return;
    try {
      await updateDoc(doc(db, 'ads', adId), {
        clicks: increment(1),
      });
    } catch (err) {
      console.warn('Ad click increment skipped:', err);
    }
  }, []);

  // Keep GoogleAuthProvider import alive if needed externally
  void GoogleAuthProvider;

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        profileReadyUid,
        isSigningIn,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithEmail,
        resendVerificationEmail,
        reloadCurrentUser,
        sendPasswordReset,
        signOutUser,
        checkIsAdmin,
        loadOrInitUserProfile,
        updateUserProfileFields,
        loadDailyHealthLog,
        saveDailyHealthLog,
        loadRecentReadings24h,
        loadAdminDashboardSnapshot,
        loadAllAdsAdmin,
        createAdAdmin,
        updateAdAdmin,
        setAdActiveAdmin,
        loadAllProductsAdmin,
        createProductAdmin,
        updateProductAdmin,
        setProductActiveAdmin,
        deleteProductAdmin,
        loadActiveAdsPublic,
        trackAdView,
        trackAdClick,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used within a FirebaseProvider');
  }
  return ctx;
}
