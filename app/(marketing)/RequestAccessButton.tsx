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

  function reset() {
    setName("");
    setCompany("");
    setEmail("");
    setSent(false);
  }

  function close() {
    setOpen(false);
    reset();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Email delivery comes later — UI only for now.
    setSent(true);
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
              "Thanks — we'll be in touch."
            ) : (
              <>
                Access is currently limited to invited members.
                <br />
                Tell us a bit about yourself to claim $5 credit.
              </>
            )
          }
          onClose={close}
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
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="request-access-form"
                  className={styles.requestAccessPrimary}
                >
                  Submit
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
                />
              </label>
            </form>
          )}
        </Modal>
      ) : null}
    </>
  );
}
