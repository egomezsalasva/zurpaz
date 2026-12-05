import { connection } from "next/server";
import { listCreditLedgerEntries } from "@/lib/credits/credit-ledger";

export async function GET(request: Request) {
  await connection();

  const url = new URL(request.url);
  const rawLimit = url.searchParams.get("limit");
  const limit =
    rawLimit !== null && rawLimit.trim() !== "" ? Number(rawLimit) : undefined;

  try {
    const entries = await listCreditLedgerEntries({ limit });
    return Response.json({ entries });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load credit history.";
    return Response.json({ error: message }, { status: 400 });
  }
}
