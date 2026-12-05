/**
 * CLI wrapper around lib/demo-seed.
 *
 * Prefer /demo-settings in the demo account UI. This script remains for ops.
 *
 *   pnpm seed:demo restaurant
 *   pnpm seed:demo real-estate
 *   pnpm seed:demo lawyer
 */
import "dotenv/config";
import { listDemoDatasetIds, seedDemoDataset } from "@/lib/demo-seed";

async function main() {
  const clerkOrgId = process.env.DEMO_CLERK_ORG_ID?.trim() || null;
  if (!clerkOrgId) {
    throw new Error("Set DEMO_CLERK_ORG_ID to the demo Clerk organization id.");
  }

  const fromArg = process.argv
    .slice(2)
    .map((arg) => arg.trim())
    .find((arg) => arg.length > 0 && !arg.startsWith("-"));
  const dataset = (
    fromArg ||
    process.env.DEMO_DATASET?.trim() ||
    ""
  ).toLowerCase();
  const available = listDemoDatasetIds();
  if (!dataset) {
    throw new Error(
      `Choose a demo dataset: ${available.join(", ")}\nExample: pnpm seed:demo restaurant`,
    );
  }

  const result = await seedDemoDataset({ clerkOrgId, dataset });
  console.log(
    `Seeded ${result.label} (${result.dataset}) into workspace ${result.workspaceId} for org ${clerkOrgId}.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
