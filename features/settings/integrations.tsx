"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  disconnectGitlab,
  fetchGitlabProjects,
  fetchGitlabStatus,
  saveGitlabRepos,
  type GitlabProjectOption,
  type GitlabStatus,
} from "@/lib/gitlab-connection";
import styles from "@/app/page.module.css";
import shared from "@/features/shared/shared.module.css";

const EMPTY_STATUS: GitlabStatus = {
  configured: false,
  missingEnv: [],
  connected: false,
  user: null,
  selectedRepos: [],
};

export function SettingsIntegrations() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<GitlabStatus>(EMPTY_STATUS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reposOpen, setReposOpen] = useState(false);
  const [projects, setProjects] = useState<GitlabProjectOption[]>([]);
  const [draftRepoIds, setDraftRepoIds] = useState<number[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const next = await fetchGitlabStatus();
        if (cancelled) return;
        setStatus(next);
        setError("");
      } catch (loadError) {
        if (cancelled) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load GitLab status.",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const flag = searchParams.get("gitlab");
    if (flag === "connected" && status.connected) {
      void openRepos();
      router.replace("/settings/integrations", { scroll: false });
      return;
    }
    if (flag === "error") {
      const reason = searchParams.get("reason") ?? "unknown";
      setError(gitlabErrorMessage(reason));
      router.replace("/settings/integrations", { scroll: false });
    }
  }, [searchParams, status.connected, router]);

  async function openRepos() {
    setReposOpen(true);
    setDraftRepoIds(status.selectedRepos.map((repo) => repo.id));
    setLoadingProjects(true);
    setError("");
    try {
      const nextProjects = await fetchGitlabProjects();
      setProjects(nextProjects);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load GitLab projects.",
      );
      setReposOpen(false);
    } finally {
      setLoadingProjects(false);
    }
  }

  async function onDisconnect() {
    setBusy(true);
    setError("");
    try {
      const next = await disconnectGitlab();
      setStatus(next);
      setReposOpen(false);
    } catch (disconnectError) {
      setError(
        disconnectError instanceof Error
          ? disconnectError.message
          : "Could not disconnect GitLab.",
      );
    } finally {
      setBusy(false);
    }
  }

  function toggleDraftRepo(id: number) {
    setDraftRepoIds((current) =>
      current.includes(id)
        ? current.filter((repoId) => repoId !== id)
        : [...current, id],
    );
  }

  async function saveRepos() {
    setBusy(true);
    setError("");
    try {
      const next = await saveGitlabRepos(draftRepoIds);
      setStatus(next);
      setReposOpen(false);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Could not save GitLab repos.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.stack}>
      <p className={styles.summary}>
        Connect third-party tools used from recommendations and elsewhere.
      </p>
      {error ? <p className={styles.summary}>{error}</p> : null}
      <section className={styles.tagSection}>
        <ul className={styles.tagList}>
          <li className={styles.tagRow}>
            <div className={styles.gitlabTagTop}>
              <div className={styles.gitlabConnectedMeta}>
                <span className={styles.modelLabel}>
                  <img
                    src="/brands/gitlab.svg"
                    alt=""
                    width={18}
                    height={18}
                    className={styles.modelLogo}
                  />
                  GitLab
                </span>
                {!loading && status.connected ? (
                  <>
                    <span className={styles.modelName}>
                      {status.user
                        ? `Connected as @${status.user.username}`
                        : "Connected"}
                    </span>
                    <span className={styles.gitlabReposHeading}>
                      Connected Repos:
                    </span>
                    {status.selectedRepos.length > 0 ? (
                      <ul className={styles.gitlabReposList}>
                        {status.selectedRepos.map((repo) => (
                          <li key={repo.id}>{repo.pathWithNamespace}</li>
                        ))}
                      </ul>
                    ) : (
                      <span className={styles.gitlabReposLine}>
                        No repositories selected
                      </span>
                    )}
                  </>
                ) : null}
              </div>
              {loading ? (
                <span className={styles.modelName}>Loading…</span>
              ) : status.connected ? (
                <div className={styles.gitlabActions}>
                  <button
                    type="button"
                    className={styles.tagRemove}
                    onClick={() => void onDisconnect()}
                    disabled={busy}
                  >
                    Disconnect
                  </button>
                  <button
                    type="button"
                    className={styles.tagRemove}
                    onClick={() => void openRepos()}
                    disabled={busy}
                  >
                    {status.selectedRepos.length > 0
                      ? "Edit Repos"
                      : "Choose Repos"}
                  </button>
                </div>
              ) : status.configured ? (
                <a href="/api/gitlab/oauth/start" className={styles.tagRemove}>
                  Authorize with GitLab
                </a>
              ) : (
                <span className={styles.modelName}>
                  Not configured
                  {status.missingEnv.length > 0
                    ? ` (missing ${status.missingEnv.join(", ")})`
                    : ""}
                </span>
              )}
            </div>
          </li>
        </ul>
      </section>

      {reposOpen ? (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onClick={() => setReposOpen(false)}
        >
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="gitlab-repos-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHead}>
              <h2 id="gitlab-repos-title">Choose repositories</h2>
              <button
                type="button"
                className={styles.modalClose}
                aria-label="Close"
                onClick={() => setReposOpen(false)}
              >
                ×
              </button>
            </div>
            <p className={styles.modalCopy}>
              Pick projects this app may use to create and sync issues.
            </p>
            {loadingProjects ? (
              <p className={styles.summary}>Loading projects…</p>
            ) : projects.length === 0 ? (
              <p className={styles.summary}>
                No projects found for this account.
              </p>
            ) : (
              <div className={shared.scheduleOptions} role="group">
                {projects.map((project) => {
                  const checked = draftRepoIds.includes(project.id);
                  return (
                    <label
                      key={project.id}
                      className={`${shared.scheduleOption}${
                        checked ? ` ${shared.scheduleOptionActive}` : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDraftRepo(project.id)}
                        disabled={busy}
                      />
                      <span className={shared.scheduleOptionLabel}>
                        {project.pathWithNamespace}
                      </span>
                      <span className={shared.scheduleOptionHint}>
                        {project.description || "No description"}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalSecondary}
                onClick={() => setReposOpen(false)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.modalPrimary}
                onClick={() => void saveRepos()}
                disabled={busy || draftRepoIds.length === 0 || loadingProjects}
              >
                {busy ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function gitlabErrorMessage(reason: string): string {
  if (reason === "not_configured") {
    return "GitLab connect isn’t available on this server.";
  }
  if (reason === "access_denied") {
    return "GitLab authorization was denied.";
  }
  if (reason === "invalid_state") {
    return "GitLab authorization could not be verified. Try again.";
  }
  if (reason === "token_exchange") {
    return "GitLab authorization failed while exchanging the code.";
  }
  return "GitLab authorization failed.";
}
