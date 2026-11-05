import { Suspense, type ReactNode } from "react";
import { CreditsProvider } from "@/app/credits-provider";
import { geistMono, suisse } from "@/app/fonts";
import { Sidenav } from "@/app/sidenav";
import { Topbar } from "@/app/topbar";
import { DEFAULT_CREDITS, type Credits } from "@/lib/credit-fields";
import { readCredits } from "@/lib/credits";
import "@/styles/globals.css";
import styles from "./page.module.css";

export const metadata = {
  title: "21 Analytics",
  description:
    "Share of ChatGPT, Perplexity, and Gemini answers that name 21 Analytics.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${suisse.variable} ${geistMono.variable}`}>
      <body>
        <div className={styles.page}>
          <div className={styles.shell}>
            <Suspense fallback={null}>
              <Sidenav />
            </Suspense>
            <Suspense
              fallback={
                <MainShell credits={DEFAULT_CREDITS}>{children}</MainShell>
              }
            >
              <CreditsMain>{children}</CreditsMain>
            </Suspense>
          </div>
        </div>
      </body>
    </html>
  );
}

async function CreditsMain({ children }: { children: ReactNode }) {
  const credits = await readCredits();
  return <MainShell credits={credits}>{children}</MainShell>;
}

function MainShell({
  credits,
  children,
}: {
  credits: Credits;
  children: ReactNode;
}) {
  return (
    <CreditsProvider initial={credits}>
      <div className={styles.main}>
        <Topbar />
        <div className={styles.content}>
          <div className={styles.panel}>{children}</div>
        </div>
      </div>
    </CreditsProvider>
  );
}
