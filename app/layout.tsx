import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "SehatLink — Your health, in your hands",
  description: "Patient-controlled healthcare record sharing"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
