import type { Metadata } from "next";
import { Figtree, IBM_Plex_Mono } from "next/font/google";
import { brand } from "@/lib/brand";
import "./globals.css";

const ui = Figtree({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
  variable: "--font-figtree",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${brand.name} Loyalty cards for small shops`,
  description:
    "A loyalty card in Apple Wallet and Google Wallet. No app, no paper card, no account. The first 100 visits are free.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
