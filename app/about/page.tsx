import type { Metadata } from "next";
import AboutClient from "./AboutClient";

export const metadata: Metadata = {
  title: "About | CER Energy Dashboard",
  description: "How the forecasts are built, where the data comes from, and what it doesn't prove.",
};

export default function AboutPage() {
  return <AboutClient />;
}
