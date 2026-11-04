import { Breadcrumb } from "@/app/breadcrumb";
import { geistMono, suisse } from "@/app/fonts";
import { Sidenav } from "@/app/sidenav";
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
            <Sidenav />
            <div className={styles.main}>
              <Breadcrumb />
              <div className={styles.content}>
                <div className={styles.panel}>{children}</div>
              </div>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
