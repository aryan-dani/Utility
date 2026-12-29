'use client';

import AppLink from '@/components/ui/AppLink';
import { useAcademicStore } from '@/store/academicStore';

export default function Footer() {
  const academicYear = useAcademicStore((s) => s.academicYear);
  const branch = useAcademicStore((s) => s.branch);
  const semester = useAcademicStore((s) => s.semester);

  // Use the Zustand store (same on SSR + first client paint). Never read
  // useSearchParams here - static pages omit the query string on the server,
  // which mismatched hrefs and contributed to hydration errors.
  const getLinkWithParams = (href: string) => {
    if (href.startsWith('http') || href.startsWith('//')) return href;
    const params = new URLSearchParams();
    params.set('year', academicYear);
    params.set('branch', branch);
    params.set('semester', String(semester));
    return `${href}?${params.toString()}`;
  };

  return (
    <div className="site-footer w-full max-w-[1800px] 2xl:max-w-[2040px] mx-auto shrink-0 mt-auto page-gutter pt-10 pb-20 md:pb-4">
      <footer className="shell-island relative p-6 sm:p-10 lg:p-12">
        <div className="absolute inset-0 bg-gradient-to-t from-background/40 via-transparent to-transparent opacity-50 pointer-events-none" />
        <div className="relative z-10">
          <div className="flex flex-col md:flex-row justify-between items-start gap-10 md:gap-12 mb-10 md:mb-12">
            <div className="max-w-sm">
              <AppLink
                href={getLinkWithParams('/')}
                className="font-display text-xl tracking-tight text-foreground inline-flex w-fit items-center gap-2 rounded-xl px-2 py-1 -mx-2 -my-1 mb-2"
              >
                Utility
              </AppLink>
              <p className="text-sm text-muted leading-relaxed">
                Academic workspace for syllabus, videos, resources, Ask AI, campus tools, and planning.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-8 sm:gap-12 lg:gap-16">
              <div className="space-y-3.5">
                <h4 className="text-[10px] font-bold uppercase tracking-widest text-foreground/50">
                  Workspace
                </h4>
                <nav className="flex flex-col items-start gap-2.5">
                  <AppLink href={getLinkWithParams('/syllabus')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Syllabus</AppLink>
                  <AppLink href={getLinkWithParams('/videos')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Videos</AppLink>
                  <AppLink href={getLinkWithParams('/resources')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Resources</AppLink>
                  <AppLink href={getLinkWithParams('/ask')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Ask AI</AppLink>
                  <AppLink href={getLinkWithParams('/qa')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Doubt Board</AppLink>
                  <AppLink href="/campus" className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Campus</AppLink>
                </nav>
              </div>
              <div className="space-y-3.5">
                <h4 className="text-[10px] font-bold uppercase tracking-widest text-foreground/50">
                  Tools
                </h4>
                <nav className="flex flex-col items-start gap-2.5">
                  <AppLink href={getLinkWithParams('/planner')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Study Planner</AppLink>
                  <AppLink href={getLinkWithParams('/gpa')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">GPA Calculator</AppLink>
                  <AppLink href={getLinkWithParams('/timer')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Focus Timer</AppLink>
                  <AppLink href={getLinkWithParams('/visualize')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Visualize</AppLink>
                  <AppLink href={getLinkWithParams('/srs')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">SRS Flashcards</AppLink>
                  <AppLink href={getLinkWithParams('/clipboard')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Clipboard</AppLink>
                  <AppLink href={getLinkWithParams('/notes')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Notes</AppLink>
                </nav>
              </div>
              <div className="space-y-3.5">
                <h4 className="text-[10px] font-bold uppercase tracking-widest text-foreground/50">
                  Company
                </h4>
                <nav className="flex flex-col items-start gap-2.5">
                  <AppLink href={getLinkWithParams('/community')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Community</AppLink>
                  <AppLink href={getLinkWithParams('/install')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Install App</AppLink>
                  <AppLink href={getLinkWithParams('/support')} className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Support</AppLink>
                  <AppLink href="/privacy" className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Privacy</AppLink>
                  <AppLink href="/account/delete" className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Delete account</AppLink>
                  <a
                    href="https://chat.whatsapp.com/IptJTcvj4F848iY2riZ3YZ"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1"
                  >
                    WhatsApp
                  </a>
                  <a href="https://www.aryandani.com" target="_blank" rel="noopener noreferrer" className="text-sm text-muted hover:text-foreground transition-colors rounded-md px-1 -mx-1">Portfolio</a>
                </nav>
              </div>
            </div>
          </div>

          <div className="pt-8 border-t border-border/40 flex flex-col sm:flex-row justify-between items-center gap-4">
            <p className="text-xs text-muted/60" suppressHydrationWarning>
              © 2026 Utility. Built for efficiency.
            </p>
            <div className="flex items-center gap-6">
              <a
                href="https://github.com/aryan-dani/Utility"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-muted/60 hover:text-foreground transition-colors"
              >
                Source code
              </a>
              <a
                href="https://www.aryandani.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-muted/60 hover:text-foreground transition-colors flex items-center gap-1.5"
              >
                <span>Crafted by</span>
                <span className="font-semibold text-foreground">Aryan Dani</span>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
