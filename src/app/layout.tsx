import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: "LedgerLens — AI Document & Invoice Intelligence",
  description:
    "Automated invoice capture, deterministic math & duplicate reconciliation, and split-screen approval workflows for modern finance teams.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen font-sans antialiased selection:bg-indigo-500/20 selection:text-indigo-700 dark:selection:text-indigo-300">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
