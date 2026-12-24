import type { Metadata } from "next";
import { Suspense } from "react";
import { Models } from "@/features/models/models";

export const metadata: Metadata = { title: "Model registry" };

export default function Page() {
  return (
    <Suspense>
      <Models />
    </Suspense>
  );
}
