"use client";

import { useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, SlidersHorizontal } from "lucide-react";
import clsx from "clsx";

import DateField from "./DateField";
import { Button, Field, Input, Select, Spinner, Textarea } from "./ui";
import { STORE_DEPARTMENTS, ADJUSTMENT_REASONS } from "@/lib/constants";
import { dateInput, money } from "@/lib/format";
import type { MovementInput } from "@/lib/api";
import type { MovementKind, StoreItem } from "@/lib/types";

/**
 * Receiving, issuing and adjusting are the same shape underneath - a quantity
 * and a reason - so they share one dialog, with the tab deciding which
 * details are asked for and which way the stock moves.
 */

const KINDS: {
  kind: MovementKind;
  label: string;
  icon: typeof ArrowDownToLine;
  blurb: string;
}[] = [
  {
    kind: "receipt",
    label: "Receive",
    icon: ArrowDownToLine,
    blurb: "A delivery arriving into the store",
  },
  {
    kind: "issue",
    label: "Issue",
    icon: ArrowUpFromLine,
    blurb: "Stock going out to a department",
  },
  {
    kind: "adjustment",
    label: "Adjust",
    icon: SlidersHorizontal,
    blurb: "Damage, wastage, or a count correction",
  },
];

export default function StockMovementForm({
  item,
  initialKind = "receipt",
  saving,
  onCancel,
  onSave,
}: {
  item: StoreItem;
  initialKind?: MovementKind;
  saving: boolean;
  onCancel: () => void;
  onSave: (payload: MovementInput) => void;
}) {
  const [kind, setKind] = useState<MovementKind>(initialKind);
  const [quantity, setQuantity] = useState("");
  const [direction, setDirection] = useState<"-1" | "1">("-1");
  const [date, setDate] = useState(dateInput(new Date()));
  const [rate, setRate] = useState(item.rate ? String(item.rate) : "");

  const [vendor, setVendor] = useState(item.preferredVendor);
  const [poNumber, setPoNumber] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");

  const [department, setDepartment] = useState("");
  const [issuedTo, setIssuedTo] = useState("");
  const [purpose, setPurpose] = useState("");

  const [reason, setReason] = useState<string>(ADJUSTMENT_REASONS[0]);
  const [notes, setNotes] = useState("");
  const [recordedBy, setRecordedBy] = useState("");
  const [error, setError] = useState("");

  const qty = Number(quantity) || 0;

  // What the stock will read once this is saved - shown before saving, so a
  // wrong figure is obvious while it can still be corrected.
  const resulting = useMemo(() => {
    const delta = kind === "receipt" ? qty : kind === "issue" ? -qty : Number(direction) * qty;
    return Math.round((item.currentStock + delta) * 1000) / 1000;
  }, [kind, qty, direction, item.currentStock]);

  const takesStockOut = kind === "issue" || (kind === "adjustment" && direction === "-1");
  const wouldGoNegative = takesStockOut && resulting < 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (qty <= 0) {
      setError("Enter how much is moving");
      return;
    }
    if (wouldGoNegative) {
      setError(`Only ${item.currentStock} ${item.unit} on hand`);
      return;
    }
    setError("");

    onSave({
      kind,
      quantity: qty,
      direction: kind === "adjustment" ? Number(direction) : 1,
      date: date || null,
      rate: Number(rate) || 0,
      vendor: kind === "receipt" ? vendor.trim() : "",
      poNumber: kind === "receipt" ? poNumber.trim() : "",
      invoiceNumber: kind === "receipt" ? invoiceNumber.trim() : "",
      department: kind === "issue" ? department.trim() : "",
      issuedTo: kind === "issue" ? issuedTo.trim() : "",
      purpose: kind === "issue" ? purpose.trim() : "",
      reason: kind === "adjustment" ? reason : "",
      notes: notes.trim(),
      recordedBy: recordedBy.trim(),
    });
  }

  const grid = "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {/* Which kind of movement this is */}
      <div className="grid grid-cols-3 gap-2">
        {KINDS.map(({ kind: k, label, icon: Icon, blurb }) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            title={blurb}
            className={clsx(
              "flex flex-col items-center gap-1 rounded-lg border px-3 py-2.5 text-sm font-medium transition",
              kind === k
                ? "border-brand-500 bg-brand-50 text-brand-800 ring-1 ring-brand-500/30"
                : "border-zinc-200 text-zinc-600 hover:bg-zinc-50"
            )}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-sm">
        <span className="font-medium text-zinc-800">{item.name}</span>
        <span className="text-zinc-500">
          {" "}
          · on hand{" "}
          <span className="font-semibold tabular-nums text-zinc-800">
            {item.currentStock} {item.unit}
          </span>
        </span>
      </div>

      <div className={grid}>
        <Field label={`Quantity (${item.unit})`} required error={error || undefined}>
          <Input
            type="number"
            step="any"
            min={0}
            autoFocus
            value={quantity}
            invalid={!!error}
            onChange={(e) => setQuantity(e.target.value)}
            className="text-right"
            placeholder="0"
          />
        </Field>

        {kind === "adjustment" && (
          <Field label="Direction">
            <Select value={direction} onChange={(e) => setDirection(e.target.value as "-1" | "1")}>
              <option value="-1">Write off (reduce stock)</option>
              <option value="1">Add back (increase stock)</option>
            </Select>
          </Field>
        )}

        <Field label="Date">
          <DateField value={date} onChange={setDate} />
        </Field>

        {kind === "receipt" && (
          <Field label={`Rate per ${item.unit}`} hint="Updates the item's valuation rate">
            <Input
              type="number"
              step="any"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="text-right"
            />
          </Field>
        )}
      </div>

      {kind === "receipt" && (
        <div className={grid}>
          <Field label="Received from">
            <Input value={vendor} onChange={(e) => setVendor(e.target.value)} />
          </Field>
          <Field label="PO number">
            <Input value={poNumber} onChange={(e) => setPoNumber(e.target.value)} />
          </Field>
          <Field label="Invoice number">
            <Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
          </Field>
        </div>
      )}

      {kind === "issue" && (
        <div className={grid}>
          <Field label="Department" required>
            <Input
              list="store-departments"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Kitchen"
            />
            <datalist id="store-departments">
              {STORE_DEPARTMENTS.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </Field>
          <Field label="Issued to">
            <Input
              value={issuedTo}
              onChange={(e) => setIssuedTo(e.target.value)}
              placeholder="Who collected it"
            />
          </Field>
          <Field label="Purpose">
            <Input value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          </Field>
        </div>
      )}

      {kind === "adjustment" && (
        <Field label="Reason" required>
          <Select value={reason} onChange={(e) => setReason(e.target.value)}>
            {ADJUSTMENT_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Recorded by">
          <Input value={recordedBy} onChange={(e) => setRecordedBy(e.target.value)} />
        </Field>
        <Field label="Notes">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>

      <div className="sticky bottom-0 -mx-5 -mb-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-white/95 px-5 py-3 backdrop-blur">
        <div className="text-sm">
          <span className="text-zinc-500">Stock after this</span>
          <span
            className={clsx(
              "ml-2 text-base font-semibold tabular-nums",
              wouldGoNegative ? "text-rose-600" : "text-zinc-900"
            )}
          >
            {resulting} {item.unit}
          </span>
          {kind === "receipt" && qty > 0 && Number(rate) > 0 && (
            <span className="ml-3 text-xs text-zinc-500">
              worth {money(qty * Number(rate))}
            </span>
          )}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || wouldGoNegative}>
            {saving && <Spinner />}
            {saving ? "Saving…" : KINDS.find((k) => k.kind === kind)?.label}
          </Button>
        </div>
      </div>
    </form>
  );
}
