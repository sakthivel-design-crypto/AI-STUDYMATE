import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'studymate_pwa_banner_dismissed_v1';

/**
 * Module-level capture: `beforeinstallprompt` often fires BEFORE React
 * mounts (or while the user is on the landing page), so a per-component
 * listener misses it and the Install button does nothing. We capture the
 * event once, as soon as this module loads, and share it with every hook
 * instance (landing, banner, profile settings).
 */
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedFlag = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    installedFlag = true;
    deferredPrompt = null;
    emit();
  });
}

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable' | 'installed';

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const fn = () => setTick((t) => t + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true);
  const isInstalled = installedFlag || isStandalone;

  const install = async (): Promise<InstallOutcome> => {
    if (isInstalled) return 'installed';
    if (!deferredPrompt) return 'unavailable';
    const promptEvent = deferredPrompt;
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        installedFlag = true;
        deferredPrompt = null;
        emit();
        return 'accepted';
      }
      deferredPrompt = null;
      emit();
      return 'dismissed';
    } catch {
      deferredPrompt = null;
      emit();
      return 'unavailable';
    }
  };

  const dismissBanner = () => {
    setIsDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, 'true');
    } catch {
      // ignore storage failure
    }
  };

  const resetBannerDismiss = () => {
    setIsDismissed(false);
    try {
      localStorage.removeItem(DISMISS_KEY);
    } catch {
      // ignore storage failure
    }
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    isDismissed,
    install,
    dismissBanner,
    resetBannerDismiss,
  };
}
