import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DeepCool Roof System | Live Prototype",
  description: "A live virtual prototype for monitoring DeepCool roof temperature, soil moisture, and misting pump status.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
