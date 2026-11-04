import { answerMentionsAlias } from "@/lib/mentions";
import type { Run } from "@/lib/run-fields";
import { formatShare } from "@/lib/visibility";
import styles from "@/app/page.module.css";

export function Competitors({ runs, names }: { runs: Run[]; names: string[] }) {
  const answered = runs.filter((run) => run.status === "ok");

  if (names.length === 0) {
    return <p className={styles.summary}>No competitors yet.</p>;
  }

  return (
    <div className={styles.stack}>
      <p className={styles.summary}>
        Share of answers that name each competitor.
      </p>
      <ul className={styles.tagList}>
        {names.map((name) => {
          const mentioned = answered.filter((run) =>
            answerMentionsAlias(run.answer, name),
          ).length;
          return (
            <li key={name} className={styles.tagRow}>
              <span>{name}</span>
              <span className={styles.modelName}>
                {formatShare({ mentioned, total: answered.length })}
                {answered.length > 0
                  ? ` · ${mentioned} of ${answered.length}`
                  : ""}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
