import type { Metadata } from "next";
import { Suspense } from "react";
import { PurpleTeam } from "@/features/purple/purple";

export const metadata: Metadata = { title: "Security validation" };

export default function Page() {
  return (
    <Suspense>
      <PurpleTeam />
    </Suspense>
  );
}
