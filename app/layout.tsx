import { ClerkProvider, RedirectToTasks } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { AuthModalProvider } from "@/app/shell/auth-modal-provider";
import { geistMono, suisse } from "@/app/shell/fonts";
import { POST_AUTH_PATH } from "@/lib/workspace/post-auth-path";
import "@/styles/globals.css";

export const metadata = {
  title: "Zurpaz",
  description: "See how often ChatGPT, Perplexity, and Gemini name your brand.",
};

const CHOOSE_ORG_TASK_PATH = "/session-tasks/choose-organization" as const;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${suisse.variable} ${geistMono.variable}`}>
      <body>
        <ClerkProvider
          taskUrls={{
            "choose-organization": CHOOSE_ORG_TASK_PATH,
          }}
          signInFallbackRedirectUrl={POST_AUTH_PATH}
          signUpFallbackRedirectUrl={POST_AUTH_PATH}
        >
          <RedirectToTasks />
          <AuthModalProvider>{children}</AuthModalProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
