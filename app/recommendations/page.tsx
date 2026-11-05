import { redirect } from "next/navigation";

export default function RecommendationsPage() {
  redirect("/recommendations/overall?tab=plan");
}
