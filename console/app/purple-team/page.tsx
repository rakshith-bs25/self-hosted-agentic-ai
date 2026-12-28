import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody } from "@/components/page";
import { MeasuredResults } from "@/features/results/measured-results";
import { PurpleTeam } from "@/features/purple/purple";

export const metadata: Metadata = { title: "Security validation" };

export default function Page() {
  return (
    <Suspense>
      <PurpleTeam />
      <PageBody className="pt-0">
        <MeasuredResults focus="security" />
      </PageBody>
    </Suspense>
  );
}
