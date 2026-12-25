import type { Metadata } from "next";
import { Suspense } from "react";
import { Benchmarks } from "@/features/benchmarks/benchmarks";

export const metadata: Metadata = { title: "Benchmarks" };

export default function Page() {
  return (
    <Suspense>
      <Benchmarks />
    </Suspense>
  );
}
