import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { frameworkById, frameworks } from "@/lib/data/catalog";
import { FrameworkDetail } from "@/features/frameworks/detail";

export function generateStaticParams() {
  return frameworks.map((f) => ({ id: f.id }));
}

export async function generateMetadata(props: PageProps<"/frameworks/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  return { title: frameworkById(id)?.name ?? "Framework" };
}

export default async function Page(props: PageProps<"/frameworks/[id]">) {
  const { id } = await props.params;
  if (!frameworkById(id)) notFound();
  return <FrameworkDetail id={id} />;
}
