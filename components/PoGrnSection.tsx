"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { PackageCheck, Plus } from "lucide-react";

import { SectionCard, Spinner } from "./ui";
import { apiError, fetchPoReceipts } from "@/lib/api";
import { money, shortDate } from "@/lib/format";
import type { PoReceipts } from "@/lib/types";

const qtyLabel = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toLocaleString("en-IN", { maximumFractionDigits: 3 });

/**
 * On a purchase order's page: how much of each line has come in across its
 * GRNs, the GRNs themselves, and the button to record the next delivery.
 */
export default function PoGrnSection({ poId, cancelled }: { poId: string; cancelled: boolean }) {
  const [data, setData] = useState<PoReceipts | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    fetchPoReceipts(poId)
      .then((d) => {
        if (!stop) setData(d);
      })
      .catch((err) => {
        if (!stop) setError(apiError(err, "Could not load goods receipts"));
      });
    return () => {
      stop = true;
    };
  }, [poId]);

  const anyPending = !!data?.lines.some((l) => l.pendingQty > 0);

  return (
    <SectionCard
      title="Goods receipts (GRN)"
      icon={<PackageCheck size={16} />}
      description="What has arrived against this order"
      action={
        !cancelled &&
        anyPending && (
          <Link
            href={`/grns/new?po=${encodeURIComponent(poId)}`}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700"
          >
            <Plus size={15} />
            Create GRN
          </Link>
        )
      }
    >
      {error ? (
        <p className="text-sm text-rose-600">{error}</p>
      ) : !data ? (
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <Spinner /> Loading…
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                  <th className="w-12 py-2 pr-2 text-center font-medium">S.No</th>
                  <th className="px-3 py-2 font-medium">Item</th>
                  <th className="px-3 py-2 text-right font-medium">Ordered</th>
                  <th className="px-3 py-2 text-right font-medium">Accepted</th>
                  <th className="px-3 py-2 text-right font-medium">Rejected</th>
                  <th className="py-2 pl-3 text-right font-medium">Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {data.lines.map((l) => (
                  <tr key={l.poItemId}>
                    <td className="py-2 pr-2 text-center text-xs text-zinc-500">{l.label}</td>
                    <td className="px-3 py-2 text-zinc-800">{l.name}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {qtyLabel(l.orderedQty)} {l.unit}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-brand-700">
                      {qtyLabel(l.acceptedQty)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-rose-700">
                      {l.rejectedQty ? qtyLabel(l.rejectedQty) : "—"}
                    </td>
                    <td
                      className={clsx(
                        "py-2 pl-3 text-right font-medium tabular-nums",
                        l.pendingQty > 0 ? "text-amber-700" : "text-brand-700"
                      )}
                    >
                      {l.pendingQty > 0 ? qtyLabel(l.pendingQty) : "Received"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data.grns.length ? (
            <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
              {data.grns.map((g) => (
                <li key={g._id}>
                  <Link
                    href={`/grns/${encodeURIComponent(g._id)}`}
                    className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm hover:bg-brand-50/50"
                  >
                    <span className="font-mono font-semibold text-brand-700">GRN {g.grnNumber}</span>
                    <span className="text-zinc-500">{shortDate(g.date)}</span>
                    {g.invoiceNumber && <span className="text-zinc-500">Inv {g.invoiceNumber}</span>}
                    <span className="flex-1 text-zinc-600">
                      {g.items.length} line{g.items.length === 1 ? "" : "s"}
                      {g.totals.rejectedQty > 0 && (
                        <span className="text-rose-600"> · {qtyLabel(g.totals.rejectedQty)} rejected</span>
                      )}
                    </span>
                    <span className="font-medium tabular-nums text-zinc-800">
                      {money(g.totals.acceptedValue, true)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-zinc-500">
              Nothing received yet.
              {!cancelled && " Use Create GRN when the goods arrive."}
            </p>
          )}
        </div>
      )}
    </SectionCard>
  );
}
