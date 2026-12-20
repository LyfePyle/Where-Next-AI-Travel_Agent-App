import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { TripCartProvider } from "@/components/TripCartDrawer";
import { AuthProvider } from "@/contexts/AuthContext";
import { AppProvider } from "@/contexts/AppContext";
import GlobalNav from "@/components/GlobalNav";
import FeedbackButton from "@/components/FeedbackButton";
import AuthHashErrorRedirect from "@/components/auth/AuthHashErrorRedirect";
import PendingTripSaveResume from "@/components/auth/PendingTripSaveResume";
import AgeGate from "@/components/auth/AgeGate";
import { Analytics } from "@vercel/analytics/react";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const description =
  "Plan a day trip from home or a dream trip anywhere. Where Next suggests places, builds an itinerary, and links you out to book.";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.wherenextai.com"),
  title: {
    default: "Plan a trip with AI | Where Next",
    template: "%s | Where Next",
  },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "Where Next",
    title: "Plan a trip with AI | Where Next",
    description,
    url: "https://www.wherenextai.com",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Where Next" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Plan a trip with AI | Where Next",
    description,
    images: ["/og.png"],
  },
  verification: {
    other: { "p:domain_verify": "84364da6a11a20f2636386943290b3c6" },
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <AuthProvider>
          <AppProvider>
            <GlobalNav />
            <TripCartProvider>
              <AuthHashErrorRedirect />
              <PendingTripSaveResume />
              <AgeGate />
              {children}
              <FeedbackButton />
            </TripCartProvider>
          </AppProvider>
        </AuthProvider>
        <Analytics />
      </body>
    </html>
  );
}
