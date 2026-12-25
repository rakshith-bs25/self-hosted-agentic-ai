import type { Metadata } from "next";
import { Studio } from "@/features/studio/studio";

export const metadata: Metadata = { title: "Experiment Studio" };

export default function Page() {
  return <Studio />;
}
