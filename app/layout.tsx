import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Sidenav } from "@/app/sidenav";
import "./globals.css";
import styles from "./page.module.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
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
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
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
