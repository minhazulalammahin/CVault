import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeProvider } from "@/context/theme-context";
import { ScanQueueProvider } from "@/context/scan-queue-context";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = {
  title: "CV Scanner AI — Offline-First Recruitment & Resume Extraction",
  description:
    "Scan physical CVs with your mobile camera, extract structured candidate profiles offline with OCR, review and organize records, and export to Excel.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#1e40af",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          <ScanQueueProvider>
            <AppShell>{children}</AppShell>
          </ScanQueueProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

