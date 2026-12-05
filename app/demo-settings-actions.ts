"use server";

import { revalidatePath } from "next/cache";
import { isDemoOrg } from "@/lib/demo/demo";
import { seedDemoDataset } from "@/lib/demo/demo-seed";
import { withWorkspace } from "@/lib/workspace/workspace";

export type DemoSettingsState = {
  error?: string;
  ok?: boolean;
  dataset?: string;
  label?: string;
} | null;

export async function applyDemoDatasetAction(
  _previous: DemoSettingsState,
  formData: FormData,
): Promise<DemoSettingsState> {
  const dataset = String(formData.get("dataset") ?? "")
    .trim()
    .toLowerCase();
  if (!dataset) {
    return { error: "Pick an industry dataset." };
  }

  try {
    const result = await withWorkspace(async ({ workspace }) => {
      if (!isDemoOrg(workspace.clerkOrgId)) {
        throw new Error(
          "Demo settings are only available on the demo account.",
        );
      }
      return seedDemoDataset({
        clerkOrgId: workspace.clerkOrgId,
        dataset,
      });
    });

    revalidatePath("/");
    revalidatePath("/demo-settings");
    return { ok: true, dataset: result.dataset, label: result.label };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "Could not apply the demo dataset.",
    };
  }
}
