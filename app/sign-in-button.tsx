"use client";

import type { ReactNode } from "react";
import { useAuthModal } from "@/app/auth-modal-provider";

export function SignInButton({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const { openSignIn } = useAuthModal();

  return (
    <button type="button" className={className} onClick={openSignIn}>
      {children}
    </button>
  );
}
