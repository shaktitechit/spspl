import { PublicAppsPage } from "@/components/mobileReleases/PublicAppsPage";

export const metadata = {
  title: "Mobile App Release — Download",
  description: "Download this mobile app release.",
};

export default async function PublicAppReleaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PublicAppsPage releaseId={id} />;
}
