import {
  BookOpen,
  Brain,
  CalendarRange,
  ClipboardCopy,
  HelpCircle,
} from "lucide-react";

export const NEW_STEPS = [
  {
    title: "Your semester",
    heading: "Set your workspace",
    body: "Year, branch, and semester pick the right notes and let us see what the campus actually uses.",
  },
  {
    title: "Vault",
    heading: "Notes live in the Vault",
    body: "Open Resources for PYQs, slides, and writeups for your branch. Syllabus sits next to it, unit by unit.",
    items: [
      {
        title: "Vault",
        blurb: "Browse by subject. Resume a PDF at the page you last read.",
        Icon: BookOpen,
      },
    ],
  },
  {
    title: "Ask & doubts",
    heading: "Get unstuck without leaving the course",
    body: "Ask AI answers from your files. The Doubt Board is for paper-format questions and handwritten solutions.",
    items: [
      {
        title: "Ask AI",
        blurb: "Grounded in your semester catalog, not a generic cutoff.",
        Icon: Brain,
      },
      {
        title: "Doubt Board",
        blurb: "Ask, vote, and share solutions with people in the same course.",
        Icon: HelpCircle,
      },
    ],
  },
  {
    title: "Day to day",
    heading: "Planner and a lab clipboard",
    body: "Deadlines stay on your account. Clipboard syncs a pad (and a Drive PDF as a link) to a 24-hour code.",
    items: [
      {
        title: "Planner",
        blurb: "Week view and natural-language tasks that follow you across devices.",
        Icon: CalendarRange,
      },
      {
        title: "Clipboard",
        blurb: "Paste notes or a Drive share link. Hand someone a short code on a lab PC.",
        Icon: ClipboardCopy,
      },
    ],
  },
  {
    title: "Feedback",
    heading: "Tell us when something is off",
    body: "Join the WhatsApp community and open Feedback & Bugs. Feature requests and broken previews both go there.",
  },
] as const;

export const RETURNING_NOTES = [
  {
    title: "Public study material",
    blurb: "Browse the Vault, syllabus and videos freely. Sign in for private plans, Ask AI and contributions.",
  },
  {
    title: "Clipboard can carry a Drive PDF",
    blurb: "Paste a Google Drive share link on your pad. The file stays on Drive; the other person just opens the link.",
  },
  {
    title: "Feedback & Bugs",
    blurb: "Something broken, or a quality-of-life fix you want? That WhatsApp room is the fastest path.",
  },
] as const;
