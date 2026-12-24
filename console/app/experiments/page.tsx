import type { Metadata } from "next";
import { Suspense } from "react";
import { Experiments } from "@/features/experiments/experiments";

export const metadata: Metadata = { title: "Experiments" };

export default function Page() {
  return (
    <Suspense>
      <Experiments />
    </Suspense>
  );
}
