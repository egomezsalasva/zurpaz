"use client";

import { RecurringIcon } from "@/features/shared/icons/RecurringIcon";
import {
  scheduleLabel,
  type ScheduleCadence,
} from "@/features/shared/schedule/schedule";
import { ArchivedTaskCard } from "@/features/recommendations/action-plan/task/ArchivedTaskCard";
import { TaskCard } from "@/features/recommendations/action-plan/task/TaskCard";
import {
  DisabledActionTip,
  type ActionRequirement,
} from "@/features/shared/DisabledActionTip";
import type {
  OverallRecommendationBoard,
  RecommendationTask,
} from "@/lib/overall-recommendation-fields";
import styles from "@/app/page.module.css";
import reco from "@/features/recommendations/recommendations.module.css";

export function ActionPlan({
  listTab,
  snapshotReady,
  board,
  openTasks,
  archivedTasks,
  busyExpand,
  discovering,
  updatingId,
  gitlabReady,
  schedule,
  hasCompetitors,
  competitorRequirements,
  actionPlanRequirements,
  onOpenSchedule,
  onExpand,
  onSetListTab,
  onDone,
  onClose,
  onGitlab,
  onUnlinkGitlab,
  onSave,
  onReopen,
}: {
  listTab: "open" | "closed";
  snapshotReady: boolean;
  board: OverallRecommendationBoard | null;
  openTasks: RecommendationTask[];
  archivedTasks: RecommendationTask[];
  busyExpand: boolean;
  discovering: boolean;
  updatingId: string | null;
  gitlabReady: boolean;
  schedule: ScheduleCadence;
  hasCompetitors: boolean;
  competitorRequirements: ActionRequirement[];
  actionPlanRequirements: ActionRequirement[];
  onOpenSchedule: () => void;
  onExpand: () => void;
  onSetListTab: (tab: "open" | "closed") => void;
  onDone: (id: string) => void;
  onClose: (id: string) => void;
  onGitlab: (id: string) => void;
  onUnlinkGitlab: (id: string) => Promise<boolean>;
  onSave: (
    id: string,
    content: { title: string; why: string; action: string },
  ) => Promise<boolean>;
  onReopen: (id: string) => void;
}) {
  const isFirstBuild = !board || board.tasks.length === 0;
  const scheduleDisabled = !hasCompetitors;
  const expandBlocked = !hasCompetitors || !snapshotReady;
  const expandDisabled = expandBlocked || busyExpand || discovering;

  return (
    <>
      <div className={reco.recoTabActions}>
        <DisabledActionTip
          requirements={competitorRequirements}
          active={scheduleDisabled}
        >
          <button
            type="button"
            className={`${styles.scheduleButton} ${reco.recoTabActionControl}`}
            onClick={onOpenSchedule}
            disabled={scheduleDisabled}
          >
            <RecurringIcon />
            Running {scheduleLabel(schedule)}
          </button>
        </DisabledActionTip>
        <DisabledActionTip
          requirements={actionPlanRequirements}
          active={expandBlocked}
        >
          <button
            type="button"
            className={`${styles.runButton} ${reco.recoTabActionControl} ${reco.recoTabActionPrimary}`}
            onClick={onExpand}
            disabled={expandDisabled}
            aria-busy={busyExpand}
          >
            {busyExpand
              ? isFirstBuild
                ? "Building…"
                : "Expanding…"
              : isFirstBuild
                ? "Build Action Plan"
                : "Expand Action Plan"}
          </button>
        </DisabledActionTip>
      </div>

      <section className={reco.recoPanel}>
        <div
          className={`${styles.tabList} ${styles.answerTabs}`}
          role="tablist"
          aria-label="Action plan lists"
        >
          <button
            type="button"
            className={styles.tab}
            role="tab"
            aria-selected={listTab === "open"}
            onClick={() => onSetListTab("open")}
          >
            Action Plan
          </button>
          <button
            type="button"
            className={styles.tab}
            role="tab"
            aria-selected={listTab === "closed"}
            onClick={() => onSetListTab("closed")}
          >
            Closed
          </button>
        </div>

        <div className={reco.recoSection} role="tabpanel">
          {!snapshotReady ? (
            <p className={styles.summary}>
              Run visibility first to unlock the plan.
            </p>
          ) : listTab === "open" ? (
            <div className={reco.recoPlanTasks}>
              {openTasks.length > 0 ? (
                <ol className={reco.recoTaskList}>
                  {openTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      busy={updatingId === task.id}
                      gitlabConnected={gitlabReady}
                      onDone={() => onDone(task.id)}
                      onClose={() => onClose(task.id)}
                      onGitlab={() => onGitlab(task.id)}
                      onUnlinkGitlab={() => onUnlinkGitlab(task.id)}
                      onSave={(content) => onSave(task.id, content)}
                    />
                  ))}
                </ol>
              ) : board && board.tasks.length > 0 ? (
                <p className={styles.summary}>
                  No open tasks. Expand the plan or review Closed.
                </p>
              ) : (
                <p className={styles.summary}>
                  No tasks yet. Build the action plan to generate some.
                </p>
              )}
            </div>
          ) : archivedTasks.length > 0 ? (
            <ol className={reco.recoTaskList}>
              {archivedTasks.map((task) => (
                <ArchivedTaskCard
                  key={task.id}
                  task={task}
                  busy={updatingId === task.id}
                  onReopen={() => onReopen(task.id)}
                />
              ))}
            </ol>
          ) : (
            <p className={styles.summary}>No closed tasks yet.</p>
          )}
        </div>
      </section>
    </>
  );
}
