import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CREDEX — NTC Cashflow & Affordability Underwriting API",
  description:
    "Explainable, stateless bank statement & Account Aggregator underwriting API for 18+ New-to-Credit (NTC) borrowers. Zero external AI dependencies.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Barlow:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
