"use client";

import { useEffect, useRef, useState } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import vis from "@/features/dashboard/visibility/visibility.module.css";
import { isQuotaOrBillingMessage } from "@/lib/rate-limit";
import type { PotentialCompetitorsCache } from "@/lib/runs/run-fields";

type OtherCompetitorsState =
  | { status: "loading" }
  | { status: "ok"; names: string[]; forRunId: string }
  | { status: "error"; message: string; forRunId: string }
  | { status: "hidden"; forRunId: string };

export function OtherPotentialCompetitors({
  runId,
  knownKey,
  cached,
  onSaved,
}: {
  runId: string;
  knownKey: string;
  cached: PotentialCompetitorsCache | null;
  onSaved: (runId: string, cache: PotentialCompetitorsCache) => void;
}) {
  const [state, setState] = useState<OtherCompetitorsState>(() =>
    cached && cached.knownKey === knownKey
      ? { status: "ok", names: cached.names, forRunId: runId }
      : { status: "loading" },
  );
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const cachedRef = useRef(cached);
  cachedRef.current = cached;

  useEffect(() => {
    let cancelled = false;
    const initialCached = cachedRef.current;
    if (initialCached && initialCached.knownKey === knownKey) {
      setState({
        status: "ok",
        names: initialCached.names,
        forRunId: runId,
      });
      return () => {
        cancelled = true;
      };
    }

    setState({ status: "loading" });

    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/answers/potential-competitors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ runId }),
          signal: controller.signal,
        });
        const payload: unknown = await response.json();
        if (cancelled || controller.signal.aborted) return;
        if (!response.ok) {
          if (isPotentialCompetitorsPaymentFailure(response.status, payload)) {
            setState({ status: "hidden", forRunId: runId });
            return;
          }
          setState({
            status: "error",
            message: readErrorMessage(payload),
            forRunId: runId,
          });
          return;
        }
        const names = readNamesPayload(payload);
        if (!names) {
          setState({
            status: "error",
            message: "Could not read potential competitors.",
            forRunId: runId,
          });
          return;
        }
        const next: PotentialCompetitorsCache = { names, knownKey };
        onSavedRef.current(runId, next);
        if (cancelled) return;
        setState({ status: "ok", names, forRunId: runId });
      } catch (error) {
        if (cancelled || controller.signal.aborted) return;
        setState({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Could not load potential competitors.",
          forRunId: runId,
        });
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [runId, knownKey]);

  // Wait until the request settles so payment failures never flash then vanish.
  if (state.status === "loading") return null;
  if (state.forRunId !== runId) return null;
  if (state.status === "hidden") return null;

  const showError = state.status === "error";
  const showEmpty = state.status === "ok" && state.names.length === 0;
  const showList = state.status === "ok" && state.names.length > 0;

  return (
    <div className={vis.rankOther}>
      <p className={vis.rankOtherTitle}>Other potential competitors</p>
      <p className={vis.rankOtherHint}>
        Other products or companies named in this answer that are not in your
        competitor settings yet.
      </p>
      <div className={vis.rankOtherBody}>
        {showError ? <p className={styles.error}>{state.message}</p> : null}
        {showEmpty ? <p className={vis.rankOtherEmpty}>None found.</p> : null}
        {showList && state.status === "ok" ? (
          <ul className={vis.rankOtherList}>
            {state.names.map((name) => (
              <li key={`${runId}-other-${name}`} className={vis.rankOtherChip}>
                {name}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

function isPotentialCompetitorsPaymentFailure(
  status: number,
  payload: unknown,
): boolean {
  if (status === 402) return true;
  if (typeof payload !== "object" || payload === null) return false;
  const record = payload as Record<string, unknown>;
  if (record.code === "payment_required") return true;
  return (
    typeof record.error === "string" && isQuotaOrBillingMessage(record.error)
  );
}

function readNamesPayload(payload: unknown): string[] | null {
  if (typeof payload !== "object" || payload === null) return null;
  if (!("names" in payload)) return null;
  const names = payload.names;
  if (!Array.isArray(names) || names.some((item) => typeof item !== "string")) {
    return null;
  }
  return names;
}

function readErrorMessage(payload: unknown): string {
  if (typeof payload !== "object" || payload === null) {
    return "Could not load potential competitors.";
  }
  if (
    "error" in payload &&
    typeof payload.error === "string" &&
    payload.error.trim()
  ) {
    return payload.error;
  }
  return "Could not load potential competitors.";
}
