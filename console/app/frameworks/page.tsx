import type { Metadata } from "next";
import { Suspense } from "react";
import { Frameworks } from "@/features/frameworks/frameworks";

export const metadata: Metadata = { title: "Agent frameworks" };

export default function Page() {
  return (
    <Suspense>
      <Frameworks />
    </Suspense>
  );
}
