import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://thinksy.id"),
  title: "THINKSY - LMS Kurikulum Merdeka",
  description:
    "Platform pendamping belajar mandiri Kurikulum Merdeka berbasis AI Sokratik, materi terstandar, dan ujian terpadu.",
  keywords: [
    "THINKSY",
    "Kurikulum Merdeka",
    "LMS Sekolah",
    "AI Sokratik",
    "Ujian Online",
  ],
  authors: [{ name: "THINKSY Team" }],
  openGraph: {
    title: "THINKSY - Platform Pembelajaran Terpadu",
    description:
      "Platform belajar mandiri dengan AI Sokratik, asesmen interaktif, dan pemantauan guru secara realtime.",
    siteName: "THINKSY",
    images: [
      {
        url: "/icon.png",
        width: 512,
        height: 512,
        alt: "THINKSY Logo",
      },
    ],
    locale: "id_ID",
    type: "website",
  },
  icons: {
    icon: "/favicon.ico",
    apple: "/icon.png",
  },
};

import DemoRoleSwitcher from "@/components/demo/DemoRoleSwitcher";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className="font-sans h-full antialiased"
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <DemoRoleSwitcher />
      </body>
    </html>
  );
}
