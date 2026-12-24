import type { Metadata } from "next";
import { Suspense } from "react";
import { TraceExplorer } from "@/features/traces/traces";

export const metadata: Metadata = { title: "Traces" };

export default function Page() {
  return (
    <Suspense>
      <TraceExplorer />
    </Suspense>
  );
}
