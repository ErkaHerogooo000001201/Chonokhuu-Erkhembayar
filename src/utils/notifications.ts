import { getUlaanbaatarTimeStamp } from './time';

export type BrowserNotificationStatus = 'granted' | 'denied' | 'default' | 'unsupported';

export type NotificationSeverity = 'danger' | 'warning' | 'info';

export interface AppNotificationItem {
  id: string;
  title: string;
  body: string;
  severity: NotificationSeverity;
  stationId?: string;
  aqi?: number;
  createdAt: string;
  deliveredViaBrowser: boolean;
  read: boolean;
}

const HISTORY_STORAGE_KEY = 'ub_air_notification_history_v1';
const MAX_HISTORY_ITEMS = 15;

export function getNotificationPermissionStatus(): BrowserNotificationStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const perm = window.Notification.permission;
    if (perm === 'granted' || perm === 'denied' || perm === 'default') {
      return perm;
    }
  } catch {
    return 'unsupported';
  }
  return 'unsupported';
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await window.Notification.requestPermission();
    if (result === 'granted' || result === 'denied' || result === 'default') {
      return result;
    }
    return getNotificationPermissionStatus();
  } catch {
    return getNotificationPermissionStatus();
  }
}

export function dispatchBrowserNotification(
  title: string,
  body: string,
  tag?: string
): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  try {
    if (window.Notification.permission !== 'granted') {
      return false;
    }
    const notification = new window.Notification(title, {
      body,
      tag: tag ?? `ub-air-${Date.now()}`,
      requireInteraction: false,
    });
    notification.onclick = () => {
      try {
        window.focus();
        notification.close();
      } catch {
        // ignore
      }
    };
    return true;
  } catch {
    return false;
  }
}

export function playNotificationChime(severity: NotificationSeverity = 'info'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    const baseFreq = severity === 'danger' ? 740 : severity === 'warning' ? 620 : 540;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Ignore autoplay / audio context restrictions
  }
}

export function formatNotificationTime(date = new Date()): string {
  return getUlaanbaatarTimeStamp(date);
}

export function loadNotificationHistory(): AppNotificationItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is AppNotificationItem =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          typeof item.body === 'string'
      )
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function saveNotificationHistory(items: AppNotificationItem[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // ignore storage errors
  }
}
