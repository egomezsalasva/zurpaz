import { Suspense } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { EventsPanel } from "@/features/recommendations/events/EventsPanel";
import { PageLoading } from "@/features/shared/PageLoading";
import { readPrompts } from "@/lib/prompts/prompts";
import { readRecommendationEvents } from "@/lib/recommendations/events/recommendation-events";
import { readRuns } from "@/lib/runs/runs";

export default function RecommendationsEventsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <EventsContent />
    </Suspense>
  );
}

async function EventsContent() {
  try {
    const [events, prompts, runs] = await Promise.all([
      readRecommendationEvents(),
      readPrompts(),
      readRuns(),
    ]);
    return <EventsPanel initialEvents={events} prompts={prompts} runs={runs} />;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load events.";
    return <p className={styles.error}>{message}</p>;
  }
}
