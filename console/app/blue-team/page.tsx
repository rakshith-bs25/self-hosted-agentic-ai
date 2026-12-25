import type { Metadata } from "next";
import { Suspense } from "react";
import { BlueTeam } from "@/features/blue/blue";

export const metadata: Metadata = { title: "Defence lab" };

export default function Page() {
  return (
    <Suspense>
      <BlueTeam />
    </Suspense>
  );
}
