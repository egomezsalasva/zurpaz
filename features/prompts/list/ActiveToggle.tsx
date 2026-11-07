"use client";

import { useFormStatus } from "react-dom";
import styles from "@/features/prompts/prompts.module.css";

export function ActiveToggle({ active }: { active: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={active ? `${styles.toggle} ${styles.toggleOn}` : styles.toggle}
      aria-pressed={active}
      aria-label={active ? "On" : "Off"}
      disabled={pending}
    >
      <span className={styles.toggleKnob} />
    </button>
  );
}
