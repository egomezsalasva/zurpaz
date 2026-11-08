import { AutoActivateOrg } from "./auto-activate-org";
import styles from "../session-tasks.module.css";

export default function ChooseOrganizationTaskPage() {
  return (
    <main className={styles.frame}>
      <p className={styles.brand}>Zurpaz</p>
      <div className={styles.copy}>
        <AutoActivateOrg />
      </div>
    </main>
  );
}
