import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ListingLaunch — plan a listing's marketing in minutes",
  description:
    "Atlas plans a dated, multi-channel marketing campaign for a new real-estate listing — hooks, captions and a posting schedule, ready to use.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
