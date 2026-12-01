import { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ModalShell } from './ui/ModalShell';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="hp-btn-soft px-3 text-xs"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="hp-btn-secondary px-3 text-xs"
        >
          <Smartphone className="w-3.5 h-3.5 text-teal-700" />
          <span className="hidden sm:inline">Add App</span>
          <span className="sm:hidden">App</span>
        </button>

        <ModalShell
          isOpen={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Install on Home Screen"
          subtitle="iOS Safari PWA"
          titleId="ios-install-title"
          icon={<Smartphone className="w-3.5 h-3.5 text-teal-700 shrink-0" />}
          maxWidthClass="sm:max-w-sm"
          footer={
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="hp-btn-primary w-full text-xs"
            >
              Got it
            </button>
          }
        >
          <div className="p-5 text-sm text-slate-600 leading-relaxed space-y-2">
            <p>
              1. Tap the <strong className="text-slate-900">Share</strong> button in Safari&apos;s toolbar.
            </p>
            <p>
              2. Scroll down and tap <strong className="text-slate-900">Add to Home Screen</strong>.
            </p>
          </div>
        </ModalShell>
      </>
    );
  }

  return null;
}
