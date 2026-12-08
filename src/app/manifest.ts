import { MetadataRoute } from 'next';
import { pwaScopeExtensions } from '@/lib/siteOrigins';

type UtilityManifest = MetadataRoute.Manifest & {
  scope_extensions: ReturnType<typeof pwaScopeExtensions>;
};

export default function manifest(): UtilityManifest {
  return {
    name: 'Utility OS',
    short_name: 'Utility OS',
    description: 'Utility OS is the MIT-WPU study workspace: syllabus, videos, resources, campus tools, AI study help, and planner in one place.',
    start_url: '/',
    id: '/',
    scope: '/',
    lang: 'en-IN',
    dir: 'ltr',
    display: 'standalone',
    // Prefer a chrome-less window. Do not list `tabbed` — that is the Store URL strip.
    display_override: ['standalone'],
    scope_extensions: pwaScopeExtensions(),
    orientation: 'any',
    background_color: '#09090b',
    theme_color: '#09090b',
    categories: ['education', 'productivity'],
    shortcuts: [
      {
        name: 'Ask AI',
        short_name: 'Ask',
        url: '/ask',
        description: 'RAG-powered academic assistant',
      },
      {
        name: 'Vault',
        short_name: 'Vault',
        url: '/resources',
        description: 'Subject files and notes',
      },
      {
        name: 'Study Planner',
        short_name: 'Planner',
        url: '/planner',
        description: 'Schedule and logs',
      },
      {
        name: 'Focus Timer',
        short_name: 'Timer',
        url: '/timer',
        description: 'Pomodoro study sessions',
      },
    ],
    // PWA install screenshots live in public/screenshots (excluded from Workbox precache).
    screenshots: [
      {
        src: '/screenshots/narrow-home.jpg',
        sizes: '360x780',
        type: 'image/jpeg',
        form_factor: 'narrow',
        label: 'Home',
      },
      {
        src: '/screenshots/narrow-timer.jpg',
        sizes: '360x780',
        type: 'image/jpeg',
        form_factor: 'narrow',
        label: 'Focus Timer',
      },
      {
        src: '/screenshots/narrow-visualize.jpg',
        sizes: '360x780',
        type: 'image/jpeg',
        form_factor: 'narrow',
        label: 'Visualize',
      },
      {
        src: '/screenshots/wide-home.jpg',
        sizes: '1280x800',
        type: 'image/jpeg',
        form_factor: 'wide',
        label: 'Home on desktop',
      },
      {
        src: '/screenshots/wide-visualize.jpg',
        sizes: '1280x800',
        type: 'image/jpeg',
        form_factor: 'wide',
        label: 'Visualize on desktop',
      },
    ],
    icons: [
      {
        src: '/icon-192x192.png?v=20261121',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512x512.png?v=20261121',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512x512.png?v=20261121',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/apple-icon.png?v=20261121',
        sizes: '180x180',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}
