import type { Metadata } from "next";
import { Suspense } from "react";
import { Environment } from "@/features/environment/environment";

export const metadata: Metadata = { title: "Panda GmbH" };

export default function Page() {
  return (
    <Suspense>
      <Environment />
    </Suspense>
  );
}
