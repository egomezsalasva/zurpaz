"use client";

import { RecurringIcon } from "@/features/shared/icons/RecurringIcon";
import {
  scheduleLabel,
  type ScheduleCadence,
} from "@/features/shared/schedule/schedule";
import { ArchivedTaskCard } from "@/features/recommendations/action-plan/task/ArchivedTaskCard";
import { TaskCard } from "@/features/recommendations/action-plan/task/TaskCard";
import { ActionRequirementsGuide } from "@/features/shared/ActionRequirementsGuide";
import {
  DisabledActionTip,
  type ActionRequirement,
} from "@/features/shared/DisabledActionTip";
import { SoftActionTip } from "@/features/shared/SoftActionTip";
import { SlidingTabList } from "@/features/shared/SlidingTabList";
import type {
  OverallRecommendationBoard,
  RecommendationTask,
} from "@/lib/overall-recommendation-fields";
import styles from "@/app/page.module.css";
import reco from "@/features/recommendations/recommendations.module.css";

export function ActionPlan({
  listTab,
  board,
  openTasks,
  archivedTasks,
  busyExpand,
  discovering,
  updatingId,
  gitlabReady,
  schedule,
  actionPlanReady,
  actionPlanRequirements,
  hasBrandDomain,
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
  board: OverallRecommendationBoard | null;
  openTasks: RecommendationTask[];
  archivedTasks: RecommendationTask[];
  busyExpand: boolean;
  discovering: boolean;
  updatingId: string | null;
  gitlabReady: boolean;
  schedule: ScheduleCadence;
  actionPlanReady: boolean;
  actionPlanRequirements: ActionRequirement[];
  hasBrandDomain: boolean;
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
  const scheduleDisabled = !actionPlanReady;
  const expandBlocked = !actionPlanReady;
  const expandDisabled = expandBlocked || busyExpand || discovering;
  const domainTipActive = actionPlanReady && !hasBrandDomain;

  return (
    <>
      <div className={reco.recoTabActions}>
        <DisabledActionTip
          action="schedule updates"
          requirements={actionPlanRequirements}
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
        <SoftActionTip
          active={domainTipActive}
          message="Add your brand domain to get website improvement recommendations."
          href="/settings/brand"
          linkLabel="Add domain"
        >
          <DisabledActionTip
            action={
              isFirstBuild ? "build an action plan" : "expand the action plan"
            }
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
        </SoftActionTip>
      </div>

      <section className={reco.recoPanel}>
        <SlidingTabList
          activeKey={listTab}
          aria-label="Action plan lists"
          className={styles.answerTabs}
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
        </SlidingTabList>

        <div className={reco.recoSection} role="tabpanel">
          {!actionPlanReady ? (
            <div className={reco.emptyStepsCard}>
              <ActionRequirementsGuide
                action="build an action plan"
                requirements={actionPlanRequirements}
                tone="onLight"
              />
            </div>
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
