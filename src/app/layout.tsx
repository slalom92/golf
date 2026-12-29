import type { Metadata } from "next";
import { Noto_Sans_KR, Sofia_Sans_Condensed } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { site } from "@/config/site";
import "./globals.css";

const body = Noto_Sans_KR({ variable: "--font-body", subsets: ["latin"], weight: ["400", "500", "700"] });
const figure = Sofia_Sans_Condensed({ variable: "--font-figure", subsets: ["latin"], weight: ["700", "800"] });

export const metadata: Metadata = {
  title: { default: site.name, template: `%s | ${site.name}` },
  description: site.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${body.variable} ${figure.variable}`}>
      <body>
        <SiteHeader />
        <main>{children}</main>
      </body>
    </html>
  );
}
