import Link from "next/link";
import type { Metadata } from "next";
import "mapbox-gl/dist/mapbox-gl.css";
import "./globals.css";
import "./product.css";
import { Shell } from "@/components/shell";
export const metadata: Metadata = {
  title: { default: "CommunityHub | Explore", template: "CommunityHub | %s" },
  description:
    "Discover local volunteering opportunities and community events.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
        <footer className="image-credits-link"><Link href="/image-credits" target="_blank" rel="noopener">Photo credits and licenses</Link></footer>
      </body>
    </html>
  );
}
