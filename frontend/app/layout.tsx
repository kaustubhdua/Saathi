import type { Metadata } from "next";
import { Anek_Devanagari } from "next/font/google";
import Link from "next/link";
import { AudioLines } from "lucide-react";
import NavLinks from "../components/NavLinks";
import "./globals.css";

// One family drawn for both scripts, so a Hindi line and an English line have the same weight.
const anek = Anek_Devanagari({ subsets: ["devanagari", "latin"], axes: ["wdth"], display: "swap", variable: "--font-saathi" });
const description = "Say what is stuck in Hindi, Haryanvi or English. Saathi finds which government record is holding it up, tells you what to do first, and keeps track until there is proof.";
export const metadata: Metadata = {
  title: "Saathi: find what is holding up your government work",
  description,
  icons: "/icon.svg",
  openGraph: { title: "Saathi: find what is holding up your government work", description, type: "website" },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={anek.variable}><body>
    <a className="skip" href="#content">Skip to content</a>
    <div className="wrap"><nav className="site-nav" aria-label="Main">
      <Link className="site-nav-brand" href="/" aria-label="Saathi home"><span><AudioLines size={20} aria-hidden="true" /></span>saathi</Link>
      <NavLinks />
    </nav></div>
    <div id="content" tabIndex={-1}>{children}</div>
  </body></html>;
}
