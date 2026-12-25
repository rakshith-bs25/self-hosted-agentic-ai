import type { Metadata } from "next";
import { Suspense } from "react";
import { Infrastructure } from "@/features/infrastructure/infrastructure";

export const metadata: Metadata = { title: "Infrastructure" };

export default function Page() {
  return (
    <Suspense>
      <Infrastructure />
    </Suspense>
  );
}
