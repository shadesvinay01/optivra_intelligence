import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Optivra Intelligence — B2B Sales Intelligence",
  description:
    "Internal sales intelligence, lead discovery, website research, and pipeline automation platform for Optivra (https://optivra.in).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
