import type { Metadata } from "next";
import dynamic from "next/dynamic";
import PageSkeleton from "@/components/PageSkeleton";

const ProfileClientComponent = dynamic(
  () => import("@/app/profile/ProfileClientComponent"),
  {
    loading: () => <PageSkeleton variant="simple" />,
  },
);

export const metadata: Metadata = {
  title: "Profile Settings",
  description: "Customize your student profile, academic settings, and avatars.",
};

export default function ProfilePage() {
  return <ProfileClientComponent />;
}
