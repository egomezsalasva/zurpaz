import { connection } from "next/server";
import { readBrand } from "@/lib/brand";
import {
  discoverCompetitorSources,
  type DiscoveryProgress,
} from "@/lib/competitor-source-discovery";
import type { DiscoveredSourcesStore } from "@/lib/recommendation-sources";

export const maxDuration = 300;

type StreamEvent =
  | { type: "progress"; progress: DiscoveryProgress }
  | { type: "done"; store: DiscoveredSourcesStore }
  | { type: "error"; error: string };

export async function POST() {
  await connection();

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      function send(event: StreamEvent) {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      }

      try {
        const brand = await readBrand();
        const store = await discoverCompetitorSources({
          brand,
          onProgress: (progress) => {
            send({ type: "progress", progress });
          },
        });
        send({ type: "done", store });
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Could not discover competitor sources.";
        send({ type: "error", error: message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
