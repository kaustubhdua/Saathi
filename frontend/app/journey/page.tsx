import type { Metadata, Viewport } from "next";
import Journey from "./Journey";
import "./journey.css";

export const metadata: Metadata = {
  title: "Saathi: finish your government work",
  description: "Say what is stuck in Hindi, Haryanvi or English. Saathi finds what comes first, with official sources, and keeps track until there is a result.",
  manifest: "/journey.webmanifest",
};
export const viewport: Viewport = { themeColor: "#183d32" };

export default function Page() { return <Journey />; }
