import type { Metadata } from "next";
import EvForecastClient from "./EvForecastClient";

export const metadata: Metadata = {
  title: "EV Forecast | CER Energy Dashboard",
  description: "Historical battery electric vehicle (BEV) sales from 2010 across 50+ countries, projected through 2035 using CER's own logistic S-curve model.",
};

export default function EvForecastPage() {
  return <EvForecastClient />;
}
