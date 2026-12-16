import withPWAInit from '@ducanh2912/next-pwa';
import bundleAnalyzer from '@next/bundle-analyzer';
import { BRANCHES, SEMESTERS } from './src/lib/academic/scope.ts';
import { slugifySubject } from './src/lib/subjectSlug.ts';
import {
  AIDS_SEM_3_SUBJECTS_2026,
  AIDS_SEM_4_SUBJECTS,
  AIDS_SEM_5_SUBJECTS,
} from './src/lib/syllabusData.ts';

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

const subjectRedirects = [
  ...[
    [3, AIDS_SEM_3_SUBJECTS_2026],
    [4, AIDS_SEM_4_SUBJECTS],
    [5, AIDS_SEM_5_SUBJECTS],
  ].flatMap(([semester, subjects]) => subjects.flatMap(({ code, name }) => {
      const alias = slugifySubject(code);
      const canonicalSlug = slugifySubject(name);
      if (!alias || alias === canonicalSlug) return [];
      return [{
        source: `/mit-wpu/:branch([Aa][Ii][Dd][Ss])/semester/:n(0*${semester})/${alias}`,
        destination: `/mit-wpu/aids/semester/${semester}/${canonicalSlug}`,
        permanent: true,
      }];
    })),
  ...BRANCHES.map((name) => name.toLowerCase()).flatMap((branch) => {
    const branchPattern = [...branch].map((char) => `[${char.toUpperCase()}${char}]`).join("");
    return [
      {
        source: `/mit-wpu/:branch((?!${branch}/)${branchPattern})/semester/:n(${SEMESTERS.join("|")})/:subject`,
        destination: `/mit-wpu/${branch}/semester/:n/:subject`,
        permanent: true,
      },
      ...SEMESTERS.map((semester) => ({
        source: `/mit-wpu/:branch(${branchPattern})/semester/:n(0+${semester})/:subject`,
        destination: `/mit-wpu/${branch}/semester/${semester}/:subject`,
        permanent: true,
      })),
    ];
  }),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Opt-in standalone bundle when self-hosting `web` on kuro-server.
  ...(process.env.NEXT_OUTPUT_STANDALONE === "1" ? { output: "standalone" } : {}),
  // Stop next dev from writing AGENTS.md / CLAUDE.md into the repo root.
  agentRules: false,
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "api.qrserver.com" },
    ],
  },
  bundlePagesRouterDependencies: true,
  experimental: {
    // Subject alias rules match mixed-case branch names without matching a canonical path.
    caseSensitiveRoutes: true,
    agentUpgrade: "security",
    // lucide-react is already optimized by default
    optimizePackageImports: ["framer-motion"],
  },
  // Keep heavy Node-only libs out of the serverless bundle where possible.
  serverExternalPackages: [
    "googleapis",
    "firebase-admin",
    "pdf-parse",
    "pdfjs-dist",
    "officeparser",
  ],
  /**
   * Same-origin Firebase Auth handler (Option 2 from Firebase redirect best practices).
   * Transparent proxy — not a 302 — so WebView2 / Store can complete signInWithRedirect.
   * Requires NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=utilityos.tech (or www) in production.
   */
  async rewrites() {
    const projectId =
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
      process.env.FIREBASE_PROJECT_ID;
    if (!projectId || projectId.includes("placeholder")) {
      return [];
    }
    const authOrigin = `https://${projectId}.firebaseapp.com`;
    return [
      {
        source: "/__/auth",
        destination: `${authOrigin}/__/auth`,
      },
      {
        source: "/__/auth/:path*",
        destination: `${authOrigin}/__/auth/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [
          {
            type: "host",
            value: "www.utilityos.tech",
          },
        ],
        destination: "https://utilityos.tech/:path*",
        permanent: true,
      },
      {
        source: "/resources/:path+",
        destination: "/resources",
        permanent: true,
      },
      ...subjectRedirects,
    ];
  },
  async headers() {
    const csp = [
      "default-src 'self'",
      // apis.google.com: Firebase Auth (gapi iframe for popup/redirect sign-in).
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com https://apis.google.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      // *.googleusercontent.com: Google avatar + Drive download redirects (fetched via SW).
      "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebase.com https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://drive.usercontent.google.com https://*.googleusercontent.com https://api.utilityos.tech https://files.utilityos.tech https://utility-api.aryandani.com https://utility-files.aryandani.com https://vitals.vercel-insights.com https://va.vercel-insights.com https://*.google.com wss://*.firebaseio.com",
      // *.firebaseapp.com + accounts.google.com: Firebase Auth helper iframes.
      "frame-src 'self' https://drive.google.com https://*.google.com https://accounts.google.com https://*.firebaseapp.com https://view.officeapps.live.com https://www.youtube-nocookie.com",
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
    ].join("; ");

    return [
      {
        source: "/planner/shared/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/:path*",
        has: [
          {
            type: "host",
            value: "planner-flax-six.vercel.app",
          },
        ],
        headers: [
          { key: "X-Robots-Tag", value: "noindex, follow" },
        ],
      },
      {
        source: "/ok.txt",
        headers: [
          {
            key: "Cache-Control",
            value:
              "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400",
          },
          { key: "Content-Type", value: "text/plain; charset=utf-8" },
        ],
      },
      {
        source: "/.well-known/assetlinks.json",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=300, s-maxage=300",
          },
          { key: "Content-Type", value: "application/json" },
        ],
      },
      {
        source: "/.well-known/web-app-origin-association",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=300, s-maxage=86400",
          },
          { key: "Content-Type", value: "application/json" },
        ],
      },
      {
        source: "/pdf.worker.min.mjs",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=2592000, stale-while-revalidate=31536000",
          },
        ],
      },
      {
        source: "/find-highlight.css",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=2592000",
          },
        ],
      },
      {
        source: "/(favicon\\.ico|apple-icon\\.png|icon-192x192\\.png|icon-512x512\\.png|utility-logo\\.svg|utility-logo\\.png|utility-logo\\.webp|utility-logo-og\\.png)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=2592000",
          },
        ],
      },
      {
        source: "/screenshots/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=2592000, stale-while-revalidate=31536000",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          // CSP stays Report-Only. Do not rename to Content-Security-Policy without a
          // staging smoke of Google login, Drive viewer, chat, and the PWA worker.
          {
            key: "Content-Security-Policy-Report-Only",
            value: csp,
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
        ],
      },
    ];
  },
};

const isDev = process.env.NODE_ENV === 'development';

const config = isDev
  ? nextConfig
  : withPWAInit({
      dest: 'public',
      disable: false,
      register: true,
      // false so Workbox emits the SKIP_WAITING message listener (PwaUpdater posts it).
      skipWaiting: false,
      cacheOnFrontEndNav: false,
      aggressiveFrontEndNavCaching: false,
      // Keep heavy assets out of the install-time precache (fetch on demand).
      publicExcludes: [
        "!pdf.worker.min.mjs",
        "!utility-logo.png",
        "!utility-logo-og.png",
        "!screenshots/**",
        "!.well-known/**",
        "!ok.txt",
      ],
      // Offline document only via NetworkFirst handlerDidError — never App Shell navigateFallback
      // (that serves /~offline for every navigation and causes React hydration #418).
      fallbacks: {
        document: '/~offline',
      },
      // Keep default Workbox page/asset caching, but do not CacheFirst/NetworkFirst third-party
      // origins (Drive PDFs must stay on the app Cache API, not Workbox).
      // Google Drive/usercontent hosts must NOT be handled by the SW at all — NetworkOnly
      // still intercepts fetch() and strips/breaks CORS for drive.usercontent.google.com.
      extendDefaultRuntimeCaching: true,
      workboxOptions: {
        skipWaiting: false,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // Do not precache the hashed JS/CSS graph — each deploy was 100+ CDN
        // requests per returning user. Runtime CacheFirst on /_next/static/ still
        // offline-caches chunks after the first visit. Offline HTML for local
        // tools comes from warmOfflineLocalToolPages → pages cache.
        exclude: [/\.map$/, /^manifest.*\.js$/, /^static\//],
        manifestTransforms: [
          async (manifestEntries) => ({
            manifest: manifestEntries.filter(
              (entry) => !String(entry.url).includes("/_next/static/"),
            ),
            warnings: [],
          }),
        ],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && (url.pathname.startsWith("/planner/shared/") || url.pathname.startsWith("/api/")),
            handler: "NetworkOnly",
          },
          // Never cache Firebase Auth handler (same-origin proxy for Store OAuth).
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.pathname.startsWith("/__/auth"),
            handler: "NetworkOnly",
            options: {
              cacheName: "firebase-auth",
            },
          },
          // OAuth return must not wait on NetworkFirst's 5s timeout.
          {
            urlPattern: ({ request, url, sameOrigin }) =>
              sameOrigin &&
              request.mode === "navigate" &&
              (url.pathname === "/login" || url.pathname === "/signup"),
            handler: "NetworkOnly",
            options: {
              cacheName: "auth-pages",
            },
          },
          // Home is not stored in or served from the pages cache.
          {
            urlPattern: ({ request, url, sameOrigin }) =>
              sameOrigin &&
              request.mode === "navigate" &&
              url.pathname === "/",
            handler: "NetworkOnly",
            options: {
              cacheName: "home-nav",
            },
          },
          // Same-origin navigations: prefer network so the next visit gets new HTML.
          // Auth pages inherit this; keep a short timeout so offline still falls back.
          {
            urlPattern: ({ request, url, sameOrigin }) =>
              sameOrigin &&
              request.mode === "navigate" &&
              url.pathname !== "/",
            handler: "NetworkFirst",
            options: {
              cacheName: "pages",
              networkTimeoutSeconds: 5,
              // Drop stale HTML (e.g. home stats cards) within an hour so a
              // healed stats/global publish is not masked by an old shell.
              expiration: {
                maxEntries: 48,
                maxAgeSeconds: 60 * 60,
              },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.pathname.startsWith("/_next/static/"),
            handler: "CacheFirst",
            options: {
              cacheName: "next-static",
              expiration: {
                maxEntries: 512,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
            },
          },
          // Serve versioned/static public assets CacheFirst instead of Workbox's
          // default StaleWhileRevalidate, avoiding background CDN hits per navigation.
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin &&
              /\.(?:png|svg|ico|webp|jpg|jpeg|woff2|css|mjs)$/i.test(url.pathname) &&
              !url.pathname.startsWith("/_next/") &&
              url.pathname !== "/sw.js" &&
              url.pathname !== "/campus-nav-sw.js" &&
              !/^\/workbox-[^/]+\.js$/i.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "public-static-assets",
              expiration: {
                maxEntries: 96,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) => {
              if (sameOrigin) return false;
              const host = url.hostname;
              if (
                host === "drive.usercontent.google.com" ||
                host === "drive.google.com" ||
                host.endsWith(".googleusercontent.com") ||
                host === "fonts.googleapis.com" ||
                host === "fonts.gstatic.com"
              ) {
                return false;
              }
              return true;
            },
            handler: "NetworkOnly",
            options: {
              cacheName: "cross-origin",
            },
          },
        ],
        // Campus Wi-Fi: hop failed navigations on utilityos.tech to the Vercel host
        // before Workbox serves a stale cached shell of the blocked origin.
        importScripts: ["/campus-nav-sw.js"],
      },
    })(nextConfig);

export default withBundleAnalyzer(config);
