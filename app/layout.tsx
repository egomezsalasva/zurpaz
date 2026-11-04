import { CreditsProvider } from "@/app/credits-provider";
import { geistMono, suisse } from "@/app/fonts";
import { Sidenav } from "@/app/sidenav";
import { Topbar } from "@/app/topbar";
import { readCredits } from "@/lib/credits";
import "@/styles/globals.css";
import styles from "./page.module.css";

export const metadata = {
  title: "21 Analytics",
  description:
    "Share of ChatGPT, Perplexity, and Gemini answers that name 21 Analytics.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const credits = await readCredits();

  return (
    <html lang="en" className={`${suisse.variable} ${geistMono.variable}`}>
      <body>
        <div className={styles.page}>
          <div className={styles.shell}>
            <Sidenav />
            <CreditsProvider initial={credits}>
              <div className={styles.main}>
                <Topbar />
                <div className={styles.content}>
                  <div className={styles.panel}>{children}</div>
                </div>
              </div>
            </CreditsProvider>
          </div>
        </div>
      </body>
    </html>
  );
}
