import type { Metadata } from "next";
import EvGdpImpactClient from "./EvGdpImpactClient";

export const metadata: Metadata = {
  title: "EV Impact — CER Energy Dashboard",
  description: "Model how EV adoption could reduce oil import spending and what those savings could mean for a country's economy, plus historical oil prices and oil trade forecasts.",
};

export default function EvGdpImpactPage() {
  return <EvGdpImpactClient />;
}
