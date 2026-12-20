import { useEffect, useState } from 'react';
import { Download, PlusSquare, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function detectIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isWebKit = /webkit/.test(ua) && !/crios|fxios|edgios|opios/.test(ua);
  return isIos && isWebKit;
}

export function InstallPwaButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isStandaloneMode());
  const [isIosSafari, setIsIosSafari] = useState<boolean>(() => detectIosSafari());
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    setIsInstalled(isStandaloneMode());
    setIsIosSafari(detectIosSafari());

    const mq = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => {
      if (isStandaloneMode()) {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowIosGuide(false);
    };

    mq.addEventListener('change', handleDisplayChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mq.removeEventListener('change', handleDisplayChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (isInstalled) return null;
  if (!deferredPrompt && !isIosSafari) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
      return;
    }
    if (isIosSafari) {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Апп суулгах"
        title="Апп суулгах"
        className="flex items-center gap-1.5 h-9 px-2 sm:px-2.5 rounded-lg border border-outline-variant/75 bg-surface-container/70 text-on-surface hover:border-electric-cyan/60 hover:text-electric-cyan-text text-xs font-semibold active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="hidden lg:inline">Апп суулгах</span>
      </button>

      {showIosGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-surface-container-low border border-outline-variant p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icon-512.png"
                  alt="Агаар"
                  className="w-9 h-9 rounded-xl border border-outline-variant/60 shrink-0"
                />
                <div>
                  <h2 id="ios-install-title" className="text-sm font-bold text-on-surface">
                    Апп суулгах (iPhone)
                  </h2>
                  <p className="text-[11px] text-on-surface-variant">Safari · 2 алхам</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Хаах"
                onClick={() => setShowIosGuide(false)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <ol className="space-y-3 text-xs text-on-surface">
              <li className="flex items-center gap-3 p-2.5 rounded-xl bg-surface-container border border-outline-variant/50">
                <div className="w-9 h-9 rounded-lg bg-electric-cyan/15 border border-electric-cyan/40 text-electric-cyan-text flex items-center justify-center shrink-0">
                  <Share className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-bold">1. Share товч дар</p>
                  <p className="text-[11px] text-on-surface-variant">
                    Safari доод цэс дэх хуваалцах дүрс
                  </p>
                </div>
              </li>

              <li className="flex items-center gap-3 p-2.5 rounded-xl bg-surface-container border border-outline-variant/50">
                <div className="w-9 h-9 rounded-lg bg-vivid-lime/15 border border-vivid-lime/40 text-vivid-lime-text flex items-center justify-center shrink-0">
                  <PlusSquare className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-bold">2. Add to Home Screen</p>
                  <p className="text-[11px] text-on-surface-variant">
                    Дэлгэцэнд нэмээд &quot;Add&quot; дарна уу
                  </p>
                </div>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="w-full py-2 px-4 rounded-xl bg-electric-cyan text-[#0f172a] text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              Ойлголоо
            </button>
          </div>
        </div>
      )}
    </>
  );
}
