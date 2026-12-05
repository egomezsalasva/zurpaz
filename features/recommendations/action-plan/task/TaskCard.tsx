"use client";

import { useState } from "react";
import { TaskMarkdown } from "@/features/recommendations/action-plan/task/TaskMarkdown";
import {
  categoryLabel,
  priorityClass,
} from "@/features/recommendations/action-plan/task/task-labels";
import reco from "@/features/recommendations/recommendations.module.css";
import type { RecommendationTask } from "@/lib/recommendations/overall-recommendation-fields";

export function TaskCard({
  task,
  busy,
  onDone,
  onClose,
  onSave,
}: {
  task: RecommendationTask;
  busy: boolean;
  onDone: () => void;
  onClose: () => void;
  onSave: (content: {
    title: string;
    why: string;
    action: string;
  }) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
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
    </li>
  );
}
