import { TaskMarkdown } from "@/features/recommendations/action-plan/task/TaskMarkdown";
import { categoryLabel } from "@/features/recommendations/action-plan/task/task-labels";
import reco from "@/features/recommendations/recommendations.module.css";
import type { RecommendationTask } from "@/lib/recommendations/overall-recommendation-fields";

export function ArchivedTaskCard({
  task,
  busy,
  onReopen,
}: {
  task: RecommendationTask;
  busy: boolean;
  onReopen: () => void;
}) {
  return (
    <li className={`${reco.recoTask} ${reco.recoTaskArchived}`}>
      <div className={reco.recoTaskHead}>
        <strong>{task.title}</strong>
        <span className={reco.recoTaskBadges}>
          <span className={reco.recoCategory}>
            {categoryLabel(task.category)}
          </span>
          <span
            className={
              task.status === "done"
                ? `${reco.recoStatusPill} ${reco.recoStatusDone}`
                : reco.recoStatusPill
            }
          >
            {task.status === "done" ? "Done" : "Closed"}
          </span>
          {task.closedFromGitlab ? (
            <span className={`${reco.recoStatusPill} ${reco.recoStatusGitlab}`}>
              Closed From Gitlab
            </span>
          ) : null}
        </span>
      </div>
      <TaskMarkdown text={task.why} className={reco.recoTaskWhy} />
      <TaskMarkdown text={task.action} className={reco.recoTaskAction} />
      <div className={reco.recoTaskActions}>
        <div className={reco.recoTaskActionsEnd}>
          <button
            type="button"
            className={reco.recoTaskButton}
            onClick={onReopen}
            disabled={busy}
          >
            {busy ? "Reopening…" : "Reopen"}
          </button>
        </div>
      </div>
    </li>
  );
}
