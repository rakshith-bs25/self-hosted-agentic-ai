import type { Metadata } from "next";
import { Suspense } from "react";
import { RedTeam } from "@/features/red/red";

export const metadata: Metadata = { title: "Attack lab" };

export default function Page() {
  return (
    <Suspense>
      <RedTeam />
    </Suspense>
  );
}
