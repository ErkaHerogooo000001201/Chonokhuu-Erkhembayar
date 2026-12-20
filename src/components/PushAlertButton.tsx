import { useEffect, useRef, useState } from 'react';
import { BellOff, BellRing, Check, Copy, Loader2 } from 'lucide-react';
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { app, db, handleFirestoreError, OperationType } from '../firebase';

const FCM_TOKEN_STORAGE_KEY = 'ub_air_fcm_token_v1';

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

async function sha256Hex(text: string): Promise<string> {
  const encoded = new TextEncoder().encode(text);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getConfiguredFcmVapidKey(): string | undefined {
  const raw = String(import.meta.env.VITE_FCM_VAPID_KEY || '').trim();
  if (!raw || raw.includes('<') || raw.includes('>')) {
    return undefined;
  }
  return raw;
}

export function PushAlertButton() {
  const [activeToken, setActiveToken] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(FCM_TOKEN_STORAGE_KEY);
      return saved && saved.trim() ? saved.trim() : null;
    } catch {
      return null;
    }
  });
  const [isBusy, setIsBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<'info' | 'success' | 'error'>('info');
  const [showTokenTextarea, setShowTokenTextarea] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isSubscribed = Boolean(activeToken);

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (window.Notification.permission === 'denied' && activeToken) {
      setActiveToken(null);
      setShowTokenTextarea(false);
      try {
        localStorage.removeItem(FCM_TOKEN_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    }
  }, [activeToken]);

  const handleTogglePush = async () => {
    setStatusMessage(null);
    setStatusTone('info');
    setIsCopied(false);

    // 1. iPhone must be installed to Home Screen (standalone) for Web Push
    if (isIosDevice() && !isStandaloneMode()) {
      setStatusMessage('Эхлээд апп-аа нүүрэндээ нэм');
      setStatusTone('error');
      return;
    }

    // 2. Firebase Cloud Messaging support check
    const supported = await isSupported().catch(() => false);
    if (
      !supported ||
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator)
    ) {
      setStatusMessage('Энэ төхөөрөмж мэдэгдэл дэмжихгүй');
      setStatusTone('error');
      return;
    }

    setIsBusy(true);
    try {
      const messaging = getMessaging(app);

      // Unsubscribe flow: deleteToken + remove from Firestore pushTokens
      if (activeToken) {
        const tokenHash = await sha256Hex(activeToken);
        try {
          await deleteToken(messaging);
        } catch {
          // Continue removing Firestore record even if browser token was already revoked
        }
        try {
          await deleteDoc(doc(db, 'pushTokens', tokenHash));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `pushTokens/${tokenHash}`);
        }
        try {
          localStorage.removeItem(FCM_TOKEN_STORAGE_KEY);
        } catch {
          // ignore storage errors
        }
        setActiveToken(null);
        setShowTokenTextarea(false);
        setStatusMessage('Мэдэгдэл унтраалаа.');
        setStatusTone('info');
        return;
      }

      // Subscribe flow — request permission directly inside click handler
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setStatusMessage('Мэдэгдлийн зөвшөөрөл өгөөгүй байна.');
        setStatusTone('error');
        return;
      }

      // Reuse existing /sw.js registration (do not create firebase-messaging-sw.js)
      const existingReg =
        (await navigator.serviceWorker.getRegistration('/sw.js')) ||
        (await navigator.serviceWorker.getRegistration());
      const swReg = existingReg || (await navigator.serviceWorker.register('/sw.js'));
      const readyReg = await navigator.serviceWorker.ready;
      const registration = swReg || readyReg;

      const vapidKey = getConfiguredFcmVapidKey();
      const token = await getToken(
        messaging,
        vapidKey
          ? { vapidKey, serviceWorkerRegistration: registration }
          : { serviceWorkerRegistration: registration }
      );

      if (!token || token.length < 10 || token.length > 4096) {
        setStatusMessage('Мэдэгдлийн token үүсгэж чадсангүй.');
        setStatusTone('error');
        return;
      }

      const tokenHash = await sha256Hex(token);
      const tokenRef = doc(db, 'pushTokens', tokenHash);

      // Remove existing document first so re-subscribing stays a strict Firestore create
      try {
        await deleteDoc(tokenRef);
      } catch {
        // Proceed to create
      }

      try {
        await setDoc(tokenRef, {
          token,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `pushTokens/${tokenHash}`);
      }

      try {
        localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token);
      } catch {
        // ignore storage errors
      }

      setActiveToken(token);
      setStatusTone('success');
      setStatusMessage('Push мэдэгдэл амжилттай идэвхжлээ.');
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Мэдэгдэл идэвхжүүлэхэд алдаа гарлаа.';
      setStatusMessage(msg);
      setStatusTone('error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyToken = async () => {
    if (!activeToken) return;
    setShowTokenTextarea(true);
    let copiedOk = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(activeToken);
        copiedOk = true;
      }
    } catch {
      copiedOk = false;
    }

    if (!copiedOk && textareaRef.current) {
      try {
        textareaRef.current.focus();
        textareaRef.current.select();
        copiedOk = document.execCommand('copy');
      } catch {
        copiedOk = false;
      }
    }

    setIsCopied(copiedOk);
    if (copiedOk) {
      window.setTimeout(() => setIsCopied(false), 2500);
    }
  };

  const toneClass =
    statusTone === 'error'
      ? 'text-hot-coral-text'
      : statusTone === 'success'
        ? 'text-vivid-lime-text'
        : 'text-on-surface-variant';

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        disabled={isBusy}
        onClick={() => void handleTogglePush()}
        className={`w-full py-2.5 px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60 border ${
          isSubscribed
            ? 'bg-vivid-lime/15 border-vivid-lime/55 text-vivid-lime-text hover:bg-vivid-lime/25'
            : 'bg-electric-cyan text-[#0f172a] border-electric-cyan hover:opacity-90'
        }`}
      >
        {isBusy ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
        ) : isSubscribed ? (
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>{isSubscribed ? 'Мэдэгдэл асаалттай ✓' : 'Мэдэгдэл авах'}</span>
        {isSubscribed && !isBusy && (
          <BellOff className="w-3.5 h-3.5 opacity-70 ml-0.5 shrink-0" aria-hidden="true" />
        )}
      </button>

      {isSubscribed && activeToken && (
        <div className="flex flex-col gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => void handleCopyToken()}
            className="self-start px-2.5 py-1 rounded-lg border border-outline-variant/70 bg-surface-container-lowest text-[11px] font-semibold text-on-surface-variant hover:text-electric-cyan-text hover:border-electric-cyan/50 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {isCopied ? (
              <Check className="w-3 h-3 text-vivid-lime-text shrink-0" aria-hidden="true" />
            ) : (
              <Copy className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
            <span>{isCopied ? 'Token хуулагдлаа' : 'Token хуулах'}</span>
          </button>

          {showTokenTextarea && (
            <textarea
              ref={textareaRef}
              readOnly
              value={activeToken}
              rows={3}
              aria-label="FCM Token"
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-2.5 py-2 text-[11px] font-mono text-on-surface break-all resize-none focus:outline-none focus:border-electric-cyan"
            />
          )}
        </div>
      )}

      {statusMessage && (
        <p role="status" className={`text-[11px] leading-snug px-0.5 ${toneClass}`}>
          {statusMessage}
        </p>
      )}
    </div>
  );
}
