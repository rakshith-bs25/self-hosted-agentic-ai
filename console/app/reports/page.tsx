import type { Metadata } from "next";
import { Suspense } from "react";
import { Reports } from "@/features/reports/reports";

export const metadata: Metadata = { title: "Reports & evidence" };

export default function Page() {
  return (
    <Suspense>
      <Reports />
    </Suspense>
  );
}
