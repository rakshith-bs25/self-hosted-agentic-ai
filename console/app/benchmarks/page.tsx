import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody } from "@/components/page";
import { MeasuredResults } from "@/features/results/measured-results";
import { Benchmarks } from "@/features/benchmarks/benchmarks";

export const metadata: Metadata = { title: "Benchmarks" };

export default function Page() {
  return (
    <Suspense>
      <Benchmarks />
      <PageBody className="pt-0">
        <MeasuredResults focus="benchmarks" />
      </PageBody>
    </Suspense>
  );
}
