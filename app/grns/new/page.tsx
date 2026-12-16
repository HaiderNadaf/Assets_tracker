import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import GrnForm from "@/components/GrnForm";

export const metadata = { title: "Create GRN - AssetTrack" };

/** `?po=<PO id>` comes from a PO's own "Create GRN" button; without it, pick one. */
export default async function NewGrnPage({
  searchParams,
}: {
  searchParams: Promise<{ po?: string | string[] }>;
}) {
  const { po } = await searchParams;
  const poId = Array.isArray(po) ? po[0] : po;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-4 flex items-center gap-3">
        <Link
          href="/grns"
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <ArrowLeft size={15} />
          Back to GRNs
        </Link>
        <div>
          <h2 className="text-base font-semibold text-zinc-800">New goods receipt note</h2>
          <p className="text-xs text-zinc-500">
            Record a delivery against a purchase order. The GRN number is assigned when you save.
          </p>
        </div>
      </div>
      <GrnForm poId={poId ?? null} />
    </div>
  );
}
