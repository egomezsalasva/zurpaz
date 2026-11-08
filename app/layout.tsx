import { ClerkProvider } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { AuthModalProvider } from "@/app/auth-modal-provider";
import { geistMono, suisse } from "@/app/fonts";
import "@/styles/globals.css";

export const metadata = {
  title: "Zurpaz",
  description: "See how often ChatGPT, Perplexity, and Gemini name your brand.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${suisse.variable} ${geistMono.variable}`}>
      <body>
        <ClerkProvider>
          <AuthModalProvider>{children}</AuthModalProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
