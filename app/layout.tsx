import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import { Sidenav } from "@/app/sidenav";
import "./globals.css";
import styles from "./page.module.css";

const suisse = localFont({
  src: "../public/fonts/SuisseIntl-Regular.woff",
  weight: "400",
  style: "normal",
  variable: "--font-suisse",
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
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
            <div className={styles.content}>
              <div className={styles.panel}>{children}</div>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
