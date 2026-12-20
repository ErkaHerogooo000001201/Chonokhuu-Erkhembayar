import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MousePointerClick,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  AQI_LEVEL_OPTIONS,
  isHttpUrl,
  useFirebase,
  type AdDraftPayload,
  type AdItem,
  type AdminDashboardSnapshot,
  type InsightLevelName,
  type ProductItem,
} from '../contexts/FirebaseContext';
import { getAqiTier } from '../data/airQuality';
import { getUlaanbaatarDateTimeLabel } from '../utils/time';
import { AdminProductsSection } from './AdminProductsSection';

interface AdminPageProps {
  onExitAdmin: () => void;
}

type AdStatusFilter = 'all' | 'active' | 'inactive';
type AdminTabId = 'dashboard' | 'products' | 'ads';
type AuthMode = 'signin' | 'signup';

function formatUbDateTime(ms: number | null): string {
  if (!ms || ms <= 0) return 'Мэдээлэлгүй';
  return getUlaanbaatarDateTimeLabel(new Date(ms), true);
}

function formatRelativeAgo(ms: number | null): string {
  if (!ms || ms <= 0) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec} сек өмнө`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} мин өмнө`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} цаг өмнө`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays} өдрийн өмнө`;
}

function mapFirebaseAuthError(error: unknown): { message: string; isProviderDisabled?: boolean } {
  const code =
    typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? error.code
      : '';
  const raw = `${code} ${error instanceof Error ? error.message : String(error ?? '')}`;
  if (
    raw.includes('auth/operation-not-allowed') ||
    raw.includes('auth/password-login-disabled') ||
    raw.includes('PASSWORD_LOGIN_DISABLED')
  ) {
    return {
      isProviderDisabled: true,
      message:
        'Firebase Console дээр Email/Password нэвтрэлт идэвхгүй байна. Доорх "Google-ээр нэвтрэх" товчоор шууд нэвтэрнэ үү, эсвэл Firebase Console → Authentication → Sign-in method хэсгээс Email/Password-ийг асаана уу.',
    };
  }
  if (
    raw.includes('auth/invalid-credential') ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/user-not-found')
  ) {
    return { message: 'Имэйл эсвэл нууц үг буруу байна.' };
  }
  if (raw.includes('auth/email-already-in-use')) {
    return { message: 'Энэ имэйл хаяг аль хэдийн бүртгэлтэй байна. "Нэвтрэх" цонхоор орно уу.' };
  }
  if (raw.includes('auth/weak-password')) {
    return { message: 'Нууц үг хамгийн багадаа 6 тэмдэгттэй байх ёстой.' };
  }
  if (raw.includes('auth/invalid-email')) {
    return { message: 'Имэйл хаягийн хэлбэр буруу байна.' };
  }
  if (raw.includes('auth/too-many-requests')) {
    return {
      message: 'Хэт олон удаа буруу оролдлого хийсэн тул түр хүлээгээд дахин оролдоно уу.',
    };
  }
  if (raw.includes('auth/user-disabled')) {
    return { message: 'Энэ бүртгэл түр хаагдсан байна.' };
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return {
      message:
        'Энэ домэйн Firebase Authentication → Settings → Authorized domains жагсаалтад бүртгэгдээгүй байна.',
    };
  }
  if (raw.includes('auth/network-request-failed')) {
    return { message: 'Сүлжээний алдаа гарлаа. Интернэт холболтоо шалгаад дахин оролдоно уу.' };
  }
  return {
    message: code
      ? `Алдаа гарлаа (${code}). Имэйл, нууц үгээ шалгаад дахин оролдоно уу.`
      : 'Алдаа гарлаа. Имэйл, нууц үгээ шалгаад дахин оролдоно уу.',
  };
}

const FIREBASE_AUTH_PROVIDERS_URL =
  'https://console.firebase.google.com/project/arboreal-advice-bxtlg/authentication/providers';

const EMPTY_AD_FORM: AdDraftPayload = {
  partner: '',
  title: '',
  imageUrl: '',
  link: '',
  levels: [],
  active: true,
};

export function AdminPage({ onExitAdmin }: AdminPageProps) {
  const {
    user,
    authReady,
    isSigningIn,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    sendPasswordReset,
    signOutUser,
    checkIsAdmin,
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
  } = useFirebase();

  // Admin verification & navigation state
  const [adminStatus, setAdminStatus] = useState<'checking' | 'authorized' | 'unauthorized'>(
    'checking'
  );
  const [activeTab, setActiveTab] = useState<AdminTabId>('dashboard');

  // Email + Password login / signup form state
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [isPasswordDisabled, setIsPasswordDisabled] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  // Non-admin account helpers
  const [uidCopied, setUidCopied] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [isResendingVerification, setIsResendingVerification] = useState(false);

  // Dashboard, Products & Ads data state
  const [snapshot, setSnapshot] = useState<AdminDashboardSnapshot | null>(null);
  const [ads, setAds] = useState<AdItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<AdStatusFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Ad create/edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<AdItem | null>(null);
  const [formState, setFormState] = useState<AdDraftPayload>(EMPTY_AD_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingForm, setIsSavingForm] = useState(false);
  const [previewImgError, setPreviewImgError] = useState(false);

  // Verify admin authorization whenever auth user changes
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setAdminStatus('unauthorized');
      return;
    }
    let cancelled = false;
    setAdminStatus('checking');
    checkIsAdmin(user)
      .then((allowed) => {
        if (!cancelled) {
          setAdminStatus(allowed ? 'authorized' : 'unauthorized');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAdminStatus('unauthorized');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, user, checkIsAdmin]);

  const refreshAdminData = useCallback(async () => {
    if (!user || adminStatus !== 'authorized') return;
    setIsLoadingData(true);
    setDataError(null);
    try {
      const [dash, adList, productList] = await Promise.all([
        loadAdminDashboardSnapshot(),
        loadAllAdsAdmin(),
        loadAllProductsAdmin(),
      ]);
      setSnapshot(dash);
      setAds(adList);
      setProducts(productList);
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('Missing or insufficient permissions')
          ? 'Firestore админ эрх хүрэхгүй байна. Дүрэм (firestore.rules) болон UID-аа шалгана уу.'
          : 'Админ өгөгдөл татахад алдаа гарлаа.';
      setDataError(msg);
    } finally {
      setIsLoadingData(false);
    }
  }, [user, adminStatus, loadAdminDashboardSnapshot, loadAllAdsAdmin, loadAllProductsAdmin]);

  useEffect(() => {
    if (adminStatus === 'authorized') {
      void refreshAdminData();
    }
  }, [adminStatus, refreshAdminData]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setAuthNotice(null);
    setIsPasswordDisabled(false);
    clearAuthError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLoginError('Имэйл болон нууц үгээ бүрэн оруулна уу.');
      return;
    }

    if (authMode === 'signup') {
      if (password.length < 6) {
        setLoginError('Нууц үг хамгийн багадаа 6 тэмдэгттэй байх ёстой.');
        return;
      }
      if (password !== confirmPassword) {
        setLoginError('Давтан оруулсан нууц үг таарахгүй байна.');
        return;
      }
      try {
        await signUpWithEmail(trimmedEmail, password, displayName);
        setPassword('');
        setConfirmPassword('');
      } catch (err) {
        const mapped = mapFirebaseAuthError(err);
        setIsPasswordDisabled(Boolean(mapped.isProviderDisabled));
        setLoginError(mapped.message);
      }
      return;
    }

    try {
      await signInWithEmail(trimmedEmail, password);
      setPassword('');
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setIsPasswordDisabled(Boolean(mapped.isProviderDisabled));
      setLoginError(mapped.message);
    }
  };

  const handlePasswordReset = async () => {
    setLoginError(null);
    setAuthNotice(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setLoginError('Нууц үг сэргээхийн тулд эхлээд имэйл хаягаа бичнэ үү.');
      return;
    }
    setIsResetting(true);
    try {
      await sendPasswordReset(trimmedEmail);
      setAuthNotice('Нууц үг сэргээх холбоосыг таны имэйл рүү илгээлээ.');
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setIsPasswordDisabled(Boolean(mapped.isProviderDisabled));
      setLoginError(mapped.message);
    } finally {
      setIsResetting(false);
    }
  };

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setUidCopied(true);
      setTimeout(() => setUidCopied(false), 2000);
    } catch {
      setUidCopied(false);
    }
  };

  const handleResendVerification = async () => {
    setVerificationNotice(null);
    setIsResendingVerification(true);
    try {
      await resendVerificationEmail();
      setVerificationNotice('Баталгаажуулах имэйл илгээлээ. Имэйлээ шалгаад дахин нэвтэрнэ үү.');
    } catch {
      setVerificationNotice('Имэйл илгээж чадсангүй. Түр хүлээгээд дахин оролдоно уу.');
    } finally {
      setIsResendingVerification(false);
    }
  };

  // Sort strictly by CTR (clicks / views %) descending, tie-break by clicks then views
  const sortedFilteredAds = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...ads]
      .filter((ad) => {
        if (statusFilter === 'active' && !ad.active) return false;
        if (statusFilter === 'inactive' && ad.active) return false;
        if (q) {
          return (
            ad.partner.toLowerCase().includes(q) ||
            ad.title.toLowerCase().includes(q) ||
            ad.levels.some((l) => l.toLowerCase().includes(q))
          );
        }
        return true;
      })
      .sort((a, b) => b.ctr - a.ctr || b.clicks - a.clicks || b.views - a.views);
  }, [ads, statusFilter, searchTerm]);

  const adTotals = useMemo(() => {
    let totalViews = 0;
    let totalClicks = 0;
    let activeCount = 0;
    for (const ad of ads) {
      totalViews += ad.views;
      totalClicks += ad.clicks;
      if (ad.active) activeCount += 1;
    }
    const overallCtr = totalViews > 0 ? (totalClicks / totalViews) * 100 : 0;
    return { totalViews, totalClicks, activeCount, overallCtr };
  }, [ads]);

  const openCreateModal = () => {
    setEditingAd(null);
    setFormState(EMPTY_AD_FORM);
    setFormError(null);
    setPreviewImgError(false);
    setIsFormOpen(true);
  };

  const openEditModal = (ad: AdItem) => {
    setEditingAd(ad);
    setFormState({
      partner: ad.partner,
      title: ad.title,
      imageUrl: ad.imageUrl,
      link: ad.link,
      levels: [...ad.levels],
      active: ad.active,
    });
    setFormError(null);
    setPreviewImgError(false);
    setIsFormOpen(true);
  };

  const toggleFormLevel = (lvl: InsightLevelName) => {
    setFormState((prev) => {
      const exists = prev.levels.includes(lvl);
      return {
        ...prev,
        levels: exists ? prev.levels.filter((item) => item !== lvl) : [...prev.levels, lvl],
      };
    });
  };

  const handleSaveAd = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const partner = formState.partner.trim();
    const title = formState.title.trim();
    const imageUrl = formState.imageUrl.trim();
    const link = formState.link.trim();

    if (!partner) {
      setFormError('Хамтрагчийн нэрийг оруулна уу.');
      return;
    }
    if (!title) {
      setFormError('Зарын гарчгийг оруулна уу.');
      return;
    }
    if (imageUrl && !isHttpUrl(imageUrl)) {
      setFormError('Зургийн URL нь https:// эсвэл http://-ээр эхэлсэн байх ёстой.');
      return;
    }
    if (link && !isHttpUrl(link)) {
      setFormError('Холбоос нь https:// эсвэл http://-ээр эхэлсэн байх ёстой.');
      return;
    }

    setIsSavingForm(true);
    try {
      const payload: AdDraftPayload = {
        partner,
        title,
        imageUrl,
        link,
        levels: formState.levels,
        active: formState.active,
      };
      if (editingAd) {
        await updateAdAdmin(editingAd.id, payload);
      } else {
        await createAdAdmin(payload);
      }
      setIsFormOpen(false);
      await refreshAdminData();
    } catch (err) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : 'Зар хадгалах үед алдаа гарлаа.'
      );
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleToggleActive = async (ad: AdItem) => {
    setTogglingId(ad.id);
    try {
      const nextActive = !ad.active;
      await setAdActiveAdmin(ad.id, nextActive);
      setAds((prev) =>
        prev.map((item) => (item.id === ad.id ? { ...item, active: nextActive } : item))
      );
    } catch {
      setDataError('Зарын төлөв шинэчлэхэд алдаа гарлаа.');
    } finally {
      setTogglingId(null);
    }
  };

  // 1. Auth loading gate
  if (!authReady || (user && adminStatus === 'checking')) {
    return (
      <div className="min-h-dvh bg-surface text-on-surface flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-on-surface-variant">
          <Loader2 className="w-6 h-6 animate-spin text-electric-cyan-text" aria-hidden="true" />
          <p className="text-sm font-medium">Хандах эрх шалгаж байна...</p>
        </div>
      </div>
    );
  }

  // 2. Not signed in -> Email + Password Sign In & Sign Up form (separate Admin site)
  if (!user) {
    return (
      <div className="min-h-dvh bg-surface neon-canvas-bg text-on-surface flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-2xl p-6 sm:p-7 shadow-xl space-y-5">
          <div className="space-y-1.5 text-center">
            <div className="w-11 h-11 rounded-xl bg-electric-cyan/15 border border-electric-cyan/40 text-electric-cyan-text flex items-center justify-center mx-auto mb-3">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-on-surface">
              Админ сайт
            </h1>
            <p className="text-xs text-on-surface-variant">
              Google эсвэл имэйл, нууц үгээр {authMode === 'signin' ? 'нэвтэрнэ' : 'бүртгүүлнэ'} үү
            </p>
          </div>

          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => {
              setLoginError(null);
              setAuthNotice(null);
              clearAuthError();
              void signInWithGoogle();
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-surface-container border border-outline-variant hover:border-electric-cyan text-on-surface text-sm font-semibold active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2.5"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>Google-ээр нэвтрэх</span>
          </button>

          <div className="flex items-center gap-3 text-[11px] text-on-surface-variant">
            <span className="h-px flex-1 bg-outline-variant/60" />
            <span>эсвэл</span>
            <span className="h-px flex-1 bg-outline-variant/60" />
          </div>

          {/* Sign In / Sign Up Switcher */}
          <div
            role="tablist"
            aria-label="Нэвтрэх эсвэл бүртгүүлэх"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-container border border-outline-variant/60"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'signin'}
              onClick={() => {
                setAuthMode('signin');
                setLoginError(null);
                setAuthNotice(null);
                setIsPasswordDisabled(false);
                clearAuthError();
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                authMode === 'signin'
                  ? 'bg-electric-cyan text-[#0f172a]'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Нэвтрэх
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'signup'}
              onClick={() => {
                setAuthMode('signup');
                setLoginError(null);
                setAuthNotice(null);
                setIsPasswordDisabled(false);
                clearAuthError();
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                authMode === 'signup'
                  ? 'bg-electric-cyan text-[#0f172a]'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Бүртгүүлэх
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {authMode === 'signup' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-display-name"
                  className="block text-xs font-semibold text-on-surface-variant"
                >
                  Нэр (сонголтоор)
                </label>
                <input
                  id="admin-display-name"
                  type="text"
                  maxLength={100}
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ж: Бат"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-electric-cyan"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="admin-email"
                className="block text-xs font-semibold text-on-surface-variant"
              >
                Имэйл хаяг
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-electric-cyan"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-semibold text-on-surface-variant"
                >
                  Нууц үг
                </label>
                {authMode === 'signin' && (
                  <button
                    type="button"
                    disabled={isResetting}
                    onClick={() => void handlePasswordReset()}
                    className="text-[11px] font-medium text-electric-cyan-text hover:underline cursor-pointer disabled:opacity-60"
                  >
                    {isResetting ? 'Илгээж байна...' : 'Нууц үг мартсан уу?'}
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Хамгийн багадаа 6 тэмдэгт"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-electric-cyan"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Нууц үг нуух' : 'Нууц үг харуулах'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {authMode === 'signup' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password-confirm"
                  className="block text-xs font-semibold text-on-surface-variant"
                >
                  Нууц үг давтах
                </label>
                <input
                  id="admin-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-electric-cyan"
                />
              </div>
            )}

            {authNotice && (
              <div
                role="status"
                className="rounded-xl bg-vivid-lime/12 border border-vivid-lime/45 px-3 py-2.5 text-xs text-vivid-lime-text leading-relaxed"
              >
                {authNotice}
              </div>
            )}

            {(loginError || authError) && (
              <div
                role="alert"
                className="rounded-xl bg-aqi-unhealthy/12 border border-hot-coral/45 px-3 py-2.5 text-xs text-neon-magenta-text space-y-1.5 leading-relaxed"
              >
                <p>{loginError ?? authError}</p>
                {isPasswordDisabled && (
                  <a
                    href={FIREBASE_AUTH_PROVIDERS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline text-electric-cyan-text"
                  >
                    <span>Firebase Sign-in method нээх</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isSigningIn}
              className="w-full py-2.5 px-4 rounded-xl bg-electric-cyan text-[#0f172a] text-sm font-bold hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {isSigningIn && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>
                {isSigningIn
                  ? authMode === 'signin'
                    ? 'Нэвтэрч байна...'
                    : 'Бүртгэж байна...'
                  : authMode === 'signin'
                    ? 'Нэвтрэх'
                    : 'Бүртгүүлэх'}
              </span>
            </button>
          </form>

          <div className="pt-2 border-t border-outline-variant/45 text-center">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant hover:text-electric-cyan-text cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Үндсэн сайт руу буцах</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Signed in as non-admin user -> show UID + email verification resend + sign out
  if (adminStatus !== 'authorized') {
    return (
      <div className="min-h-dvh bg-surface text-on-surface flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-2xl p-6 text-center space-y-4">
          <div className="w-11 h-11 rounded-xl bg-aqi-unhealthy/15 border border-hot-coral/45 text-neon-magenta-text flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-on-surface">Админ эрх хүлээгдэж байна</h1>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Одоо нэвтэрсэн <strong className="text-on-surface">{user.email ?? user.uid}</strong>{' '}
              хаяг админ эрхгүй байна.
            </p>
          </div>

          <div className="rounded-xl bg-surface-container border border-outline-variant/70 p-3 text-left space-y-1.5">
            <p className="text-[11px] font-semibold text-on-surface-variant">Таны Firebase UID</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-[11px] font-mono text-on-surface break-all bg-surface-container-lowest px-2 py-1.5 rounded-lg border border-outline-variant/60">
                {user.uid}
              </code>
              <button
                type="button"
                aria-label="UID хуулах"
                onClick={() => void handleCopyUid(user.uid)}
                className="shrink-0 p-2 rounded-lg border border-outline-variant bg-surface-container-low text-on-surface hover:border-electric-cyan cursor-pointer"
              >
                {uidCopied ? (
                  <Check className="w-3.5 h-3.5 text-vivid-lime-text" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {!user.emailVerified && user.email && (
            <div className="rounded-xl bg-electric-cyan/10 border border-electric-cyan/35 p-3 text-left space-y-2">
              <p className="text-[11px] text-on-surface-variant leading-relaxed">
                Таны имэйл баталгаажаагүй байна. Баталгаажуулсны дараа дахин нэвтэрнэ үү.
              </p>
              <button
                type="button"
                disabled={isResendingVerification}
                onClick={() => void handleResendVerification()}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-electric-cyan-text hover:underline cursor-pointer disabled:opacity-60"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isResendingVerification
                    ? 'Илгээж байна...'
                    : 'Баталгаажуулах имэйл дахин илгээх'}
                </span>
              </button>
              {verificationNotice && (
                <p className="text-[11px] text-on-surface leading-relaxed">{verificationNotice}</p>
              )}
            </div>
          )}

          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="w-full py-2.5 px-4 rounded-xl bg-electric-cyan text-[#0f172a] text-sm font-bold hover:opacity-90 cursor-pointer"
            >
              Гарах ба өөр хаягаар нэвтрэх
            </button>
            <button
              type="button"
              onClick={onExitAdmin}
              className="w-full py-2 px-4 rounded-xl border border-outline-variant text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              Үндсэн сайт руу буцах
            </button>
          </div>
        </div>
      </div>
    );
  }

  const aqiTier = snapshot?.avgAqi !== null && snapshot?.avgAqi !== undefined
    ? getAqiTier(snapshot.avgAqi)
    : null;

  const adminTabs: Array<{ id: AdminTabId; label: string; count?: number }> = [
    { id: 'dashboard', label: 'Хянах самбар' },
    { id: 'products', label: 'Бүтээгдэхүүн', count: products.length },
    { id: 'ads', label: 'Зарууд', count: ads.length },
  ];

  return (
    <div className="min-h-dvh bg-surface text-on-surface flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-surface-container-low/95 backdrop-blur-md border-b border-outline-variant/60">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container text-xs font-semibold text-on-surface-variant hover:text-on-surface whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Үндсэн сайт</span>
            </button>
            <span className="text-sm sm:text-base font-bold tracking-tight text-on-surface truncate">
              Улаанбаатар · Админ сайт
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline text-xs text-on-surface-variant truncate max-w-[200px]">
              {user.email ?? user.uid}
            </span>
            <button
              type="button"
              onClick={() => void refreshAdminData()}
              disabled={isLoadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container text-xs font-semibold text-on-surface hover:border-electric-cyan/55 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoadingData ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Шинэчлэх</span>
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hot-coral/40 bg-aqi-unhealthy/10 text-xs font-semibold text-neon-magenta-text hover:bg-aqi-unhealthy/20 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Гарах</span>
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pb-2.5 flex items-center gap-1.5 overflow-x-auto">
          {adminTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  isActive
                    ? 'bg-electric-cyan text-[#0f172a] border-electric-cyan'
                    : 'bg-surface-container border-outline-variant/60 text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {tab.id === 'products' && <Package className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className="tabular-nums opacity-75">({tab.count})</span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {dataError && (
          <div
            role="alert"
            className="rounded-xl bg-aqi-unhealthy/12 border border-hot-coral/45 px-4 py-3 text-xs text-neon-magenta-text flex items-center justify-between gap-3"
          >
            <span>{dataError}</span>
            <button
              type="button"
              onClick={() => void refreshAdminData()}
              className="px-2.5 py-1 rounded-lg border border-hot-coral/40 font-bold hover:opacity-90 shrink-0 cursor-pointer"
            >
              Дахин оролдох
            </button>
          </div>
        )}

        {/* 1. DASHBOARD */}
        {activeTab === 'dashboard' && (
        <section aria-labelledby="admin-dashboard-heading" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 id="admin-dashboard-heading" className="text-lg font-bold text-on-surface">
              Dashboard
            </h1>
            <span className="text-xs text-on-surface-variant tabular-nums">
              Нийт зар: {ads.length} · Идэвхтэй: {adTotals.activeCount} · Дундаж CTR:{' '}
              {adTotals.overallCtr.toFixed(2)}%
            </span>
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Odoogiin AQI */}
            <div className="rounded-xl bg-surface-container-low border border-outline-variant p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span>Одоогийн AQI</span>
                <Activity className="w-4 h-4 text-electric-cyan-text" aria-hidden="true" />
              </div>
              <p
                className={`text-3xl font-bold tabular-nums ${
                  aqiTier ? aqiTier.neonTextClass : 'text-on-surface'
                }`}
              >
                {snapshot?.avgAqi !== null && snapshot?.avgAqi !== undefined
                  ? snapshot.avgAqi
                  : '—'}
              </p>
              <p className="text-xs text-on-surface-variant tabular-nums">
                {snapshot?.stationCount ? `${snapshot.stationCount} станцын дундаж` : 'cache/latest'}
              </p>
            </div>

            {/* Level */}
            <div className="rounded-xl bg-surface-container-low border border-outline-variant p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span>Түвшин (Level)</span>
                <Layers className="w-4 h-4 text-glowing-amber-text" aria-hidden="true" />
              </div>
              <p className="text-xl font-bold text-on-surface leading-snug pt-1">
                {snapshot?.level ?? 'Мэдээлэлгүй'}
              </p>
              <p className="text-xs text-on-surface-variant">
                {aqiTier ? aqiTier.shortLabel : 'Хотын дундаж үнэлгээ'}
              </p>
            </div>

            {/* Last updated */}
            <div className="rounded-xl bg-surface-container-low border border-outline-variant p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span>Сүүлд шинэчилсэн цаг</span>
                <RefreshCw className="w-4 h-4 text-vivid-lime-text" aria-hidden="true" />
              </div>
              <p className="text-base font-bold text-on-surface tabular-nums pt-1">
                {formatUbDateTime(snapshot?.cacheUpdatedAtMs ?? null)}
              </p>
              <p className="text-xs text-on-surface-variant tabular-nums">
                {snapshot?.cacheUpdatedAtMs
                  ? `${formatRelativeAgo(snapshot.cacheUpdatedAtMs)} · УБ цаг`
                  : 'cache/latest хоосон'}
              </p>
            </div>

            {/* Readings count */}
            <div className="rounded-xl bg-surface-container-low border border-outline-variant p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span>Readings тоо</span>
                <Database className="w-4 h-4 text-deep-violet-text" aria-hidden="true" />
              </div>
              <p className="text-3xl font-bold text-on-surface tabular-nums">
                {snapshot ? snapshot.readingsCount.toLocaleString('en-US') : '—'}
              </p>
              <p className="text-xs text-on-surface-variant">
                Нийт бүртгэгдсэн түүх (readings)
              </p>
            </div>
          </div>

          {/* Latest AI Explanation Card */}
          <div className="rounded-xl bg-surface-container-low border border-outline-variant p-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/50">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-electric-cyan-text" aria-hidden="true" />
                <h2 className="text-sm font-bold text-on-surface">Сүүлийн AI тайлбар</h2>
              </div>
              {snapshot?.latestInsight && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant tabular-nums">
                  <span className="font-semibold text-on-surface">
                    {snapshot.latestInsight.station}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{snapshot.latestInsight.level}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatUbDateTime(snapshot.latestInsight.createdAtMs)}</span>
                </div>
              )}
            </div>

            {isLoadingData && !snapshot ? (
              <div className="space-y-2 py-1">
                <div className="h-3.5 w-3/4 rounded bg-surface-container-highest animate-pulse" />
                <div className="h-3.5 w-full rounded bg-surface-container-highest animate-pulse" />
              </div>
            ) : snapshot?.latestInsight ? (
              <p className="text-sm leading-relaxed text-on-surface">
                {snapshot.latestInsight.text}
              </p>
            ) : (
              <p className="text-xs text-on-surface-variant">
                Одоогоор хадгалагдсан AI тайлбар (insights) алга байна.
              </p>
            )}
          </div>
        </section>
        )}

        {/* 2. БҮТЭЭГДЭХҮҮН (Admin Only) */}
        {activeTab === 'products' && (
          <AdminProductsSection
            products={products}
            isLoading={isLoadingData}
            onCreateProduct={createProductAdmin}
            onUpdateProduct={updateProductAdmin}
            onSetProductActive={setProductActiveAdmin}
            onDeleteProduct={deleteProductAdmin}
            onChanged={refreshAdminData}
          />
        )}

        {/* 3. ЗАРУУД TABLE (Sorted by CTR) */}
        {activeTab === 'ads' && (
        <section aria-labelledby="admin-ads-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="admin-ads-heading" className="text-lg font-bold text-on-surface">
                Зарууд
              </h2>
              <p className="text-xs text-on-surface-variant flex items-center gap-1.5 mt-0.5">
                <TrendingUp className="w-3.5 h-3.5 text-electric-cyan-text" aria-hidden="true" />
                <span>CTR (clicks / views %) үзүүлэлтээр буурахаар эрэмбэлсэн · Устгахгүй, идэвхгүй болгоно</span>
              </p>
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-electric-cyan text-[#0f172a] text-xs font-bold hover:opacity-90 active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Зар нэмэх</span>
            </button>
          </div>

          {/* Search & Status Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search
                className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Хамтрагч эсвэл гарчгаар хайх..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-electric-cyan"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-surface-container rounded-xl border border-outline-variant/60">
              {(
                [
                  { id: 'all', label: 'Бүгд' },
                  { id: 'active', label: 'Идэвхтэй' },
                  { id: 'inactive', label: 'Идэвхгүй' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === item.id
                      ? 'bg-electric-cyan text-[#0f172a]'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Table */}
          <div className="rounded-xl bg-surface-container-low border border-outline-variant overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-container/60 text-[11px] font-semibold text-on-surface-variant">
                    <th className="py-3 px-4 whitespace-nowrap">Хамтрагч</th>
                    <th className="py-3 px-4 whitespace-nowrap">Гарчиг</th>
                    <th className="py-3 px-4 whitespace-nowrap">Levels</th>
                    <th className="py-3 px-4 whitespace-nowrap">Active</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Views</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Clicks</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">CTR (%)</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Үйлдэл</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/50 text-xs">
                  {isLoadingData && ads.length === 0 ? (
                    Array.from({ length: 3 }).map((_, idx) => (
                      <tr key={idx}>
                        <td colSpan={8} className="py-3.5 px-4">
                          <div className="h-4 w-full rounded bg-surface-container-highest animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : sortedFilteredAds.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 px-4 text-center space-y-3">
                        <p className="text-sm font-medium text-on-surface-variant">
                          {ads.length === 0
                            ? 'Одоогоор бүртгэгдсэн зар алга байна.'
                            : 'Хайлтад тохирох зар олдсонгүй.'}
                        </p>
                        {ads.length === 0 && (
                          <button
                            type="button"
                            onClick={openCreateModal}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-electric-cyan text-[#0f172a] text-xs font-bold cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Анхны зар нэмэх</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    sortedFilteredAds.map((ad) => (
                      <tr
                        key={ad.id}
                        className={`hover:bg-surface-container/50 transition-colors ${
                          ad.active ? '' : 'opacity-65'
                        }`}
                      >
                        <td className="py-3 px-4 font-semibold text-on-surface whitespace-nowrap">
                          {ad.partner}
                        </td>
                        <td className="py-3 px-4 max-w-[260px]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {ad.imageUrl && isHttpUrl(ad.imageUrl) ? (
                              <img
                                src={ad.imageUrl}
                                alt={ad.title}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-lg object-cover border border-outline-variant shrink-0 bg-surface-container"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-lg border border-outline-variant bg-surface-container flex items-center justify-center shrink-0 text-on-surface-variant">
                                <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-medium text-on-surface truncate">{ad.title}</p>
                              {ad.link && isHttpUrl(ad.link) && (
                                <a
                                  href={ad.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-electric-cyan-text hover:underline truncate max-w-[200px]"
                                >
                                  <span className="truncate">{ad.link}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                </a>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-on-surface-variant max-w-[210px]">
                          {ad.levels.length === 0 ? (
                            <span>Бүх түвшин</span>
                          ) : (
                            <span className="line-clamp-2">{ad.levels.join(' · ')}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={ad.active}
                            disabled={togglingId === ad.id}
                            onClick={() => void handleToggleActive(ad)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                              ad.active
                                ? 'bg-vivid-lime/15 border-vivid-lime/50 text-vivid-lime-text'
                                : 'bg-surface-container border-outline-variant text-on-surface-variant'
                            }`}
                          >
                            <span>{ad.active ? 'Идэвхтэй' : 'Идэвхгүй'}</span>
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-on-surface whitespace-nowrap">
                          {ad.views.toLocaleString('en-US')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-on-surface whitespace-nowrap">
                          {ad.clicks.toLocaleString('en-US')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-electric-cyan-text whitespace-nowrap">
                          {ad.ctr.toFixed(2)}%
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(ad)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container text-[11px] font-semibold text-on-surface hover:border-electric-cyan/60 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" aria-hidden="true" />
                              <span>Засах</span>
                            </button>
                            <button
                              type="button"
                              disabled={togglingId === ad.id}
                              onClick={() => void handleToggleActive(ad)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                                ad.active
                                  ? 'border-hot-coral/40 bg-aqi-unhealthy/10 text-neon-magenta-text hover:bg-aqi-unhealthy/20'
                                  : 'border-vivid-lime/45 bg-vivid-lime/12 text-vivid-lime-text hover:bg-vivid-lime/20'
                              }`}
                            >
                              {ad.active ? 'Идэвхгүй болгох' : 'Идэвхжүүлэх'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
        )}
      </main>

      {/* 3. Зар нэмэх / засах Modal */}
      {isFormOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ad-form-modal-title"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-lg rounded-2xl bg-surface-container-low border border-outline-variant shadow-2xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/60">
              <h2 id="ad-form-modal-title" className="text-base font-bold text-on-surface">
                {editingAd ? 'Зар засах' : 'Шинэ зар нэмэх'}
              </h2>
              <button
                type="button"
                aria-label="Цонх хаах"
                onClick={() => setIsFormOpen(false)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveAd} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label
                    htmlFor="ad-partner"
                    className="block text-xs font-semibold text-on-surface-variant"
                  >
                    Хамтрагч (partner) *
                  </label>
                  <input
                    id="ad-partner"
                    type="text"
                    required
                    maxLength={120}
                    value={formState.partner}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, partner: e.target.value }))
                    }
                    placeholder="Ж: Агаар Шүүгч ХХК"
                    className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-electric-cyan"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="ad-title"
                    className="block text-xs font-semibold text-on-surface-variant"
                  >
                    Гарчиг (title) *
                  </label>
                  <input
                    id="ad-title"
                    type="text"
                    required
                    maxLength={140}
                    value={formState.title}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="Ж: HEPA агаар цэвэршүүлэгч -20%"
                    className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-electric-cyan"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="ad-image-url"
                  className="block text-xs font-semibold text-on-surface-variant"
                >
                  Зургийн URL (image URL)
                </label>
                <input
                  id="ad-image-url"
                  type="url"
                  maxLength={500}
                  value={formState.imageUrl}
                  onChange={(e) => {
                    setPreviewImgError(false);
                    setFormState((prev) => ({ ...prev, imageUrl: e.target.value }));
                  }}
                  placeholder="https://example.com/banner.jpg"
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-electric-cyan"
                />
                {formState.imageUrl.trim() && isHttpUrl(formState.imageUrl) && !previewImgError && (
                  <div className="mt-2 rounded-xl border border-outline-variant overflow-hidden bg-surface-container max-h-28 flex items-center justify-center">
                    <img
                      src={formState.imageUrl.trim()}
                      alt="Урьдчилсан зураг"
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewImgError(true)}
                      className="max-h-28 w-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="ad-link"
                  className="block text-xs font-semibold text-on-surface-variant"
                >
                  Холбоос (link)
                </label>
                <input
                  id="ad-link"
                  type="url"
                  maxLength={500}
                  value={formState.link}
                  onChange={(e) => setFormState((prev) => ({ ...prev, link: e.target.value }))}
                  placeholder="https://example.com/promo"
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-electric-cyan"
                />
              </div>

              {/* Levels checkboxes */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-on-surface-variant">
                  Харагдах AQI түвшин (levels)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {AQI_LEVEL_OPTIONS.map((opt) => {
                    const checked = formState.levels.includes(opt.value);
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-electric-cyan/12 border-electric-cyan/60 text-on-surface font-semibold'
                            : 'bg-surface-container border-outline-variant/70 text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleFormLevel(opt.value)}
                            className="accent-[#00e5ff] w-4 h-4 rounded cursor-pointer"
                          />
                          <span className="truncate">{opt.value}</span>
                        </span>
                        <span className="text-[11px] tabular-nums opacity-75 shrink-0">
                          {opt.range}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <p className="text-[11px] text-on-surface-variant">
                  Аль ч түвшин сонгохгүй бол бүх AQI түвшинд харагдана.
                </p>
              </div>

              {/* Active toggle */}
              <div className="flex items-center justify-between px-3.5 py-3 rounded-xl bg-surface-container border border-outline-variant/70">
                <div>
                  <p className="text-xs font-semibold text-on-surface">Идэвхтэй эсэх (active)</p>
                  <p className="text-[11px] text-on-surface-variant">
                    Зар устгах боломжгүй — зөвхөн идэвхгүй болгож нууна.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={formState.active}
                  onClick={() =>
                    setFormState((prev) => ({ ...prev, active: !prev.active }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    formState.active
                      ? 'bg-vivid-lime border-vivid-lime'
                      : 'bg-surface-container-highest border-outline-variant'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-[#0f172a] transition-transform ${
                      formState.active ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Read-only Views & Clicks notice when editing (cannot edit manually) */}
              {editingAd && (
                <div className="rounded-xl bg-surface-container border border-outline-variant/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-4 tabular-nums">
                    <span className="inline-flex items-center gap-1 text-on-surface-variant">
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      Үзэлт: <strong className="text-on-surface">{editingAd.views}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 text-on-surface-variant">
                      <MousePointerClick className="w-3.5 h-3.5" aria-hidden="true" />
                      Даралт: <strong className="text-on-surface">{editingAd.clicks}</strong>
                    </span>
                    <span className="font-bold text-electric-cyan-text">
                      CTR: {editingAd.ctr.toFixed(2)}%
                    </span>
                  </div>
                  <span className="text-[11px] text-on-surface-variant">
                    Гараар засах боломжгүй
                  </span>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl bg-aqi-unhealthy/12 border border-hot-coral/45 px-3 py-2 text-xs text-neon-magenta-text"
                >
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-outline-variant/50">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 rounded-xl border border-outline-variant text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  Болих
                </button>
                <button
                  type="submit"
                  disabled={isSavingForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-electric-cyan text-[#0f172a] text-xs font-bold hover:opacity-90 cursor-pointer disabled:opacity-60"
                >
                  {isSavingForm ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{editingAd ? 'Хадгалах' : 'Нэмэх'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
