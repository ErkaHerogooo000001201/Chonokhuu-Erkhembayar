import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, ExternalLink, Loader2, UserRound, Wind } from 'lucide-react';
import ubSkylineImg from '../assets/images/ub_login_skyline_1797649966183.jpg';
import { useFirebase } from '../contexts/FirebaseContext';
import { getAqiTier, type Station } from '../data/airQuality';

interface LoginViewProps {
  previewStation?: Station;
  onContinueAsVisitor: () => void;
}

const FIREBASE_AUTH_PROVIDERS_URL =
  'https://console.firebase.google.com/project/arboreal-advice-bxtlg/authentication/providers';
const FIREBASE_AUTH_SETTINGS_URL =
  'https://console.firebase.google.com/project/arboreal-advice-bxtlg/authentication/settings';

function shouldShowFirebaseAuthLink(message: string): 'providers' | 'settings' | null {
  if (message.includes('auth/unauthorized-domain')) return 'settings';
  if (
    message.includes('auth/operation-not-allowed') ||
    message.includes('auth/configuration-not-found') ||
    message.includes('auth/internal-error')
  ) {
    return 'providers';
  }
  return null;
}

function mapLoginError(error: unknown): { message: string; isProviderDisabled?: boolean } {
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
        'Firebase дээр Email/Password нэвтрэлт идэвхгүй байна. Дээрх "Google-ээр нэвтрэх" эсвэл "Зочноор үргэлжлүүлэх" сонголтыг ашиглана уу.',
    };
  }
  if (
    raw.includes('auth/invalid-credential') ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/user-not-found')
  ) {
    return { message: 'Имэйл эсвэл нууц үг буруу байна.' };
  }
  if (raw.includes('auth/invalid-email')) {
    return { message: 'Имэйл хаягийн хэлбэр буруу байна.' };
  }
  if (raw.includes('auth/too-many-requests')) {
    return { message: 'Хэт олон оролдлого хийлээ. Түр хүлээгээд дахин оролдоно уу.' };
  }
  if (raw.includes('auth/network-request-failed')) {
    return { message: 'Сүлжээний алдаа гарлаа. Интернэт холболтоо шалгана уу.' };
  }
  if (raw.includes('auth/unauthorized-domain')) {
    const host =
      typeof window !== 'undefined' && window.location?.hostname ? ` (${window.location.hostname})` : '';
    return {
      isProviderDisabled: true,
      message: `Энэ домэйн${host} Firebase Authentication → Settings → Authorized domains жагсаалтад бүртгэгдээгүй байна (${code || 'auth/unauthorized-domain'}).`,
    };
  }
  if (raw.includes('auth/configuration-not-found')) {
    return {
      isProviderDisabled: true,
      message: `Firebase Authentication тохиргоо олдсонгүй (${code || 'auth/configuration-not-found'}).`,
    };
  }
  if (raw.includes('auth/account-exists-with-different-credential')) {
    return {
      message: 'Энэ имэйл өөр нэвтрэх аргаар бүртгэгдсэн байна. Google-ээр нэвтэрч үзнэ үү.',
    };
  }
  return {
    message: code
      ? `Нэвтэрч чадсангүй (${code}). Google-ээр нэвтрэх эсвэл зочноор үргэлжлүүлнэ үү.`
      : 'Нэвтэрч чадсангүй. Google-ээр нэвтрэх эсвэл зочноор үргэлжлүүлнэ үү.',
  };
}

export function LoginView({ previewStation, onContinueAsVisitor }: LoginViewProps) {
  const { signInWithGoogle, signInWithEmail, isSigningIn, authError, clearAuthError } =
    useFirebase();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isPasswordDisabled, setIsPasswordDisabled] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const tier = previewStation ? getAqiTier(previewStation.aqi) : null;

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    setIsPasswordDisabled(false);
    clearAuthError();
    await signInWithGoogle();
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setIsPasswordDisabled(false);
    clearAuthError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLocalError('Имэйл болон нууц үгээ оруулна уу.');
      return;
    }

    try {
      await signInWithEmail(trimmedEmail, password);
      setPassword('');
    } catch (err) {
      const mapped = mapLoginError(err);
      setIsPasswordDisabled(Boolean(mapped.isProviderDisabled));
      setLocalError(mapped.message);
    }
  };

  const googleAuthLink = authError ? shouldShowFirebaseAuthLink(authError) : null;

  return (
    <div className="min-h-dvh w-full bg-surface text-on-surface grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Visual Hero Panel: compact top banner on mobile (390x884), full-height left split on desktop */}
      <section className="relative lg:col-span-7 min-h-[210px] sm:min-h-[240px] lg:min-h-dvh overflow-hidden bg-gradient-to-br from-[#0b1f33] via-[#102e47] to-[#0a131f] flex flex-col justify-between p-5 sm:p-8 lg:p-12">
        {!imgFailed && (
          <img
            src={ubSkylineImg}
            alt="Улаанбаатар хотын өвлийн үдшийн үзэмж, Богд хан уул болон Туул гол"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/30"
        />

        {/* Brand mark */}
        <div className="relative z-10 flex items-center gap-2.5 text-white">
          <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shrink-0">
            <Wind className="w-5 h-5 text-[#7df4ff]" aria-hidden="true" />
          </div>
          <span className="text-base font-bold tracking-tight whitespace-nowrap">
            Улаанбаатар
          </span>
        </div>

        {/* Bottom editorial caption & live quiet metadata */}
        <div className="relative z-10 max-w-lg text-white space-y-2 mt-6">
          <h1
            className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Агаарын чанар ба цаг агаар, бодит цагт
          </h1>
          <p className="hidden sm:block text-sm text-white/80 leading-relaxed">
            Улаанбаатарын 9 дүүрэг, 23 байршлын агаарын бохирдол, ЦУОШГ болон нисэхийн метео
            станцын албан ёсны мэдээ, эрүүл мэндийн хувийн зөвлөгөө.
          </p>
          {previewStation && tier && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-white/90 pt-1 tabular-nums">
              <span>{previewStation.name}</span>
              <span aria-hidden="true" className="text-white/50">
                ·
              </span>
              <span>
                AQI {previewStation.aqi} ({tier.shortLabel})
              </span>
              <span aria-hidden="true" className="text-white/50">
                ·
              </span>
              <span>{previewStation.temp}°C</span>
              <span aria-hidden="true" className="text-white/50">
                ·
              </span>
              <span>Салхи {previewStation.wind} м/с</span>
            </div>
          )}
        </div>
      </section>

      {/* Right / Mobile Main Login Form Panel */}
      <main className="lg:col-span-5 flex items-center justify-center px-5 py-6 sm:px-8 lg:px-12 bg-surface">
        <div className="w-full max-w-[380px] space-y-5">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight text-on-surface">Нэвтрэх</h2>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Тохиргоо болон хадгалсан станцуудаа синк хийх, эсвэл зочноор шууд орно уу.
            </p>
          </div>

          {/* Primary working authentication: Google Sign-In */}
          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => void handleGoogleSignIn()}
            className="w-full min-h-[48px] py-2.5 px-4 rounded-xl bg-surface-container-lowest border border-outline-variant hover:border-electric-cyan/70 text-sm font-semibold text-on-surface active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2.5 shadow-sm"
          >
            {isSigningIn ? (
              <Loader2 className="w-4 h-4 animate-spin text-electric-cyan-text" aria-hidden="true" />
            ) : (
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
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            )}
            <span>Google-ээр нэвтрэх</span>
          </button>

          {authError && (
            <div
              role="alert"
              className="rounded-xl bg-aqi-unhealthy/10 border border-hot-coral/40 px-3 py-2.5 text-xs text-neon-magenta-text leading-relaxed space-y-1.5"
            >
              <p>{authError}</p>
              {googleAuthLink && (
                <a
                  href={
                    googleAuthLink === 'settings'
                      ? FIREBASE_AUTH_SETTINGS_URL
                      : FIREBASE_AUTH_PROVIDERS_URL
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline text-electric-cyan-text"
                >
                  <span>
                    {googleAuthLink === 'settings'
                      ? 'Firebase Authorized domains нээх'
                      : 'Firebase Sign-in method нээх'}
                  </span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          <div className="flex items-center gap-3 text-xs text-on-surface-variant">
            <span className="flex-1 h-px bg-outline-variant/60" />
            <span>эсвэл имэйлээр</span>
            <span className="flex-1 h-px bg-outline-variant/60" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-on-surface-variant"
              >
                Имэйл хаяг
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-electric-cyan"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-on-surface-variant"
              >
                Нууц үг
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-electric-cyan"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Нууц үг нуух' : 'Нууц үг харуулах'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {localError && (
              <div
                role="alert"
                className="rounded-xl bg-aqi-unhealthy/10 border border-hot-coral/40 px-3 py-2.5 text-xs text-neon-magenta-text leading-relaxed space-y-1"
              >
                <p>{localError}</p>
                {isPasswordDisabled && (
                  <a
                    href={
                      localError.includes('auth/unauthorized-domain')
                        ? FIREBASE_AUTH_SETTINGS_URL
                        : FIREBASE_AUTH_PROVIDERS_URL
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline text-electric-cyan-text"
                  >
                    <span>
                      {localError.includes('auth/unauthorized-domain')
                        ? 'Firebase Authorized domains нээх'
                        : 'Firebase Sign-in method нээх'}
                    </span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isSigningIn}
              className="w-full min-h-[48px] py-2.5 px-4 rounded-xl bg-electric-cyan text-[#0f172a] text-sm font-bold hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {isSigningIn && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{isSigningIn ? 'Нэвтэрч байна...' : 'Нэвтрэх'}</span>
            </button>
          </form>

          {/* Visitor Choice — Immediate entry without login */}
          <div className="pt-4 border-t border-outline-variant/50 space-y-2.5">
            <button
              type="button"
              onClick={onContinueAsVisitor}
              className="w-full min-h-[48px] py-2.5 px-4 rounded-xl border border-outline-variant bg-surface-container-low hover:bg-surface-container hover:border-electric-cyan/50 text-sm font-semibold text-on-surface active:scale-[0.99] transition-all cursor-pointer flex items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-2">
                <UserRound className="w-4 h-4 text-electric-cyan-text" aria-hidden="true" />
                <span>Зочноор үргэлжлүүлэх</span>
              </span>
              <ArrowRight className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
            </button>
            <p className="text-center text-xs text-on-surface-variant">
              Бүртгүүлэх шаардлагагүй · Бүх станц, газрын зураг, цаг агаарыг шууд үзнэ
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
