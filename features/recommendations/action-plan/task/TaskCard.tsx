"use client";

import { useState } from "react";
import { Modal } from "@/features/shared/modal/Modal";
import { TaskMarkdown } from "@/features/recommendations/action-plan/task/TaskMarkdown";
import {
  categoryLabel,
  priorityClass,
} from "@/features/recommendations/action-plan/task/task-labels";
import type { RecommendationTask } from "@/lib/overall-recommendation-fields";
import reco from "@/features/recommendations/recommendations.module.css";
import shared from "@/features/shared/shared.module.css";

export function TaskCard({
  task,
  busy,
  gitlabConnected,
  onDone,
  onClose,
  onGitlab,
  onUnlinkGitlab,
  onSave,
}: {
  task: RecommendationTask;
  busy: boolean;
  gitlabConnected: boolean;
  onDone: () => void;
  onClose: () => void;
  onGitlab: () => void;
  onUnlinkGitlab: () => Promise<boolean>;
  onSave: (content: {
    title: string;
    why: string;
    action: string;
  }) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [why, setWhy] = useState(task.why);
  const [action, setAction] = useState(task.action);

  function startEdit() {
    setTitle(task.title);
    setWhy(task.why);
    setAction(task.action);
    setEditing(true);
  }

  function cancelEdit() {
    setTitle(task.title);
    setWhy(task.why);
    setAction(task.action);
    setEditing(false);
  }

  async function saveEdit() {
    const ok = await onSave({ title, why, action });
    if (ok) setEditing(false);
  }

  if (editing) {
    return (
      <li className={reco.recoTask}>
        <div className={reco.recoTaskEdit}>
          <label className={reco.recoTaskEditField}>
            <span>Title</span>
            <input
              className={reco.recoTaskEditInput}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              disabled={busy}
            />
          </label>
          <label className={reco.recoTaskEditField}>
            <span>Why</span>
            <textarea
              className={reco.recoTaskEditArea}
              value={why}
              rows={3}
              onChange={(event) => setWhy(event.target.value)}
              disabled={busy}
            />
          </label>
          <label className={reco.recoTaskEditField}>
            <span>Action</span>
            <textarea
              className={reco.recoTaskEditArea}
              value={action}
              rows={3}
              onChange={(event) => setAction(event.target.value)}
              disabled={busy}
            />
          </label>
        </div>
        <div className={reco.recoTaskActions}>
          <button
            type="button"
            className={reco.recoTaskButton}
            onClick={() => void saveEdit()}
            disabled={busy || !title.trim() || !why.trim() || !action.trim()}
          >
            {busy ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            className={reco.recoTaskButton}
            onClick={cancelEdit}
            disabled={busy}
          >
            Cancel
          </button>
        </div>
      </li>
    );
  }

  return (
    <li className={reco.recoTask}>
      <div className={reco.recoTaskHead}>
        <strong>{task.title}</strong>
        <span className={reco.recoTaskBadges}>
          <span className={reco.recoCategory}>
            {categoryLabel(task.category)}
          </span>
          <span
            className={`${reco.recoPriority} ${priorityClass(task.priority)}`}
          >
            {task.priority}
          </span>
        </span>
      </div>
      <TaskMarkdown text={task.why} className={reco.recoTaskWhy} />
      <TaskMarkdown text={task.action} className={reco.recoTaskAction} />
      <div className={reco.recoTaskActions}>
        <div className={reco.recoTaskActionsStart}>
          <button
            type="button"
            className={reco.recoTaskButton}
            onClick={startEdit}
            disabled={busy}
          >
            Edit
          </button>
          {task.gitlab ? (
            <span className={reco.recoGitlabLinked}>
              <a
                className={reco.recoGitlabButton}
                href={task.gitlab.webUrl}
                target="_blank"
                rel="noreferrer"
              >
                <img
                  src="/brands/gitlab.svg"
                  alt=""
                  width={14}
                  height={14}
                  className={reco.recoGitlabLogo}
                />
                {`Open #${task.gitlab.issueIid}`}
              </a>
              <button
                type="button"
                className={reco.recoGitlabUnlink}
                onClick={() => setUnlinkOpen(true)}
                disabled={busy}
                aria-label="Unlink GitLab issue"
                title="Unlink GitLab issue"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M8.5 14.5l-1.2 1.2a3.5 3.5 0 11-4.95-4.95l2.4-2.4a3.5 3.5 0 014.2-.55"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M15.5 9.5l1.2-1.2a3.5 3.5 0 114.95 4.95l-2.4 2.4a3.5 3.5 0 01-4.2.55"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M9.5 9.5l1.25-1.25M13.25 15.75L14.5 14.5"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                  <path
                    d="M8 16l8-8"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </span>
          ) : gitlabConnected ? (
            <button
              type="button"
              className={reco.recoGitlabButton}
              onClick={onGitlab}
              disabled={busy}
            >
              <img
                src="/brands/gitlab.svg"
                alt=""
                width={14}
                height={14}
                className={reco.recoGitlabLogo}
              />
              {busy ? "Creating…" : "Add Gitlab Issue"}
            </button>
          ) : null}
        </div>
        <div className={reco.recoTaskActionsEnd}>
          <button
            type="button"
            className={reco.recoTaskIconButton}
            onClick={onDone}
            disabled={busy}
            aria-label="Done"
            title="Done"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M2.5 7.2l3 3 6-6.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className={reco.recoTaskIconButton}
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            title="Close"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M3.5 3.5l7 7M10.5 3.5l-7 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </div>
      {unlinkOpen ? (
        <Modal
          title="Unlink GitLab issue?"
          titleId={`unlink-gitlab-${task.id}`}
          closeDisabled={busy}
          onClose={() => setUnlinkOpen(false)}
          copy={
            <>
              Remove the link from this task to{" "}
              {task.gitlab ? `#${task.gitlab.issueIid}` : "the GitLab issue"}.
              The issue on GitLab will not be deleted. You won’t be able to
              relink this task to that issue. You’ll need to create a new one.
            </>
          }
          actions={
            <>
              <button
                type="button"
                className={shared.modalSecondary}
                disabled={busy}
                onClick={() => setUnlinkOpen(false)}
              >
                Cancel
              </button>
              {task.gitlab ? (
                <a
                  className={shared.modalSecondary}
                  href={task.gitlab.webUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <img
                    src="/brands/gitlab.svg"
                    alt=""
                    width={14}
                    height={14}
                    className={reco.recoGitlabLogo}
                  />
                  View issue
                </a>
              ) : null}
              <button
                type="button"
                className={shared.modalPrimary}
                disabled={busy}
                onClick={() => {
                  void onUnlinkGitlab().then((ok) => {
                    if (ok) setUnlinkOpen(false);
                  });
                }}
              >
                {busy ? "Unlinking…" : "Unlink"}
              </button>
            </>
          }
        />
      ) : null}
    </li>
  );
}
