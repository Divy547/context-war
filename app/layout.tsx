import type { Metadata } from "next";
import { Anek_Latin } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const anek = Anek_Latin({ subsets: ["latin"], axes: ["wdth"], display: "swap" });

export const metadata: Metadata = {
  title: "Context War",
  description: "Decides whether a student qualifies for a placement drive, and cites the records that prove it.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className={anek.className}>{children}</body>
    </html>
  );
}
