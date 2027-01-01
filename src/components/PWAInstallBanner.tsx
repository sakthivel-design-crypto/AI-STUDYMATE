import React, { useEffect, useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';


export const InstallGuideModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { isIOS, isAndroid, isInstalled } = usePWAInstall();
  if (!open) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Install AI StudyMate" className="fixed inset-0 z-[96] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="card-theme max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">Install AI StudyMate</h2>
          <button type="button" onClick={onClose} aria-label="Close install guide" className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {isInstalled ? (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">AI StudyMate is already installed on this device. Open it from your home screen.</p>
        ) : isIOS ? (
          <ol className="mt-3 space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
            <li>Open this site in <strong>Safari</strong>.</li>
            <li>Tap the <strong>Share</strong> button in the toolbar.</li>
            <li>Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
          </ol>
        ) : isAndroid ? (
          <ol className="mt-3 space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
            <li>Open this site in <strong>Chrome</strong> on your phone.</li>
            <li>Tap the <strong>⋮ menu</strong> at the top-right.</li>
            <li>Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>).</li>
            <li>Tap <strong>Install</strong> — StudyMate appears on your home screen like an app, full-screen, no browser bar.</li>
          </ol>
        ) : (
          <ol className="mt-3 space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
            <li>In <strong>Chrome/Edge</strong>, click the <strong>install icon</strong> in the address bar, or open the browser menu.</li>
            <li>Choose <strong>Install AI StudyMate</strong> / <strong>Apps → Install this site as an app</strong>.</li>
            <li>Confirm <strong>Install</strong>.</li>
          </ol>
        )}
        <p className="mt-4 rounded-2xl bg-[color:var(--accent-soft)] px-4 py-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
          Note: installing adds the app to your home screen directly — there is no separate APK file to download from the browser. It opens full-screen with its own icon, just like a Play Store app.
        </p>
        <button type="button" onClick={onClose} className="mt-5 w-full min-h-[44px] rounded-xl btn-theme text-white text-sm font-semibold cursor-pointer">Got it</button>
      </div>
    </div>
  );
};

export const PWAInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isDismissed, install, dismissBanner } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [dwellReady, setDwellReady] = useState(false);

  // Subtle dwell before showing banner so it feels calm and intentional
  useEffect(() => {
    const timer = window.setTimeout(() => setDwellReady(true), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  if (isInstalled || isDismissed || !dwellReady || (!isInstallable && !isIOS && !isAndroid)) {
    return null;
  }

  const handleInstall = async () => {
    const outcome = await install();
    if (outcome === 'unavailable' || outcome === 'dismissed') setShowGuide(true);
  };

  return (
    <>
      <aside
        aria-label="Install application"
        className="card-theme card-3d no-print mb-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 shrink-0 rounded-xl icon-tile-3d flex items-center justify-center">
            <Smartphone className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Want to use AI StudyMate like a mobile app?
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Install for standalone access, quick home screen launch, and offline study notes.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleInstall}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl btn-theme px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Install Now
          </button>
          <button
            type="button"
            onClick={dismissBanner}
            aria-label="Dismiss install banner"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </aside>

      <InstallGuideModal open={showGuide} onClose={() => setShowGuide(false)} />
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-20 md:bottom-5 left-4 z-50 inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-600 text-white px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
      <span>Offline Mode — cached study notes active</span>
    </div>
  );
};
