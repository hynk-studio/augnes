import type { Metadata } from "next";
import localFont from "next/font/local";
import { appearanceButton, appearanceScript } from "@/design/appearance";
import { skinStyle } from "@/design/skins";
import "./globals.css";
import "./continuities.css";
import "./workspace.css";

const interLatin = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  variable: "--font-continuities-inter",
  display: "swap",
  weight: "100 900",
  style: "normal",
  fallback: [
    "Apple SD Gothic Neo",
    "Noto Sans CJK KR",
    "Malgun Gothic",
    "Segoe UI",
    "system-ui",
    "sans-serif",
  ],
  adjustFontFallback: false,
  preload: false,
});

export const metadata: Metadata = {
  title: "Augnes",
  description: "Local project continuity, evidence, and review",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceScript("local") }} />
        <style>{skinStyle}</style>
      </head>
      <body className={interLatin.variable}>
        {/* Standalone tools outside ProductShell still share this browser preference. */}
        <div className="utility-appearance" dangerouslySetInnerHTML={{ __html: appearanceButton }} />
        {children}
      </body>
    </html>
  );
}
