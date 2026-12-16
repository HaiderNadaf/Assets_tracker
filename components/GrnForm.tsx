"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import toast from "react-hot-toast";
import {
  ClipboardCheck,
  Eraser,
  PackageCheck,
  Paperclip,
  Save,
  Search,
  StickyNote,
  Truck,
} from "lucide-react";

import DateField from "./DateField";
import MultiFileInput, { storedFileSlot, type FileSlot } from "./MultiFileInput";
import {
  Badge,
  Button,
  buttonClass,
  Card,
  EmptyState,
  Field,
  Input,
  noStep,
  SectionCard,
  Spinner,
  Textarea,
} from "./ui";
import {
  apiError,
  createGrn,
  fetchNextGrnNumber,
  fetchOpenPos,
  fetchPoReceipts,
  updateGrn,
} from "@/lib/api";
import { ENTITY_STYLES, PO_STATUS_STYLES, dateInput, money, shortDate } from "@/lib/format";
import type { Grn, OpenPo, PoReceipts } from "@/lib/types";

const MAX_ATTACHMENTS = 10;
const EPSILON = 0.0005;
const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4";

/** One PO line on the form. Quantities stay as typed text until save. */
interface LineRow {
  poItemId: string;
  label: string;
  name: string;
  description: string;
  unit: string;
  orderedQty: number;
  price: number;
  /** Accepted on other GRNs. */
  doneQty: number;
  /** Still due before this GRN. */
  pendingQty: number;
  received: string;
  rejected: string;
  remarks: string;
}

const toNum = (s: string): number => {
  const t = s.trim().replace(/,/g, "");
  if (!t) return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const qtyLabel = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toLocaleString("en-IN", { maximumFractionDigits: 3 });

function acceptedOf(r: LineRow): number {
  const rec = toNum(r.received);
  const rej = toNum(r.rejected);
  if (!Number.isFinite(rec) || !Number.isFinite(rej)) return 0;
  return round3(Math.max(0, rec - rej));
}

/** The PO's lines, with this GRN's own quantities filled in when editing. */
function buildRows(receipts: PoReceipts, grn?: Grn): LineRow[] {
  const mine = new Map((grn?.items ?? []).map((i) => [i.poItemId, i]));
  const rows: LineRow[] = receipts.lines.map((l) => {
    const own = mine.get(l.poItemId);
    return {
      poItemId: l.poItemId,
      label: l.label,
      name: l.name,
      description: l.description,
      unit: l.unit,
      orderedQty: l.orderedQty,
      price: l.price,
      doneQty: l.acceptedQty,
      pendingQty: l.pendingQty,
      received: own ? String(own.receivedQty) : "",
      rejected: own && own.rejectedQty ? String(own.rejectedQty) : "",
      remarks: own?.remarks ?? "",
    };
  });
  // A line since removed from the PO, still on this older GRN: kept from its
  // own copy, and it can only go down from what it already accepted.
  for (const own of grn?.items ?? []) {
    if (receipts.lines.some((l) => l.poItemId === own.poItemId)) continue;
    rows.push({
      poItemId: own.poItemId,
      label: own.label,
      name: own.name,
      description: own.description,
      unit: own.unit,
      orderedQty: own.orderedQty,
      price: own.price,
      doneQty: 0,
      pendingQty: own.acceptedQty,
      received: String(own.receivedQty),
      rejected: own.rejectedQty ? String(own.rejectedQty) : "",
      remarks: own.remarks,
    });
  }
  return rows;
}

/* ------------------------------------------------------------------ */
/* PO picker                                                           */
/* ------------------------------------------------------------------ */

function PoPicker({ onPick }: { onPick: (poId: string) => void }) {
  const [orders, setOrders] = useState<OpenPo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    fetchOpenPos()
      .then(setOrders)
      .catch((err) => setError(apiError(err, "Could not load purchase orders")));
  }, []);

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (orders ?? []).filter(
      (o) =>
        !needle ||
        `${o.poNumber} ${o.supplierName} ${o.entity}`.toLowerCase().includes(needle)
    );
  }, [orders, search]);

  return (
    <SectionCard
      title="Pick the purchase order"
      icon={<ClipboardCheck size={16} />}
      description="Only orders with something still to receive are listed"
    >
      <div className="relative mb-3">
        <Search
          size={15}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
        />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by PO number or supplier…"
          className="pl-9"
          autoFocus
        />
      </div>

      {error ? (
        <p className="text-sm text-rose-600">{error}</p>
      ) : !orders ? (
        <div className="flex items-center gap-2 py-8 text-sm text-zinc-500">
          <Spinner /> Loading open purchase orders…
        </div>
      ) : !shown.length ? (
        <EmptyState
          icon={<PackageCheck size={36} />}
          title={orders.length ? "No matching orders" : "Nothing left to receive"}
          description={
            orders.length
              ? "Try another PO number or supplier."
              : "Every purchase order is fully received or cancelled."
          }
        />
      ) : (
        <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
          {shown.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => onPick(o.id)}
                className="flex w-full flex-wrap items-center gap-3 px-3 py-2.5 text-left hover:bg-brand-50/60"
              >
                <span className="font-mono font-semibold text-brand-700">{o.poNumber}</span>
                <Badge className={ENTITY_STYLES[o.entity]}>{o.entity}</Badge>
                <span className="min-w-0 flex-1 truncate text-sm text-zinc-800">
                  {o.supplierName || "—"}
                </span>
                <span className="text-xs text-zinc-500">{shortDate(o.poDate)}</span>
                <Badge className={PO_STATUS_STYLES[o.status]}>{o.status}</Badge>
                <span className="text-xs text-zinc-500">
                  {o.pendingLines} of {o.lineCount} line{o.lineCount === 1 ? "" : "s"} pending
                </span>
                <span className="w-28 text-right text-sm font-medium tabular-nums text-zinc-700">
                  {money(o.grandTotal)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

/* ------------------------------------------------------------------ */
/* The form                                                            */
/* ------------------------------------------------------------------ */

/**
 * Create or edit a GRN. A new one starts from a purchase order - picked here,
 * or passed in from the PO's own page - and lists every line of it with what
 * is ordered, already accepted and still pending.
 */
export default function GrnForm({ poId: initialPoId, grn }: { poId?: string | null; grn?: Grn }) {
  const router = useRouter();
  const isEdit = !!grn;
  const [poId, setPoId] = useState<string | null>(grn?.poId ?? initialPoId ?? null);

  const [receipts, setReceipts] = useState<PoReceipts | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rows, setRows] = useState<LineRow[]>([]);

  const [date, setDate] = useState(() => dateInput(grn?.date ?? new Date()));
  const [invoiceNumber, setInvoiceNumber] = useState(grn?.invoiceNumber ?? "");
  const [invoiceDate, setInvoiceDate] = useState(() => dateInput(grn?.invoiceDate));
  const [challanNumber, setChallanNumber] = useState(grn?.challanNumber ?? "");
  const [vehicleNumber, setVehicleNumber] = useState(grn?.vehicleNumber ?? "");
  const [receivedBy, setReceivedBy] = useState(grn?.receivedBy ?? "");
  const [inspectedBy, setInspectedBy] = useState(grn?.inspectedBy ?? "");
  const [notes, setNotes] = useState(grn?.notes ?? "");
  const [attachments, setAttachments] = useState<FileSlot[]>(() =>
    (grn?.attachments ?? []).map(storedFileSlot)
  );

  const [nextNumber, setNextNumber] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Load the PO's lines and what has already come in against them.
  useEffect(() => {
    if (!poId) return;
    let cancelled = false;
    fetchPoReceipts(poId, grn?._id)
      .then((data) => {
        if (cancelled) return;
        setReceipts(data);
        setRows(buildRows(data, grn));
        setLoadError(null);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(apiError(err, "Could not load that purchase order"));
      });
    return () => {
      cancelled = true;
    };
  }, [poId, grn]);

  // Preview the number this GRN will get (new GRNs only).
  const entity = receipts?.po.entity ?? "";
  useEffect(() => {
    if (isEdit || !entity) return;
    let cancelled = false;
    fetchNextGrnNumber(entity, date)
      .then((n) => {
        if (!cancelled) setNextNumber(n);
      })
      .catch(() => {
        if (!cancelled) setNextNumber(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isEdit, entity, date]);

  const updateRow = (id: string, patch: Partial<LineRow>) =>
    setRows((rs) => rs.map((r) => (r.poItemId === id ? { ...r, ...patch } : r)));

  function receiveAll() {
    setRows((rs) =>
      rs.map((r) => (r.pendingQty > 0 ? { ...r, received: String(r.pendingQty), rejected: "" } : r))
    );
    setRowErrors({});
  }

  function clearAll() {
    setRows((rs) => rs.map((r) => ({ ...r, received: "", rejected: "" })));
    setRowErrors({});
  }

  const totals = useMemo(() => {
    let received = 0;
    let rejected = 0;
    let accepted = 0;
    let value = 0;
    for (const r of rows) {
      const rec = toNum(r.received);
      const rej = toNum(r.rejected);
      if (Number.isFinite(rec)) received += rec;
      if (Number.isFinite(rej)) rejected += rej;
      const acc = acceptedOf(r);
      accepted += acc;
      value += acc * r.price;
    }
    return {
      received: round3(received),
      rejected: round3(rejected),
      accepted: round3(accepted),
      value: Math.round(value * 100) / 100,
      lines: rows.filter((r) => toNum(r.received) > 0).length,
    };
  }, [rows]);

  function validate(): boolean {
    const next: Record<string, string> = {};
    const nextRows: Record<string, string> = {};
    if (!date) next.date = "Enter the date the goods arrived";

    for (const r of rows) {
      const rec = toNum(r.received);
      const rej = toNum(r.rejected);
      if (!r.received.trim() && !r.rejected.trim()) continue;
      if (!Number.isFinite(rec) || rec < 0) nextRows[r.poItemId] = "Received must be 0 or more";
      else if (!Number.isFinite(rej) || rej < 0) nextRows[r.poItemId] = "Rejected must be 0 or more";
      else if (rej > rec + EPSILON) nextRows[r.poItemId] = "Can't reject more than received";
      else if (acceptedOf(r) > r.pendingQty + EPSILON)
        nextRows[r.poItemId] = `Only ${qtyLabel(r.pendingQty)} ${r.unit} still to receive`;
    }
    if (!rows.some((r) => toNum(r.received) > 0)) {
      next.items = "Enter the received quantity for at least one line";
    }
    setErrors(next);
    setRowErrors(nextRows);
    return !Object.keys(next).length && !Object.keys(nextRows).length;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !poId) return;
    if (!validate()) {
      toast.error("Please fix the highlighted fields");
      return;
    }

    const fd = new FormData();
    fd.append("poId", poId);
    fd.append("date", date);
    fd.append("invoiceNumber", invoiceNumber.trim());
    fd.append("invoiceDate", invoiceDate);
    fd.append("challanNumber", challanNumber.trim());
    fd.append("vehicleNumber", vehicleNumber.trim());
    fd.append("receivedBy", receivedBy.trim());
    fd.append("inspectedBy", inspectedBy.trim());
    fd.append("notes", notes.trim());
    fd.append(
      "items",
      JSON.stringify(
        rows
          .filter((r) => r.received.trim() || r.rejected.trim())
          .map((r) => ({
            poItemId: r.poItemId,
            receivedQty: toNum(r.received) || 0,
            rejectedQty: toNum(r.rejected) || 0,
            remarks: r.remarks.trim(),
          }))
      )
    );
    fd.append(
      "attachmentIds",
      JSON.stringify(attachments.filter((s) => s.stored).map((s) => s.stored!.publicId))
    );
    attachments.forEach((s) => {
      if (s.file) fd.append("attachment", s.file);
    });

    setSaving(true);
    try {
      const { grn: saved, message } = isEdit
        ? await updateGrn(grn!._id, fd)
        : await createGrn(fd);
      toast.success(message, { duration: 5000 });
      router.push(`/grns/${encodeURIComponent(saved._id)}`);
      router.refresh();
    } catch (err) {
      toast.error(apiError(err, "Could not save the GRN"));
      setSaving(false);
    }
  }

  /* ---------------- No PO yet: pick one ---------------- */

  if (!poId) {
    return (
      <PoPicker
        onPick={(id) => {
          setPoId(id);
          router.replace(`/grns/new?po=${encodeURIComponent(id)}`, { scroll: false });
        }}
      />
    );
  }

  if (loadError) {
    return (
      <Card>
        <EmptyState
          title="Purchase order not available"
          description={loadError}
          action={
            !isEdit && (
              <Button
                variant="secondary"
                onClick={() => {
                  setPoId(null);
                  setLoadError(null);
                  router.replace("/grns/new", { scroll: false });
                }}
              >
                Pick another order
              </Button>
            )
          }
        />
      </Card>
    );
  }

  if (!receipts) {
    return (
      <Card className="flex items-center justify-center gap-3 p-16 text-zinc-500">
        <Spinner className="h-5 w-5" />
        Loading purchase order…
      </Card>
    );
  }

  const po = receipts.po;
  const anyPending = rows.some((r) => r.pendingQty > 0);

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {/* ---------------- Receipt header ---------------- */}
      <SectionCard
        title="Receipt"
        icon={<Truck size={16} />}
        description="Which order, when it arrived, and the supplier's paperwork"
        action={
          !isEdit && (
            <button
              type="button"
              onClick={() => {
                setPoId(null);
                setReceipts(null);
                setRows([]);
                router.replace("/grns/new", { scroll: false });
              }}
              className="text-xs font-medium text-brand-700 hover:underline"
            >
              Change order
            </button>
          )
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-brand-100 bg-brand-50/50 px-3 py-2 text-sm">
          <span className="text-zinc-500">Against PO</span>
          <Link
            href={`/purchase-orders/${encodeURIComponent(po.id)}`}
            className="font-mono font-semibold text-brand-700 hover:underline"
          >
            {po.poNumber}
          </Link>
          <Badge className={ENTITY_STYLES[po.entity]}>{po.entity}</Badge>
          <span className="text-zinc-800">{po.supplierName || "—"}</span>
          {po.vendorCode && <span className="font-mono text-xs text-zinc-500">{po.vendorCode}</span>}
          <span className="text-xs text-zinc-500">dated {shortDate(po.poDate)}</span>
          <Badge className={PO_STATUS_STYLES[po.status]}>{po.status}</Badge>
        </div>

        <div className={grid}>
          <Field label="GRN No." hint={isEdit ? undefined : "Assigned automatically when you save"}>
            <Input value={isEdit ? grn!.grnNumber : (nextNumber ?? "…")} disabled readOnly />
          </Field>
          <Field label="Received on" required error={errors.date}>
            <DateField value={date} onChange={setDate} invalid={!!errors.date} />
          </Field>
          <Field label="Supplier invoice No.">
            <Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
          </Field>
          <Field label="Invoice date">
            <DateField value={invoiceDate} onChange={setInvoiceDate} />
          </Field>
          <Field label="Challan / DC No.">
            <Input value={challanNumber} onChange={(e) => setChallanNumber(e.target.value)} />
          </Field>
          <Field label="Vehicle No.">
            <Input
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
              placeholder="KA01AB1234"
              className="uppercase"
            />
          </Field>
          <Field label="Received by">
            <Input value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} />
          </Field>
          <Field label="Inspected by (QC)">
            <Input value={inspectedBy} onChange={(e) => setInspectedBy(e.target.value)} />
          </Field>
        </div>
      </SectionCard>

      {/* ---------------- Lines ---------------- */}
      <SectionCard
        title="Material received"
        icon={<PackageCheck size={16} />}
        description="Enter what arrived on this delivery. Accepted = received − rejected."
        action={
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={receiveAll} disabled={!anyPending}>
              <ClipboardCheck size={15} />
              Receive all pending
            </Button>
            <Button type="button" variant="ghost" onClick={clearAll}>
              <Eraser size={15} />
              Clear
            </Button>
          </div>
        }
      >
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[1040px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs font-semibold text-zinc-600">
                <th className="w-12 px-2 py-2 text-center">S.No</th>
                <th className="px-2 py-2">Item</th>
                <th className="w-20 px-2 py-2 text-right">Ordered</th>
                <th className="w-24 px-2 py-2 text-right">Already in</th>
                <th className="w-20 px-2 py-2 text-right">Pending</th>
                <th className="w-28 px-2 py-2">Received</th>
                <th className="w-28 px-2 py-2">Rejected</th>
                <th className="w-24 px-2 py-2 text-right">Accepted</th>
                <th className="w-52 px-2 py-2">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((r) => {
                const err = rowErrors[r.poItemId];
                const done = r.pendingQty <= EPSILON && !r.received.trim();
                return (
                  <tr key={r.poItemId} className={clsx("align-top", done && "bg-zinc-50/80")}>
                    <td className="px-2 py-2 pt-4 text-center text-xs text-zinc-500">{r.label}</td>
                    <td className="px-2 py-2 pt-3">
                      <p className="font-medium text-zinc-800">{r.name || "—"}</p>
                      {r.description && (
                        <p className="line-clamp-2 text-xs text-zinc-500">{r.description}</p>
                      )}
                      <p className="text-[11px] text-zinc-400">
                        {r.unit || "—"} · {money(r.price, true)}
                      </p>
                      {err && <p className="mt-1 text-xs text-rose-600">{err}</p>}
                    </td>
                    <td className="px-2 py-2 pt-4 text-right tabular-nums">{qtyLabel(r.orderedQty)}</td>
                    <td className="px-2 py-2 pt-4 text-right tabular-nums text-zinc-500">
                      {qtyLabel(r.doneQty)}
                    </td>
                    <td
                      className={clsx(
                        "px-2 py-2 pt-4 text-right font-medium tabular-nums",
                        r.pendingQty > 0 ? "text-amber-700" : "text-brand-700"
                      )}
                    >
                      {r.pendingQty > 0 ? qtyLabel(r.pendingQty) : "Done"}
                    </td>
                    <td className="px-2 py-2">
                      <Input
                        type="number"
                        {...noStep}
                        min={0}
                        step="any"
                        value={r.received}
                        invalid={!!err}
                        disabled={done}
                        onChange={(e) => updateRow(r.poItemId, { received: e.target.value })}
                        placeholder="0"
                        aria-label={`Received quantity for line ${r.label}`}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <Input
                        type="number"
                        {...noStep}
                        min={0}
                        step="any"
                        value={r.rejected}
                        invalid={!!err}
                        disabled={done}
                        onChange={(e) => updateRow(r.poItemId, { rejected: e.target.value })}
                        placeholder="0"
                        aria-label={`Rejected quantity for line ${r.label}`}
                      />
                    </td>
                    <td className="px-2 py-2 pt-4 text-right font-semibold tabular-nums text-brand-700">
                      {r.received.trim() ? qtyLabel(acceptedOf(r)) : "—"}
                    </td>
                    <td className="px-2 py-2">
                      <Input
                        value={r.remarks}
                        disabled={done}
                        onChange={(e) => updateRow(r.poItemId, { remarks: e.target.value })}
                        placeholder={toNum(r.rejected) > 0 ? "Why rejected?" : "Optional"}
                        aria-label={`Remarks for line ${r.label}`}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-zinc-200 text-sm font-semibold">
                <td colSpan={5} className="px-2 py-3 text-right text-zinc-700">
                  This delivery ({totals.lines} line{totals.lines === 1 ? "" : "s"})
                </td>
                <td className="px-4 py-3 tabular-nums">{qtyLabel(totals.received)}</td>
                <td className="px-4 py-3 tabular-nums text-rose-700">{qtyLabel(totals.rejected)}</td>
                <td className="px-2 py-3 text-right tabular-nums text-brand-700">
                  {qtyLabel(totals.accepted)}
                </td>
                <td className="px-2 py-3 text-right tabular-nums text-brand-800">
                  {money(totals.value, true)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        {errors.items && <p className="mt-2 text-xs text-rose-600">{errors.items}</p>}
        <p className="mt-2 text-xs text-zinc-500">
          The value is accepted quantity × the PO rate, before tax. Saving moves the PO to
          Partially Received or Received automatically.
        </p>
      </SectionCard>

      {/* ---------------- Files + notes ---------------- */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectionCard title="Attachments" icon={<Paperclip size={16} />}>
          <MultiFileInput
            label="Files"
            hint="Delivery challan, supplier invoice, photos of the goods"
            accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
            slots={attachments}
            onChange={setAttachments}
            max={MAX_ATTACHMENTS}
          />
        </SectionCard>
        <SectionCard title="Notes" icon={<StickyNote size={16} />}>
          <Textarea
            rows={5}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Condition of the goods, short supply, anything to follow up…"
          />
        </SectionCard>
      </div>

      <div className="flex items-center justify-end gap-2">
        <Link
          href={isEdit ? `/grns/${encodeURIComponent(grn!._id)}` : `/purchase-orders/${encodeURIComponent(po.id)}`}
          className={buttonClass("secondary")}
        >
          Cancel
        </Link>
        <Button type="submit" disabled={saving}>
          {saving ? <Spinner /> : <Save size={15} />}
          {saving ? "Saving…" : isEdit ? "Save changes" : "Create GRN"}
        </Button>
      </div>
    </form>
  );
}
