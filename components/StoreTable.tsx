"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import clsx from "clsx";
import toast from "react-hot-toast";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  Eye,
  IndianRupee,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  TriangleAlert,
} from "lucide-react";

import Modal from "./Modal";
import StoreItemForm from "./StoreItemForm";
import StockMovementForm from "./StockMovementForm";
import { Badge, Button, Card, EmptyState, Field, Select } from "./ui";
import { ENTITY_STYLES, money } from "@/lib/format";
import {
  addStockMovement,
  apiError,
  createStoreItem,
  fetchStoreItems,
  fetchStoreOptions,
  fetchStoreSummary,
  updateStoreItem,
  type MovementInput,
  type StoreItemInput,
} from "@/lib/api";
import {
  ENTITIES,
  type MovementKind,
  type StoreItem,
  type StoreOptions,
  type StoreSummary,
} from "@/lib/types";

/**
 * The store register: what is stocked, what it is worth, and what is running
 * out - with receiving and issuing a click away on each line, because that is
 * what a store manager spends the day doing.
 */
export default function StoreTable() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [rows, setRows] = useState<StoreItem[]>([]);
  const [summary, setSummary] = useState<StoreSummary | null>(null);
  const [options, setOptions] = useState<StoreOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [editing, setEditing] = useState<StoreItem | "new" | null>(null);
  const [savingItem, setSavingItem] = useState(false);
  const [moving, setMoving] = useState<{ item: StoreItem; kind: MovementKind } | null>(null);
  const [savingMove, setSavingMove] = useState(false);

  const entity = searchParams.get("entity") ?? "";
  const urlSearch = searchParams.get("search") ?? "";
  const lowOnly = searchParams.get("lowStock") === "true";
  const [searchText, setSearchText] = useState(urlSearch);

  const applyParams = useCallback(
    (patch: Record<string, string | undefined>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (!v) next.delete(k);
        else next.set(k, v);
      }
      router.replace(`/store${next.toString() ? `?${next}` : ""}`, { scroll: false });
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
      fetchStoreItems({
        entity,
        search: urlSearch,
        lowStock: lowOnly ? "true" : undefined,
      }),
      fetchStoreSummary(entity || undefined),
    ])
      .then(([items, sum]) => {
        if (cancelled) return;
        setRows(items);
        setSummary(sum);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(apiError(err, "Could not load the store"));
        setRows([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [entity, urlSearch, lowOnly, reloadKey]);

  useEffect(() => {
    fetchStoreOptions()
      .then(setOptions)
      .catch(() => setOptions(null));
  }, [reloadKey]);

  async function saveItem(payload: StoreItemInput) {
    setSavingItem(true);
    try {
      if (editing && editing !== "new") await updateStoreItem(editing._id, payload);
      else await createStoreItem(payload);
      toast.success(editing === "new" ? "Item added" : "Item updated");
      setEditing(null);
      reload();
    } catch (err) {
      toast.error(apiError(err, "Could not save the item"));
    } finally {
      setSavingItem(false);
    }
  }

  async function saveMovement(payload: MovementInput) {
    if (!moving) return;
    setSavingMove(true);
    try {
      const { item } = await addStockMovement(moving.item._id, payload);
      toast.success(
        payload.kind === "receipt"
          ? `Received — ${item.name} now ${item.currentStock} ${item.unit}`
          : payload.kind === "issue"
            ? `Issued — ${item.name} now ${item.currentStock} ${item.unit}`
            : `Adjusted — ${item.name} now ${item.currentStock} ${item.unit}`
      );
      setMoving(null);
      reload();
    } catch (err) {
      toast.error(apiError(err, "Could not record the movement"));
    } finally {
      setSavingMove(false);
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
      {/* ---------- What the morning looks like ---------- */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stat("Items stocked", String(summary.itemCount))}
          {stat("Stock value", money(summary.stockValue))}
          {stat(
            "Need reorder",
            String(summary.lowStockCount),
            summary.lowStockCount ? "warn" : undefined
          )}
          {stat(
            "Out of stock",
            String(summary.outOfStockCount),
            summary.outOfStockCount ? "bad" : undefined
          )}
        </div>
      )}

      {/* ---------- Toolbar ---------- */}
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

          <Button onClick={() => setEditing("new")}>
            <Plus size={16} />
            Add item
          </Button>

          <div className="relative min-w-[220px] flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search by name, code, category…"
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

          <button
            type="button"
            onClick={() => applyParams({ lowStock: lowOnly ? undefined : "true" })}
            className={clsx(
              "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium",
              lowOnly
                ? "border-amber-300 bg-amber-50 text-amber-800"
                : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
            )}
          >
            <TriangleAlert size={15} />
            Low stock only
          </button>
        </div>
      </Card>

      {/* ---------- Register ---------- */}
      <Card className="overflow-hidden">
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-brand-50/80 text-left">
                {["Item", "Category", "Kept in", "On hand", "Reorder at", "Value", "Actions"].map(
                  (h, i) => (
                    <th
                      key={h}
                      className={clsx(
                        "whitespace-nowrap px-3 py-2.5 text-xs font-semibold text-zinc-700",
                        i >= 3 && i <= 5 && "text-right",
                        i === 6 && "text-center"
                      )}
                    >
                      {h}
                    </th>
                  )
                )}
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
                        title="Could not load the store"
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
                        icon={<Boxes size={40} />}
                        title={lowOnly ? "Nothing is running low" : "The store is empty"}
                        description={
                          lowOnly
                            ? "Every stocked item is above its reorder level."
                            : "Add what you stock — provisions, housekeeping supplies, linen, spares — and start recording what comes in and goes out."
                        }
                        action={
                          !lowOnly && (
                            <Button onClick={() => setEditing("new")}>
                              <Plus size={16} />
                              Add item
                            </Button>
                          )
                        }
                      />
                    )}
                  </td>
                </tr>
              ) : (
                rows.map((item) => (
                  <tr key={item._id} className="transition hover:bg-brand-50/40">
                    <td className="px-3 py-2.5">
                      <Link
                        href={`/store/${encodeURIComponent(item._id)}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {item.name}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <Badge className={ENTITY_STYLES[item.entity] ?? ""}>{item.entity}</Badge>
                        <span className="font-mono text-[11px] text-zinc-500">
                          {item.itemCode}
                        </span>
                      </div>
                    </td>

                    <td className="px-3 py-2.5 text-zinc-600">{item.category || "—"}</td>
                    <td className="px-3 py-2.5 text-zinc-600">{item.location || "—"}</td>

                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <span
                        className={clsx(
                          "font-semibold tabular-nums",
                          item.outOfStock
                            ? "text-rose-600"
                            : item.needsReorder
                              ? "text-amber-600"
                              : "text-zinc-800"
                        )}
                      >
                        {item.currentStock}
                      </span>
                      <span className="ml-1 text-xs text-zinc-400">{item.unit}</span>
                      {item.needsReorder && !item.outOfStock && (
                        <Badge className="ml-2 bg-amber-100 text-amber-800 ring-amber-200">
                          Low
                        </Badge>
                      )}
                      {item.outOfStock && (
                        <Badge className="ml-2 bg-rose-100 text-rose-700 ring-rose-200">Out</Badge>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-right tabular-nums text-zinc-500">
                      {item.reorderLevel || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-zinc-700">
                      {money(item.stockValue)}
                    </td>

                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => setMoving({ item, kind: "receipt" })}
                          title="Receive stock"
                          className="rounded-md p-1.5 text-emerald-600 hover:bg-emerald-50"
                        >
                          <ArrowDownToLine size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setMoving({ item, kind: "issue" })}
                          title="Issue stock"
                          className="rounded-md p-1.5 text-amber-600 hover:bg-amber-50"
                        >
                          <ArrowUpFromLine size={16} />
                        </button>
                        <Link
                          href={`/store/${encodeURIComponent(item._id)}`}
                          title="View history"
                          className="rounded-md p-1.5 text-zinc-500 hover:bg-brand-100 hover:text-brand-700"
                        >
                          <Eye size={16} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setEditing(item)}
                          title="Edit"
                          className="rounded-md p-1.5 text-zinc-500 hover:bg-brand-100 hover:text-brand-700"
                        >
                          <Pencil size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {rows.length > 0 && (
          <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-sm text-zinc-600">
            <span>
              {rows.length} item{rows.length === 1 ? "" : "s"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <IndianRupee size={14} className="text-zinc-400" />
              <span className="font-semibold text-zinc-800">
                {money(rows.reduce((s, i) => s + i.stockValue, 0))}
              </span>
              <span className="text-zinc-400">on these lines</span>
            </span>
          </div>
        )}
      </Card>

      <Modal
        open={!!editing}
        title={editing === "new" ? "Add stock item" : "Edit stock item"}
        onClose={() => setEditing(null)}
        width="max-w-5xl"
      >
        {editing && (
          <StoreItemForm
            item={editing === "new" ? undefined : editing}
            options={options}
            saving={savingItem}
            onCancel={() => setEditing(null)}
            onSave={saveItem}
          />
        )}
      </Modal>

      <Modal
        open={!!moving}
        title="Record stock movement"
        onClose={() => setMoving(null)}
        width="max-w-3xl"
      >
        {moving && (
          <StockMovementForm
            item={moving.item}
            initialKind={moving.kind}
            saving={savingMove}
            onCancel={() => setMoving(null)}
            onSave={saveMovement}
          />
        )}
      </Modal>
    </div>
  );
}
