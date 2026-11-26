import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/onest";
import "@fontsource/amiri/arabic-400.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Niyyah", template: "%s · Niyyah" },
  description: "Intentions, outcomes and the day, for the BioReform team.",
  appleWebApp: { capable: true, title: "Niyyah", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: "#1C4A32" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
