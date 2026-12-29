import { WifiOff } from 'lucide-react';
import OfflineRecovery from '@/components/pwa/OfflineRecovery';
import { RememberOfflineReturn } from '@/components/pwa/RememberOfflineReturn';
import { ButtonLink, PageHeader } from '@/components/ui';

export default function Offline() {
  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center text-center px-4">
      <RememberOfflineReturn />
      <div className="bg-surface border border-border rounded-2xl p-4 mb-6 shadow-xs">
        <WifiOff className="w-7 h-7 text-muted" />
      </div>
      <PageHeader
        className="mb-5 sm:flex-col sm:items-center [&_p]:mx-auto"
        eyebrow="Offline"
        title="You're offline"
        description="It looks like you've lost your internet connection. Some features of Utility may be unavailable until you reconnect."
      />
      <OfflineRecovery />
      <ButtonLink href="/" className="mt-5">
        Return to Home
      </ButtonLink>
      <a
        href="https://github.com/aryan-dani/Utility"
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 text-xs text-muted hover:text-foreground"
      >
        Source code
      </a>
    </div>
  );
}
