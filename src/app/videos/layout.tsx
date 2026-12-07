import type { Metadata } from "next";
import { indexableMeta } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Videos",
  ...indexableMeta("/videos"),
};

export default function VideosLayout({ children }: { children: React.ReactNode }) {
  return children;
}
