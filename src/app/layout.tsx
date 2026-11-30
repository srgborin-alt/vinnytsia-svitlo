import type { Metadata, Viewport } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Коли світло — Вінниця",
  description:
    "Графік відключень електроенергії у Вінниці та Вінницькій області: черги, час без світла, статус зараз і сповіщення.",
  applicationName: "Коли світло — Вінниця",
};

export const viewport: Viewport = {
  themeColor: "#0b1020",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="uk">
      <body>{children}</body>
    </html>
  );
}
