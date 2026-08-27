import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "2026 Fantasy Draft Assistant",
  description: "Live decision support for a 14-team slot-4 fantasy football draft."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
