"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import IndentForm from "@/components/IndentForm";
import { fetchIndentOptions } from "@/lib/api";
import type { IndentOptions } from "@/lib/types";

export default function NewIndentClient() {
  const [options, setOptions] = useState<IndentOptions | null>(null);

  // Suggestions only - the form works fine if this request fails.
  useEffect(() => {
    fetchIndentOptions()
      .then(setOptions)
      .catch(() => setOptions(null));
  }, []);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center gap-3">
        <Link
          href="/indents"
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <ArrowLeft size={15} />
          Back to indents
        </Link>
        <div>
          <h2 className="text-base font-semibold text-zinc-800">New indent</h2>
          <p className="text-xs text-zinc-500">
            The indent number is assigned automatically when you save.
          </p>
        </div>
      </div>

      <IndentForm options={options} />
    </div>
  );
}
