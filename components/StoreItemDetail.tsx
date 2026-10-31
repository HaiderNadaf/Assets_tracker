"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import toast from "react-hot-toast";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Boxes,
  Pencil,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
} from "lucide-react";

import Modal from "./Modal";
import StoreItemForm from "./StoreItemForm";
import StockMovementForm from "./StockMovementForm";
import { Badge, Button, Card, EmptyState, SectionCard, Spinner } from "./ui";
import { ENTITY_STYLES, money, shortDate } from "@/lib/format";
import {
  addStockMovement,
  apiError,
  deleteStoreItem,
  fetchStoreItem,
  fetchStoreOptions,
  updateStoreItem,
  type MovementInput,
  type StoreItemInput,
} from "@/lib/api";
import type { MovementKind, StoreItemDetail as Detail, StoreOptions } from "@/lib/types";

/** One line of the register, with every movement ever recorded against it. */
export default function StoreItemDetail({ id }: { id: string }) {
  const router = useRouter();

  const [item, setItem] = useState<Detail | null>(null);
  const [options, setOptions] = useState<StoreOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [moving, setMoving] = useState<MovementKind | null>(null);
  const [savingMove, setSavingMove] = useState(false);
  const [editing, setEditing] = useState(false);
  const [savingItem, setSavingItem] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(() => {
    fetchStoreItem(id)
      .then((d) => {
        setItem(d);
        setError(null);
      })
      .catch((err) => setError(apiError(err, "Could not load this item")))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    load();
    fetchStoreOptions()
      .then(setOptions)
      .catch(() => setOptions(null));
  }, [load]);

  async function saveMovement(payload: MovementInput) {
    if (!item) return;
    setSavingMove(true);
    try {
      const { item: updated } = await addStockMovement(item._id, payload);
      toast.success(`${updated.name} now ${updated.currentStock} ${updated.unit}`);
      setMoving(null);
      load();
    } catch (err) {
      toast.error(apiError(err, "Could not record the movement"));
    } finally {
      setSavingMove(false);
    }
  }

  async function saveItem(payload: StoreItemInput) {
    if (!item) return;
    setSavingItem(true);
    try {
      await updateStoreItem(item._id, payload);
      toast.success("Item updated");
      setEditing(false);
      load();
    } catch (err) {
      toast.error(apiError(err, "Could not save the item"));
    } finally {
      setSavingItem(false);
    }
  }

  async function onDelete() {
    if (!item) return;
    setDeleting(true);
    try {
      await deleteStoreItem(item._id);
      toast.success(`${item.name} removed`);
      router.push("/store");
      router.refresh();
    } catch (err) {
      toast.error(apiError(err, "Could not remove the item"));
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <Card className="flex items-center justify-center gap-3 p-16 text-zinc-500">
        <Spinner className="h-5 w-5" />
        Loading item…
      </Card>
    );
  }

  if (error || !item) {
    return (
      <Card>
        <EmptyState
          icon={<TriangleAlert size={40} />}
          title="Item not available"
          description={error ?? "This item may have been removed."}
          action={
            <Link
              href="/store"
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Back to the store
            </Link>
          }
        />
      </Card>
    );
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Link
              href="/store"
              aria-label="Back to the store"
              className="mt-0.5 rounded-lg border border-zinc-300 bg-white p-2 text-zinc-600 hover:bg-zinc-50"
            >
              <ArrowLeft size={16} />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-zinc-900">{item.name}</h2>
                <Badge className={ENTITY_STYLES[item.entity] ?? ""}>{item.entity}</Badge>
                {!item.active && <Badge>Inactive</Badge>}
              </div>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-zinc-500">
                <span className="font-mono">{item.itemCode}</span>
                {item.category && <span>{item.category}</span>}
                {item.location && <span>{item.location}</span>}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => setMoving("receipt")}>
              <ArrowDownToLine size={15} />
              Receive
            </Button>
            <Button variant="secondary" onClick={() => setMoving("issue")}>
              <ArrowUpFromLine size={15} />
              Issue
            </Button>
            <Button variant="secondary" onClick={() => setMoving("adjustment")}>
              <SlidersHorizontal size={15} />
              Adjust
            </Button>
            <button
              type="button"
              onClick={() => setEditing(true)}
              title="Edit item"
              className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-500 hover:bg-zinc-50"
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Remove item"
              className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-zinc-200 px-4 py-3">
            <p className="text-xs text-zinc-500">On hand</p>
            <p
              className={clsx(
                "mt-0.5 text-lg font-semibold tabular-nums",
                item.outOfStock
                  ? "text-rose-600"
                  : item.needsReorder
                    ? "text-amber-600"
                    : "text-zinc-900"
              )}
            >
              {item.currentStock} <span className="text-sm font-normal">{item.unit}</span>
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 px-4 py-3">
            <p className="text-xs text-zinc-500">Reorder at</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-zinc-900">
              {item.reorderLevel || "—"}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 px-4 py-3">
            <p className="text-xs text-zinc-500">Rate</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-zinc-900">
              {money(item.rate)}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 px-4 py-3">
            <p className="text-xs text-zinc-500">Stock value</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-zinc-900">
              {money(item.stockValue)}
            </p>
          </div>
        </div>

        {item.needsReorder && (
          <p className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <TriangleAlert size={15} />
            At or below the reorder level
            {item.preferredVendor && <> — usually bought from {item.preferredVendor}</>}
          </p>
        )}
      </Card>

      <SectionCard
        title="Movement history"
        icon={<Boxes size={16} />}
        description="Every receipt, issue and adjustment, newest first"
      >
        {item.movements.length === 0 ? (
          <p className="text-sm text-zinc-500">Nothing recorded yet.</p>
        ) : (
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left">
                  {["Date", "What", "Change", "Balance", "Details"].map((h, i) => (
                    <th
                      key={h}
                      className={clsx(
                        "whitespace-nowrap px-3 py-2 text-xs font-semibold text-zinc-600",
                        (i === 2 || i === 3) && "text-right"
                      )}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {item.movements.map((m) => (
                  <tr key={m._id}>
                    <td className="whitespace-nowrap px-3 py-2 text-zinc-600">
                      {shortDate(m.date ?? m.createdAt)}
                    </td>
                    <td className="px-3 py-2">
                      <Badge
                        className={
                          m.kind === "receipt"
                            ? "bg-emerald-100 text-emerald-800 ring-emerald-200"
                            : m.kind === "issue"
                              ? "bg-amber-100 text-amber-800 ring-amber-200"
                              : "bg-zinc-100 text-zinc-700 ring-zinc-200"
                        }
                      >
                        {m.kind}
                      </Badge>
                    </td>
                    <td
                      className={clsx(
                        "whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums",
                        m.change >= 0 ? "text-emerald-700" : "text-rose-600"
                      )}
                    >
                      {m.change > 0 ? "+" : ""}
                      {m.change} {m.unit}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-zinc-700">
                      {m.balanceAfter}
                    </td>
                    <td className="px-3 py-2 text-zinc-600">
                      {m.kind === "receipt" && (
                        <>
                          {m.vendor || "—"}
                          {m.invoiceNumber && (
                            <span className="text-zinc-400"> · inv {m.invoiceNumber}</span>
                          )}
                          {m.amount > 0 && (
                            <span className="text-zinc-400"> · {money(m.amount)}</span>
                          )}
                        </>
                      )}
                      {m.kind === "issue" && (
                        <>
                          {m.department || "—"}
                          {m.issuedTo && <span className="text-zinc-400"> · {m.issuedTo}</span>}
                          {m.purpose && <span className="text-zinc-400"> · {m.purpose}</span>}
                        </>
                      )}
                      {m.kind === "adjustment" && (m.reason || "—")}
                      {m.notes && <span className="text-zinc-400"> · {m.notes}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <Modal
        open={!!moving}
        title="Record stock movement"
        onClose={() => setMoving(null)}
        width="max-w-3xl"
      >
        {moving && (
          <StockMovementForm
            item={item}
            initialKind={moving}
            saving={savingMove}
            onCancel={() => setMoving(null)}
            onSave={saveMovement}
          />
        )}
      </Modal>

      <Modal
        open={editing}
        title="Edit stock item"
        onClose={() => setEditing(false)}
        width="max-w-5xl"
      >
        <StoreItemForm
          item={item}
          options={options}
          saving={savingItem}
          onCancel={() => setEditing(false)}
          onSave={saveItem}
        />
      </Modal>

      <Modal
        open={confirmDelete}
        title="Remove stock item"
        onClose={() => setConfirmDelete(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void onDelete()} disabled={deleting}>
              {deleting ? <Spinner /> : <Trash2 size={15} />}
              {deleting ? "Removing…" : "Remove"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-zinc-600">
          This removes <span className="font-semibold text-zinc-900">{item.name}</span> and its
          movement history from the register.
        </p>
        <p className="mt-2 text-sm text-zinc-500">
          Only possible while nothing is on hand. To retire a line you still have stock of, edit it
          and untick <span className="font-medium">Active</span> instead — that keeps the history.
        </p>
      </Modal>
    </div>
  );
}
