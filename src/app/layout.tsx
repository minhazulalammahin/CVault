import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeProvider } from "@/context/theme-context";
import { ScanQueueProvider } from "@/context/scan-queue-context";
import { AppShell } from "@/components/layout/app-shell";
import { PwaRegister } from "@/components/pwa-register";

export const metadata: Metadata = {
  title: "CVora — AI-Powered CV Scanner & Recruitment Platform",
  description:
    "Scan physical CVs with your mobile camera, extract structured candidate profiles offline with OCR, review and organize talent pipelines, and export formatted Excel spreadsheets.",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "CVora",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1d4ed8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased selection:bg-blue-600/15 selection:text-blue-900 dark:selection:bg-blue-400/20 dark:selection:text-blue-100">
        <PwaRegister />
        <ThemeProvider>
          <ScanQueueProvider>
            <AppShell>{children}</AppShell>
          </ScanQueueProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
