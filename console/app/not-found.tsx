import Link from "next/link";
import { LogoMark } from "@/components/shell/logo";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 text-center">
      <LogoMark size={36} />
      <h1 className="text-lg font-semibold">Page not found</h1>
      <p className="max-w-sm text-xs text-muted">This route does not exist in Purple Lab. Use the sidebar or press Ctrl K to search.</p>
      <Link href="/" className="text-xs text-accent-text hover:underline">Back to overview</Link>
    </div>
  );
}
