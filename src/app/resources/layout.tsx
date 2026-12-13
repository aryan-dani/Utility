import type { Metadata } from "next";
import { indexableMeta } from "@/lib/seo";
import { filesOrigins } from "@/lib/utilityServer";

export const metadata: Metadata = {
  title: "Resources",
  ...indexableMeta("/resources"),
};

export default function ResourcesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const filesOrigin = filesOrigins()[0];
  return <>{filesOrigin && <link rel="preconnect" href={filesOrigin} crossOrigin="anonymous" />}{children}</>;
}
