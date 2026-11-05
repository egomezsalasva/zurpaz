import { redirect } from "next/navigation";

export default async function RecommendationsOverallRedirect({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  if (params.tab === "sources") {
    redirect("/recommendations/sources");
  }
  redirect("/recommendations/action-plan");
}
