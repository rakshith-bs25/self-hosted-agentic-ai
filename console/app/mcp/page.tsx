import type { Metadata } from "next";
import { Suspense } from "react";
import { McpExplorer } from "@/features/mcp/mcp";

export const metadata: Metadata = { title: "MCP & tools" };

export default function Page() {
  return (
    <Suspense>
      <McpExplorer />
    </Suspense>
  );
}
