"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import IndentForm from "@/components/IndentForm";
import { Card, EmptyState, Spinner } from "@/components/ui";
import { apiError, fetchIndent, fetchIndentOptions } from "@/lib/api";
import { indentTitle } from "@/lib/format";
import type { Indent, IndentOptions } from "@/lib/types";

export default function EditIndentClient({ id }: { id: string }) {
  const [indent, setIndent] = useState<Indent | null>(null);
  const [options, setOptions] = useState<IndentOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchIndent(id)
      .then((data) => {
        if (!cancelled) setIndent(data);
      })
      .catch((err) => {
        if (!cancelled) setError(apiError(err, "Could not load this indent"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    fetchIndentOptions()
      .then(setOptions)
      .catch(() => setOptions(null));
  }, []);

  if (loading) {
    return (
      <Card className="flex items-center justify-center gap-3 p-16 text-zinc-500">
        <Spinner className="h-5 w-5" />
        Loading indent...
      </Card>
    );
  }

  if (error || !indent) {
    return (
      <Card>
        <EmptyState
          icon={<TriangleAlert size={40} />}
          title="Indent not available"
          description={error ?? "This record may have been deleted."}
          action={
            <Link
              href="/indents"
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Back to indents
            </Link>
          }
        />
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center gap-3">
        <Link
          href={`/indents/${encodeURIComponent(indent._id)}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <ArrowLeft size={15} />
          Back
        </Link>
        <div>
          <h2 className="text-base font-semibold text-zinc-800">
            Editing indent <span className="font-mono text-brand-700">{indent.indentNumber}</span>
          </h2>
          <p className="text-xs text-zinc-500">{indentTitle(indent)}</p>
        </div>
      </div>

      <IndentForm indent={indent} options={options} />
    </div>
  );
}
