"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import GrnForm from "@/components/GrnForm";
import { Card, EmptyState, Spinner } from "@/components/ui";
import { apiError, fetchGrn } from "@/lib/api";
import type { Grn } from "@/lib/types";

export default function EditGrnClient({ id }: { id: string }) {
  const [grn, setGrn] = useState<Grn | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchGrn(id)
      .then((data) => {
        if (!cancelled) setGrn(data);
      })
      .catch((err) => {
        if (!cancelled) setError(apiError(err, "Could not load this GRN"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <Card className="flex items-center justify-center gap-3 p-16 text-zinc-500">
        <Spinner className="h-5 w-5" />
        Loading GRN...
      </Card>
    );
  }

  if (error || !grn) {
    return (
      <Card>
        <EmptyState
          icon={<TriangleAlert size={40} />}
          title="GRN not available"
          description={error ?? "This record may have been deleted."}
          action={
            <Link
              href="/grns"
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Back to GRNs
            </Link>
          }
        />
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-4 flex items-center gap-3">
        <Link
          href={`/grns/${encodeURIComponent(grn._id)}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <ArrowLeft size={15} />
          Back
        </Link>
        <div>
          <h2 className="text-base font-semibold text-zinc-800">
            Editing GRN <span className="font-mono text-brand-700">{grn.grnNumber}</span>
          </h2>
          <p className="text-xs text-zinc-500">
            PO {grn.poNumber} · {grn.supplierName}
          </p>
        </div>
      </div>
      <GrnForm grn={grn} />
    </div>
  );
}
