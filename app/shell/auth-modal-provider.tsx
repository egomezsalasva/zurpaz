"use client";

import { useClerk, useSignIn } from "@clerk/nextjs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  type FormEvent,
  type ReactNode,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
} from "react";
import { Modal } from "@/features/shared/modal/Modal";
import shared from "@/features/shared/shared.module.css";
import { POST_AUTH_PATH } from "@/lib/workspace/post-auth-path";
import styles from "./auth-modal.module.css";

const CHOOSE_ORG_TASK_PATH = "/session-tasks/choose-organization" as const;

function goTo(router: ReturnType<typeof useRouter>, url: string) {
  if (url.startsWith("http")) {
    window.location.assign(url);
  } else {
    router.replace(url);
  }
}

type AuthModalContextValue = {
  openSignIn: () => void;
  close: () => void;
};

const AuthModalContext = createContext<AuthModalContextValue | null>(null);

export function useAuthModal() {
  const value = useContext(AuthModalContext);
  if (!value) {
    throw new Error("useAuthModal must be used within AuthModalProvider");
  }
  return value;
}

export function AuthModalProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  const openSignIn = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);

  const value = useMemo(() => ({ openSignIn, close }), [openSignIn, close]);

  return (
    <AuthModalContext.Provider value={value}>
      {children}
      <Suspense fallback={null}>
        <AuthQueryOpener />
      </Suspense>
      {open ? <SignInModal onClose={close} /> : null}
    </AuthModalContext.Provider>
  );
}

function AuthQueryOpener() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { openSignIn } = useAuthModal();

  const syncFromQuery = useEffectEvent(() => {
    if (searchParams.get("auth") !== "sign-in") return;
    openSignIn();
    const next = new URLSearchParams(searchParams.toString());
    next.delete("auth");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  });

  useEffect(() => {
    syncFromQuery();
  }, [searchParams, syncFromQuery]);

  return null;
}

function SignInModal({ onClose }: { onClose: () => void }) {
  const { signIn, errors, fetchStatus } = useSignIn();
  const { setActive } = useClerk();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const busy = fetchStatus === "fetching";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!signIn) {
      setFormError("Sign-in is not ready yet. Try again.");
      return;
    }

    const { error } = await signIn.password({
      identifier: username.trim(),
      password,
    });

    if (error) return;

    if (signIn.status === "complete") {
      await signIn.finalize({
        navigate: async ({ session, decorateUrl }) => {
          const taskKey = session?.currentTask?.key;
          if (taskKey === "choose-organization") {
            const existingOrgId =
              session?.user?.organizationMemberships?.[0]?.organization?.id;
            // Already has an org — activate it and skip the setup page.
            if (existingOrgId) {
              await setActive({ organization: existingOrgId });
              goTo(router, decorateUrl(POST_AUTH_PATH));
              return;
            }
            goTo(router, decorateUrl(CHOOSE_ORG_TASK_PATH));
            return;
          }

          if (session?.currentTask) return;

          goTo(router, decorateUrl(POST_AUTH_PATH));
        },
      });
      onClose();
      return;
    }

    if (
      signIn.status === "needs_second_factor" ||
      signIn.status === "needs_client_trust"
    ) {
      setFormError(
        "Extra verification is required for this account. Contact support if you need help signing in.",
      );
      return;
    }

    setFormError("Could not complete sign-in. Check username and password.");
  }

  const globalMessage = errors?.global?.[0]?.message ?? formError;

  return (
    <Modal
      title="Sign In"
      titleId="zurpaz-sign-in-title"
      copy={
        <>
          Zurpaz is currently invite-only.
          <br />
          Use the username and password you were given.
        </>
      }
      onClose={onClose}
      closeDisabled={busy}
      actions={
        <button
          type="submit"
          form="zurpaz-sign-in-form"
          className={shared.modalPrimary}
          disabled={busy}
        >
          {busy ? "Signing in…" : "Sign In"}
        </button>
      }
    >
      <form
        id="zurpaz-sign-in-form"
        className={styles.form}
        onSubmit={onSubmit}
      >
        <div className={styles.field}>
          <label htmlFor="zurpaz-username">Username</label>
          <input
            id="zurpaz-username"
            name="username"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
            disabled={busy}
          />
          {errors?.fields?.identifier?.message ? (
            <p className={styles.error}>{errors.fields.identifier.message}</p>
          ) : null}
        </div>
        <div className={styles.field}>
          <label htmlFor="zurpaz-password">Password</label>
          <input
            id="zurpaz-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            disabled={busy}
          />
          {errors?.fields?.password?.message ? (
            <p className={styles.error}>{errors.fields.password.message}</p>
          ) : null}
        </div>
        {globalMessage ? (
          <p className={styles.globalError}>{globalMessage}</p>
        ) : null}
      </form>
    </Modal>
  );
}
