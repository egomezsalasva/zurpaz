import { Geist_Mono } from "next/font/google";
import localFont from "next/font/local";

export const suisse = localFont({
  src: "../../public/fonts/SuisseIntl-Regular.woff",
  weight: "400",
  style: "normal",
  variable: "--font-suisse",
  display: "swap",
});

export const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});
