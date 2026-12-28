import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import { AtlasVoice } from "@/components/atlas";

export const metadata: Metadata = {
  title: "ListingLaunch — plan a listing's marketing in minutes",
  description:
    "Atlas plans a dated, multi-channel marketing campaign for a new real-estate listing — hooks, captions and a posting schedule, ready to use.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        {/* Atlas's live voice, mounted once so a call keeps going across pages */}
        <AtlasVoice />
        {/* Atlas's live voice (ElevenLabs Conversational AI). Public agent id only — see components/atlas.tsx */}
        <Script src="https://unpkg.com/@elevenlabs/convai-widget-embed" strategy="lazyOnload" />
      </body>
    </html>
  );
}
