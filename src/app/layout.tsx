import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Suspense } from 'react';
import './globals.css';
import './workspace.css';
import './motion.css';
import Navigation from '@/components/Navigation';
import ConditionalFooter from '@/components/ConditionalFooter';
import Footer from '@/components/Footer';
import { Providers } from '@/components/Providers';
import { AuthGate } from '@/components/AuthGate';
import InstallPrompt from '@/components/pwa/InstallPrompt';
import { SW_RECOVERY_SCRIPT } from '@/components/pwa/swRecoveryScript';
import { GlassLighting } from '@/components/shell/GlassLighting';
import { PhoneViewport } from '@/components/shell/PhoneViewport';
import { ServerStatusBanner } from '@/components/shell/ServerStatusBanner';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { CANONICAL_ORIGIN } from '@/lib/siteOrigins';
import { searchVerification, SITE_DESCRIPTION, SITE_TITLE } from '@/lib/seo';
import { apiOrigins } from '@/lib/utilityServer';

const inter = localFont({
  src: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  weight: '100 900',
  variable: '--font-sans',
  display: 'swap',
});

const manrope = localFont({
  src: '../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2',
  weight: '200 800',
  variable: '--font-display',
  display: 'swap',
});

const mono = localFont({
  src: '../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2',
  variable: '--font-code',
  preload: false,
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8f7f3' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

const searchConsoleVerification = searchVerification();

export const metadata: Metadata = {
  metadataBase: new URL(CANONICAL_ORIGIN),
  title: {
    default: SITE_TITLE,
    template: '%s | Utility OS',
  },
  description: SITE_DESCRIPTION,
  keywords: ['Utility OS', 'MIT-WPU', 'AIDS', 'CSE', 'ECE', 'syllabus', 'videos', 'study planner', 'GPA', 'campus', 'academic workspace'],
  ...(searchConsoleVerification ? { verification: searchConsoleVerification } : {}),
  icons: {
    icon: [
      { url: '/favicon.ico?v=20261121', sizes: 'any' },
      { url: '/utility-logo.svg?v=20261121', type: 'image/svg+xml' },
      { url: '/icon-192x192.png?v=20261121', type: 'image/png', sizes: '192x192' },
      { url: '/icon-512x512.png?v=20261121', type: 'image/png', sizes: '512x512' },
    ],
    apple: [{ url: '/apple-icon.png?v=20261121', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    type: 'website',
    url: CANONICAL_ORIGIN,
    siteName: 'Utility',
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Utility',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en-IN"
      className={`${inter.variable} ${manrope.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      {/* Inline in <head> so it runs before paint; next/script beforeInteractive
          triggers a React 19 client warning when rendered in <body>. */}
      <head>
        {apiOrigins()[0] ? <link rel="preconnect" href={apiOrigins()[0]} crossOrigin="anonymous" /> : null}
        {/* Static: Lightning CSS cannot parse ::highlight() yet */}
        {/* eslint-disable-next-line @next/next/no-css-tags -- must stay a public static file; bundling breaks on ::highlight() */}
        <link rel="stylesheet" href="/find-highlight.css" />
        <script
          id="utility-sw-recovery"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: SW_RECOVERY_SCRIPT }}
        />
      </head>
      <body className={`${manrope.className} antialiased min-h-dvh bg-background text-foreground overflow-x-clip`}>
        <GlassLighting />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[9999] focus:rounded-md focus:bg-foreground focus:px-4 focus:py-2 focus:text-sm focus:text-background"
        >
          Skip to main content
        </a>
        <Providers>
          <PhoneViewport />
          <div className="app-frame flex min-h-dvh w-full">
            <Navigation />
            <div className="app-column flex-1 flex flex-col min-w-0 w-full min-h-dvh">
              <main id="main-content" className="app-main flex-1 min-h-0 w-full flex flex-col">
                <ServerStatusBanner />
                <Suspense
                  fallback={
                    <div
                      className="flex-1 flex flex-col items-center justify-center gap-3 min-h-[60vh]"
                      role="status"
                      aria-live="polite"
                      aria-label="Loading"
                    >
                      <span className="loading-orb" aria-hidden />
                      <p className="text-xs font-medium text-muted tracking-wide">Loading…</p>
                    </div>
                  }
                >
                  <AuthGate>{children}</AuthGate>
                </Suspense>
              </main>
              <Suspense fallback={<Footer />}>
                <ConditionalFooter />
              </Suspense>
            </div>
          </div>
          <InstallPrompt />
        </Providers>
        {Boolean(process.env.VERCEL || process.env.NEXT_PUBLIC_VERCEL_ENV) && (
          <>
            <Analytics />
            <SpeedInsights sampleRate={0.1} />
          </>
        )}
      </body>
    </html>
  );
}

