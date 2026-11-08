import Link from "next/link";
import { CheckMarkIcon } from "@/features/shared/icons/CheckMarkIcon";
import shared from "@/features/shared/shared.module.css";

export type ActionRequirement = {
  label: string;
  done: boolean;
  /** Where to set this up when incomplete. Omit when the user is already there. */
  href?: string;
};

export function ActionRequirementsGuide({
  action,
  requirements,
  tone = "onDark",
}: {
  /** When omitted on light tone, intro is just “Complete these steps”. */
  action?: string;
  requirements: ActionRequirement[];
  /** Tip bubbles sit on dark; page empty states sit on light. */
  tone?: "onDark" | "onLight";
}) {
  const onLight = tone === "onLight";
  const intro = onLight
    ? action
      ? `Complete these steps to ${action}`
      : "Complete these steps"
    : `You need to do the following to ${action}:`;

  return (
    <div
      className={
        onLight
          ? shared.actionRequirementsGuideLight
          : shared.actionRequirementsGuide
      }
    >
      <p
        className={
          onLight
            ? shared.actionRequirementsIntroLight
            : shared.disabledActionTipIntro
        }
      >
        {intro}
      </p>
      <ul
        className={
          onLight
            ? shared.actionRequirementsListLight
            : shared.disabledActionTipList
        }
      >
        {requirements.map((requirement) => {
          const body = requirement.done ? (
            <span
              className={
                onLight
                  ? shared.actionRequirementsDoneLight
                  : shared.disabledActionTipDoneLabel
              }
            >
              {requirement.label}
            </span>
          ) : requirement.href ? (
            <Link
              href={requirement.href}
              className={
                onLight
                  ? shared.actionRequirementsLinkLight
                  : shared.disabledActionTipLink
              }
            >
              {requirement.label}
            </Link>
          ) : (
            <span
              className={
                onLight
                  ? shared.actionRequirementsPendingLight
                  : shared.disabledActionTipPending
              }
            >
              {requirement.label}
            </span>
          );

          return (
            <li
              key={`${requirement.href ?? ""}:${requirement.label}`}
              className={
                requirement.done
                  ? onLight
                    ? shared.actionRequirementsItemDoneLight
                    : shared.disabledActionTipItemDone
                  : onLight
                    ? shared.actionRequirementsItemLight
                    : shared.disabledActionTipItem
              }
            >
              <span
                className={
                  onLight
                    ? shared.actionRequirementsMarkLight
                    : shared.disabledActionTipMark
                }
              >
                <CheckMarkIcon size={onLight ? 16 : 14} />
              </span>
              {body}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
