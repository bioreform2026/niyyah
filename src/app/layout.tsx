import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter/opsz.css";
import "@fontsource-variable/newsreader";
import "@fontsource/amiri/arabic-400.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Niyyah", template: "%s · Niyyah" },
  description: "Intentions, outcomes and the day, for the BioReform team.",
  appleWebApp: { capable: true, title: "Niyyah", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: "#F3F6F4", interactiveWidget: "resizes-content", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
