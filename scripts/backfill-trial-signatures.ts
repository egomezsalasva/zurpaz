import "dotenv/config";
import { and, eq, isNull } from "drizzle-orm";
import { roundUsd } from "@/lib/cost";
import { getAdminDb } from "@/lib/db/admin";
import { creditLedger } from "@/lib/db/schema";
import {
  requireTrialCreditSecret,
  signTrialGrant,
} from "@/lib/trial-credit-signature";

/** One-off: sign existing unsigned trial rows (ops-trusted). */
async function main() {
  const secret = requireTrialCreditSecret();
  const db = getAdminDb();

  const rows = await db
    .select({
      id: creditLedger.id,
      workspaceId: creditLedger.workspaceId,
      clerkOrgId: creditLedger.clerkOrgId,
      amountUsd: creditLedger.amountUsd,
    })
    .from(creditLedger)
    .where(
      and(
        eq(creditLedger.entryType, "trial"),
        isNull(creditLedger.grantSignature),
      ),
    );

  console.log(`Unsigned trial rows: ${rows.length}`);
  for (const row of rows) {
    const amountUsd = roundUsd(Number(row.amountUsd));
    const grantSignature = signTrialGrant({
      workspaceId: row.workspaceId,
      clerkOrgId: row.clerkOrgId,
      amountUsd,
      secret,
    });
    await db
      .update(creditLedger)
      .set({ grantSignature })
      .where(eq(creditLedger.id, row.id));
  }
  console.log(`Signed ${rows.length} trial row(s).`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
