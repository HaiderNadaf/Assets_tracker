"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import clsx from "clsx";
import toast from "react-hot-toast";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  DoorOpen,
  Eye,
  Plus,
  RefreshCw,
  Search,
  TriangleAlert,
} from "lucide-react";

import Modal from "./Modal";
import GatePassForm from "./GatePassForm";
import { Badge, Button, Card, EmptyState, Field, Select } from "./ui";
import { ENTITY_STYLES, shortDate } from "@/lib/format";
import {
  apiError,
  createGatePass,
  fetchGatePassSummary,
  fetchGatePasses,
  type GatePassInput,
} from "@/lib/api";
import { ENTITIES, type GatePass, type GatePassSummary } from "@/lib/types";

/** Colours for the one thing the gate book is really asked: is it back yet? */
export const PASS_STATUS_STYLES: Record<GatePass["status"], string> = {
  Open: "bg-sky-100 text-sky-800 ring-sky-200",
  "Partly returned": "bg-amber-100 text-amber-800 ring-amber-200",
  Returned: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  Overdue: "bg-rose-100 text-rose-700 ring-rose-200",
  Closed: "bg-zinc-100 text-zinc-600 ring-zinc-200",
};

export default function GatePassTable() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [rows, setRows] = useState<GatePass[]>([]);
  const [summary, setSummary] = useState<GatePassSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);

  const entity = searchParams.get("entity") ?? "";
  const direction = searchParams.get("direction") ?? "";
  const status = searchParams.get("status") ?? "";
  const urlSearch = searchParams.get("search") ?? "";
  const [searchText, setSearchText] = useState(urlSearch);

  const applyParams = useCallback(
    (patch: Record<string, string | undefined>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (!v) next.delete(k);
        else next.set(k, v);
      }
      router.replace(`/gate-passes${next.toString() ? `?${next}` : ""}`, { scroll: false });
    },
    [router, searchParams]
  );

  useEffect(() => {
    if (searchText === urlSearch) return;
    const t = setTimeout(() => applyParams({ search: searchText }), 300);
    return () => clearTimeout(t);
  }, [searchText, urlSearch, applyParams]);

  const reload = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchGatePasses({ entity, direction, status, search: urlSearch }),
      fetchGatePassSummary(entity || undefined),
    ])
      .then(([list, sum]) => {
        if (cancelled) return;
        setRows(list);
        setSummary(sum);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(apiError(err, "Could not load the gate book"));
        setRows([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [entity, direction, status, urlSearch, reloadKey]);

  async function save(payload: GatePassInput) {
    setSaving(true);
    try {
      await createGatePass(payload);
      toast.success("Gate pass issued");
      setCreating(false);
      reload();
    } catch (err) {
      toast.error(apiError(err, "Could not issue the pass"));
    } finally {
      setSaving(false);
    }
  }

  const stat = (label: string, value: string, tone?: "warn" | "bad") => (
    <div className="rounded-lg border border-zinc-200 bg-white px-4 py-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p
        className={clsx(
          "mt-0.5 text-lg font-semibold tabular-nums",
          tone === "warn" && "text-amber-600",
          tone === "bad" && "text-rose-600",
          !tone && "text-zinc-900"
        )}
      >
        {value}
      </p>
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stat("Passes", String(summary.total))}
          {stat("Going out", String(summary.outward))}
          {stat(
            "Still outside",
            String(summary.stillOutCount),
            summary.stillOutCount ? "warn" : undefined
          )}
          {stat("Overdue", String(summary.overdueCount), summary.overdueCount ? "bad" : undefined)}
        </div>
      )}

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={reload}
            aria-label="Refresh"
            className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-600 hover:bg-zinc-50"
          >
            <RefreshCw size={16} className={clsx(loading && "animate-spin")} />
          </button>

          <Button onClick={() => setCreating(true)}>
            <Plus size={16} />
            New pass
          </Button>

          <div className="relative min-w-[220px] flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search by pass no, party, vehicle, item…"
              className="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-9 pr-3 text-sm outline-none transition placeholder:text-zinc-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <Field label="">
            <Select value={entity} onChange={(e) => applyParams({ entity: e.target.value })}>
              <option value="">Both companies</option>
              {ENTITIES.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="">
            <Select value={direction} onChange={(e) => applyParams({ direction: e.target.value })}>
              <option value="">In and out</option>
              <option value="outward">Going out</option>
              <option value="inward">Coming in</option>
            </Select>
          </Field>

          <button
            type="button"
            onClick={() => applyParams({ status: status === "pending" ? undefined : "pending" })}
            className={clsx(
              "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium",
              status === "pending"
                ? "border-amber-300 bg-amber-50 text-amber-800"
                : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
            )}
          >
            <DoorOpen size={15} />
            Still outside
          </button>

          <button
            type="button"
            onClick={() => applyParams({ status: status === "overdue" ? undefined : "overdue" })}
            className={clsx(
              "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium",
              status === "overdue"
                ? "border-rose-300 bg-rose-50 text-rose-700"
                : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
            )}
          >
            <TriangleAlert size={15} />
            Overdue
          </button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[950px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-brand-50/80 text-left">
                {["Pass", "Date", "Party", "Items", "Due back", "Status", ""].map((h, i) => (
                  <th
                    key={h || i}
                    className={clsx(
                      "whitespace-nowrap px-3 py-2.5 text-xs font-semibold text-zinc-700",
                      i === 3 && "text-right"
                    )}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-zinc-100">
              {loading && rows.length === 0 ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 7 }).map((__, j) => (
                      <td key={j} className="px-3 py-2.5">
                        <div className="h-4 w-full animate-pulse rounded bg-zinc-100" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    {error ? (
                      <EmptyState
                        title="Could not load the gate book"
                        description={error}
                        action={
                          <Button variant="secondary" onClick={reload}>
                            <RefreshCw size={15} />
                            Try again
                          </Button>
                        }
                      />
                    ) : (
                      <EmptyState
                        icon={<DoorOpen size={40} />}
                        title={status ? "Nothing matches" : "The gate book is empty"}
                        description={
                          status
                            ? "Nothing is outstanding under this filter."
                            : "Record anything leaving or entering the property — equipment out for repair, empties back to a vendor, deliveries in."
                        }
                        action={
                          !status && (
                            <Button onClick={() => setCreating(true)}>
                              <Plus size={16} />
                              New pass
                            </Button>
                          )
                        }
                      />
                    )}
                  </td>
                </tr>
              ) : (
                rows.map((p) => (
                  <tr key={p._id} className="transition hover:bg-brand-50/40">
                    <td className="px-3 py-2.5">
                      <Link
                        href={`/gate-passes/${encodeURIComponent(p._id)}`}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-brand-700 hover:underline"
                      >
                        {p.direction === "outward" ? (
                          <ArrowUpFromLine size={13} className="text-amber-600" />
                        ) : (
                          <ArrowDownToLine size={13} className="text-emerald-600" />
                        )}
                        {p.passNumber}
                      </Link>
                      <div className="mt-0.5">
                        <Badge className={ENTITY_STYLES[p.entity] ?? ""}>{p.entity}</Badge>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-3 py-2.5 text-zinc-600">
                      {shortDate(p.passDate)}
                    </td>

                    <td className="px-3 py-2.5">
                      <p className="truncate font-medium text-zinc-800">{p.partyName || "—"}</p>
                      <p className="truncate text-[11px] text-zinc-500">
                        {[p.purpose, p.vehicleNumber].filter(Boolean).join(" · ")}
                      </p>
                    </td>

                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-zinc-700">
                      {p.itemCount}
                      <span className="ml-1 text-xs text-zinc-400">
                        ({p.totalQuantity} qty)
                      </span>
                      {p.pendingQuantity > 0 && (
                        <p className="text-[11px] text-amber-700">{p.pendingQuantity} still out</p>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-3 py-2.5 text-zinc-600">
                      {p.returnable ? shortDate(p.expectedReturnDate) || "—" : "—"}
                    </td>

                    <td className="px-3 py-2.5">
                      <Badge className={PASS_STATUS_STYLES[p.status]}>{p.status}</Badge>
                    </td>

                    <td className="px-3 py-2.5 text-center">
                      <Link
                        href={`/gate-passes/${encodeURIComponent(p._id)}`}
                        title="Open"
                        className="inline-block rounded-md p-1.5 text-zinc-500 hover:bg-brand-100 hover:text-brand-700"
                      >
                        <Eye size={16} />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={creating}
        title="New gate pass"
        onClose={() => setCreating(false)}
        width="max-w-6xl"
      >
        <GatePassForm saving={saving} onCancel={() => setCreating(false)} onSave={save} />
      </Modal>
    </div>
  );
}
