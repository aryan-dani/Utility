import dynamic from "next/dynamic";
import PageSkeleton from "@/components/PageSkeleton";

const ClipboardClient = dynamic(() => import("./ClipboardClient"), {
  loading: () => <PageSkeleton variant="simple" />,
});

export const metadata = {
  title: "Clipboard",
  description: "Synced notes across your devices, with a 24-hour share code or link.",
};

export default function ClipboardPage() {
  return <ClipboardClient />;
}
