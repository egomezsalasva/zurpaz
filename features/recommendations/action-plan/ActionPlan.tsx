"use client";

import styles from "@/app/shell/app-chrome.module.css";
import { ArchivedTaskCard } from "@/features/recommendations/action-plan/task/ArchivedTaskCard";
import { TaskCard } from "@/features/recommendations/action-plan/task/TaskCard";
import reco from "@/features/recommendations/recommendations.module.css";
import { ActionRequirementsGuide } from "@/features/shared/ActionRequirementsGuide";
import {
  type ActionRequirement,
  DisabledActionTip,
} from "@/features/shared/DisabledActionTip";
import { SlidingTabList } from "@/features/shared/SlidingTabList";
import { SoftActionTip } from "@/features/shared/SoftActionTip";
import type {
  OverallRecommendationBoard,
  RecommendationTask,
} from "@/lib/recommendations/overall-recommendation-fields";

export function ActionPlan({
  listTab,
  board,
  openTasks,
  archivedTasks,
  busyExpand,
  discovering,
  updatingId,
  actionPlanReady,
  actionPlanRequirements,
  hasBrandDomain,
  hasCredit,
  onExpand,
  onSetListTab,
  onDone,
  onClose,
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
  actionPlanReady: boolean;
  actionPlanRequirements: ActionRequirement[];
  hasBrandDomain: boolean;
  hasCredit: boolean;
  onExpand: () => void;
  onSetListTab: (tab: "open" | "closed") => void;
  onDone: (id: string) => void;
  onClose: (id: string) => void;
  onSave: (
    id: string,
    content: { title: string; why: string; action: string },
  ) => Promise<boolean>;
  onReopen: (id: string) => void;
}) {
  const isFirstBuild = !board || board.tasks.length === 0;
  const expandBlocked = !actionPlanReady || !hasCredit;
  const expandDisabled = expandBlocked || busyExpand || discovering;
  const domainTipActive = actionPlanReady && hasCredit && !hasBrandDomain;
  const tipRequirements = [
    ...actionPlanRequirements,
    { label: "Get credit", done: hasCredit },
  ];

  return (
    <>
      <div className={reco.recoTabActions}>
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
            requirements={tipRequirements}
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
                      onDone={() => onDone(task.id)}
                      onClose={() => onClose(task.id)}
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
