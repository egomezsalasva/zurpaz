"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/features/shared/modal/Modal";
import styles from "./marketing.module.css";

export function RequestAccessButton() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function reset() {
    setName("");
    setCompany("");
    setEmail("");
    setSent(false);
    setSubmitting(false);
    setError("");
  }

  function close() {
    setOpen(false);
    reset();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/request-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, company, email }),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof data === "object" &&
          data !== null &&
          typeof (data as { error?: unknown }).error === "string"
            ? (data as { error: string }).error
            : "Could not send request.";
        setError(message);
        return;
      }
      setSent(true);
    } catch {
      setError("Could not send request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={styles.headerCtaSecondary}
        onClick={() => setOpen(true)}
      >
        Request Access
      </button>
      {open ? (
        <Modal
          title="Request Access"
          titleId="request-access-title"
          copy={
            sent ? (
              "Thanks, we'll be in touch."
            ) : (
              <>
                Access is currently limited to invited members.
                <br />
                Tell us a bit about yourself to claim $5 credit.
              </>
            )
          }
          onClose={close}
          closeDisabled={submitting}
          actions={
            sent ? (
              <button
                type="button"
                className={styles.requestAccessPrimary}
                onClick={close}
              >
                Close
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className={styles.requestAccessSecondary}
                  onClick={close}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="request-access-form"
                  className={styles.requestAccessPrimary}
                  disabled={submitting}
                >
                  {submitting ? "Sending…" : "Submit"}
                </button>
              </>
            )
          }
        >
          {sent ? null : (
            <form
              id="request-access-form"
              className={styles.requestAccessForm}
              onSubmit={onSubmit}
            >
              <label className={styles.requestAccessField}>
                <span>Name</span>
                <input
                  className={styles.requestAccessInput}
                  name="name"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={submitting}
                />
              </label>
              <label className={styles.requestAccessField}>
                <span>Company name</span>
                <input
                  className={styles.requestAccessInput}
                  name="company"
                  autoComplete="organization"
                  required
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  disabled={submitting}
                />
              </label>
              <label className={styles.requestAccessField}>
                <span>Email</span>
                <input
                  className={styles.requestAccessInput}
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                />
              </label>
              {error ? (
                <p className={styles.requestAccessError}>{error}</p>
              ) : null}
            </form>
          )}
        </Modal>
      ) : null}
    </>
  );
}
