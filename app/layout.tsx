import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Musical Clock — a clock with a soundtrack",
  description: "A quiet analog clock. A song when the time is right. Line up your favorite time lyrics with the real clock.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
