import { connection } from "next/server";
import {
  CREDIT_LEDGER_PAGE_SIZE,
  listCreditLedgerEntries,
} from "@/lib/credits/credit-ledger";

export async function GET(request: Request) {
  await connection();

  const url = new URL(request.url);
  const limit = readPositiveInt(url.searchParams.get("limit"));
  const offset = readNonNegativeInt(url.searchParams.get("offset"));

  try {
    const page = await listCreditLedgerEntries({
      limit: limit ?? CREDIT_LEDGER_PAGE_SIZE,
      offset: offset ?? 0,
    });
    return Response.json(page);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load credit history.";
    return Response.json({ error: message }, { status: 400 });
  }
}

function readPositiveInt(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === "") return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 1) return undefined;
  return Math.floor(value);
}

function readNonNegativeInt(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === "") return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return undefined;
  return Math.floor(value);
}
