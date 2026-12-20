import type { Metadata, Viewport } from "next";
import { Anek_Latin, Red_Hat_Mono } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const sans = Anek_Latin({ subsets: ["latin"], display: "swap", variable: "--sans" });
const mono = Red_Hat_Mono({ subsets: ["latin"], display: "swap", variable: "--mono" });

export const metadata: Metadata = {
  title: "Context War",
  description: "Decides whether a student qualifies for a placement drive, and cites the records that prove it.",
};
export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
