"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";

import DateField from "./DateField";
import { Button, Field, Input, noStep, Spinner, Textarea } from "./ui";
import { PAYMENT_ADVICE_SIGNATORIES } from "@/lib/constants";
import { money } from "@/lib/format";
import { dateInput } from "@/lib/format";
import type { PaymentAdviceInput } from "@/lib/api";
import type { PaymentAdvice, PurchaseOrder } from "@/lib/types";

/**
 * The payment advice form.
 *
 * Everything the purchase order already knows is seeded in and left editable;
 * the rest - the invoice, the deductions, who certified it - is what this
 * form exists to collect. The payable figure is shown as it will print, so
 * the deductions can be checked before anything is signed.
 */

interface FormState {
  supplierName: string;
  supplierAddress: string;
  supplierGstNumber: string;
  supplierPan: string;

  projectName: string;
  projectAddress: string;
  projectGstNumber: string;
  projectPan: string;

  creditPeriod: string;
  natureOfSupply: string;
  paymentTerms: string;

  invoiceNumber: string;
  invoiceDate: string;
  invoiceReceivedDate: string;
  paymentDueDate: string;

  originalPoValue: string;
  amendedPoValue: string;
  finalPoValue: string;

  previousBillDate: string;
  previousValueOfSupply: string;
  presentBillDate: string;
  presentValueOfSupply: string;
  valueOfTax: string;
  percentOfSupply: string;

  tds: string;
  advancePaid: string;
  debits: string;
  retention: string;
  holdOther: string;

  paymentRecommend: string;
  preparedBy: string;
  checkedBy: string;
  approvedBy: string;
}

const numStr = (n?: number | null): string => (n ? String(n) : "");

/** A new advice starts from the order; an existing one from itself. */
function initialState(po: PurchaseOrder, advice?: PaymentAdvice): FormState {
  return {
    supplierName: advice?.supplierName ?? po.supplier?.name ?? "",
    supplierAddress: advice?.supplierAddress ?? po.supplier?.address ?? "",
    supplierGstNumber: advice?.supplierGstNumber ?? po.supplier?.gstNumber ?? "",
    supplierPan: advice?.supplierPan ?? "",

    projectName: advice?.projectName ?? po.project ?? "",
    projectAddress: advice?.projectAddress ?? po.deliverTo?.address ?? "",
    projectGstNumber:
      advice?.projectGstNumber ?? po.deliverTo?.gstNumber ?? po.buyer?.gstNumber ?? "",
    projectPan: advice?.projectPan ?? "",

    creditPeriod: advice?.creditPeriod ?? "",
    natureOfSupply: advice?.natureOfSupply ?? "",
    paymentTerms: advice?.paymentTerms ?? po.paymentTerms ?? "",

    invoiceNumber: advice?.invoiceNumber ?? "",
    invoiceDate: dateInput(advice?.invoiceDate),
    invoiceReceivedDate: dateInput(advice?.invoiceReceivedDate),
    paymentDueDate: dateInput(advice?.paymentDueDate),

    originalPoValue: numStr(advice?.originalPoValue ?? po.totals?.grandTotal),
    amendedPoValue: numStr(advice?.amendedPoValue),
    finalPoValue: numStr(advice?.finalPoValue ?? po.totals?.grandTotal),

    previousBillDate: dateInput(advice?.previousBillDate),
    previousValueOfSupply: numStr(advice?.previousValueOfSupply),
    presentBillDate: dateInput(advice?.presentBillDate),
    presentValueOfSupply: numStr(advice?.presentValueOfSupply),
    valueOfTax: numStr(advice?.valueOfTax),
    percentOfSupply: numStr(advice?.percentOfSupply),

    tds: numStr(advice?.tds),
    advancePaid: numStr(advice?.advancePaid),
    debits: numStr(advice?.debits),
    retention: numStr(advice?.retention),
    holdOther: numStr(advice?.holdOther),

    paymentRecommend: advice?.paymentRecommend ?? "",
    preparedBy: advice?.preparedBy ?? PAYMENT_ADVICE_SIGNATORIES.preparedBy,
    checkedBy: advice?.checkedBy ?? PAYMENT_ADVICE_SIGNATORIES.checkedBy,
    approvedBy: advice?.approvedBy ?? PAYMENT_ADVICE_SIGNATORIES.approvedBy,
  };
}

const n = (v: string): number => Number(v) || 0;

/**
 * A numbered section heading, so the form reads as steps rather than a wall.
 *
 * Declared at module scope deliberately: defined inside the form it would be
 * a new component type on every render, remounting its children and losing
 * focus from whichever field was being typed into.
 */
function Section({
  step,
  title,
  hint,
  children,
}: {
  step: number;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline gap-2 border-b border-zinc-200 pb-1.5">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-semibold text-brand-700">
          {step}
        </span>
        <h3 className="text-sm font-semibold text-zinc-800">{title}</h3>
        {hint && <span className="text-xs text-zinc-400">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

export default function PaymentAdviceForm({
  po,
  advice,
  saving,
  onCancel,
  onSave,
}: {
  po: PurchaseOrder;
  advice?: PaymentAdvice;
  saving: boolean;
  onCancel: () => void;
  onSave: (payload: PaymentAdviceInput) => void;
}) {
  const [form, setForm] = useState<FormState>(() => initialState(po, advice));
  const [partiesOpen, setPartiesOpen] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  // Mirrors the server's own sums, so what prints is never a surprise.
  const totals = useMemo(() => {
    const invoiceValue = n(form.presentValueOfSupply) + n(form.valueOfTax);
    const deductions =
      n(form.tds) + n(form.advancePaid) + n(form.debits) + n(form.retention) + n(form.holdOther);
    return { invoiceValue, deductions, payable: invoiceValue - deductions };
  }, [form]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    onSave({
      supplierName: form.supplierName.trim(),
      supplierAddress: form.supplierAddress.trim(),
      supplierGstNumber: form.supplierGstNumber.trim().toUpperCase(),
      supplierPan: form.supplierPan.trim().toUpperCase(),

      projectName: form.projectName.trim(),
      projectAddress: form.projectAddress.trim(),
      projectGstNumber: form.projectGstNumber.trim().toUpperCase(),
      projectPan: form.projectPan.trim().toUpperCase(),

      creditPeriod: form.creditPeriod.trim(),
      natureOfSupply: form.natureOfSupply.trim(),
      paymentTerms: form.paymentTerms.trim(),

      invoiceNumber: form.invoiceNumber.trim(),
      invoiceDate: form.invoiceDate || null,
      invoiceReceivedDate: form.invoiceReceivedDate || null,
      paymentDueDate: form.paymentDueDate || null,

      originalPoValue: n(form.originalPoValue),
      amendedPoValue: n(form.amendedPoValue),
      finalPoValue: n(form.finalPoValue),

      previousBillDate: form.previousBillDate || null,
      previousValueOfSupply: n(form.previousValueOfSupply),
      presentBillDate: form.presentBillDate || null,
      presentValueOfSupply: n(form.presentValueOfSupply),
      valueOfTax: n(form.valueOfTax),
      percentOfSupply: n(form.percentOfSupply),

      tds: n(form.tds),
      advancePaid: n(form.advancePaid),
      debits: n(form.debits),
      retention: n(form.retention),
      holdOther: n(form.holdOther),

      paymentRecommend: form.paymentRecommend.trim(),
      preparedBy: form.preparedBy.trim(),
      checkedBy: form.checkedBy.trim(),
      approvedBy: form.approvedBy.trim(),
    });
  }

  // Four across on a wide screen, so each block is a row or two rather than a column.
  const group = "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4";

  /** Money inputs carry a rupee prefix so they read as amounts, not plain numbers. */
  const moneyField = (label: string, key: keyof FormState, hint?: string) => (
    <Field label={label} hint={hint}>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-400">
          ₹
        </span>
        <Input
          type="number"
          {...noStep}
          step="any"
          value={form[key]}
          onChange={(e) => set(key, e.target.value)}
          className="pl-7 text-right"
          placeholder="0"
        />
      </div>
    </Field>
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {/*
        Supplier and project come straight from the order and rarely need
        touching, so they start folded away - the form opens on the parts that
        actually need filling in.
      */}
      <div className="rounded-lg border border-zinc-200 bg-zinc-50/60">
        <button
          type="button"
          onClick={() => setPartiesOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <span className="min-w-0">
            <span className="block text-sm font-medium text-zinc-800">
              {form.supplierName || "Supplier"}
              {form.projectName && (
                <span className="font-normal text-zinc-500"> → {form.projectName}</span>
              )}
            </span>
            <span className="text-xs text-zinc-500">
              Taken from the order — open to edit, or to add the PAN numbers
            </span>
          </span>
          <ChevronDown
            size={16}
            className={`shrink-0 text-zinc-400 transition-transform ${partiesOpen ? "rotate-180" : ""}`}
          />
        </button>

        {partiesOpen && (
          <div className="flex flex-col gap-4 border-t border-zinc-200 px-4 py-4">
            <div className={group}>
              <Field label="Supplier name">
                <Input
                  value={form.supplierName}
                  onChange={(e) => set("supplierName", e.target.value)}
                />
              </Field>
              <Field label="Supplier GSTIN">
                <Input
                  value={form.supplierGstNumber}
                  onChange={(e) => set("supplierGstNumber", e.target.value.toUpperCase())}
                  className="font-mono uppercase"
                />
              </Field>
              <Field label="Supplier PAN" hint="Not on the order — only recorded here">
                <Input
                  value={form.supplierPan}
                  onChange={(e) => set("supplierPan", e.target.value.toUpperCase())}
                  className="font-mono uppercase"
                />
              </Field>
              <Field label="Supplier address" className="sm:col-span-2 lg:col-span-4">
                <Textarea
                  rows={2}
                  value={form.supplierAddress}
                  onChange={(e) => set("supplierAddress", e.target.value)}
                />
              </Field>
            </div>

            <div className={group}>
              <Field label="Project / site">
                <Input
                  value={form.projectName}
                  onChange={(e) => set("projectName", e.target.value)}
                />
              </Field>
              <Field label="Project GSTIN">
                <Input
                  value={form.projectGstNumber}
                  onChange={(e) => set("projectGstNumber", e.target.value.toUpperCase())}
                  className="font-mono uppercase"
                />
              </Field>
              <Field label="Project PAN">
                <Input
                  value={form.projectPan}
                  onChange={(e) => set("projectPan", e.target.value.toUpperCase())}
                  className="font-mono uppercase"
                />
              </Field>
              <Field label="Project address" className="sm:col-span-2 lg:col-span-4">
                <Textarea
                  rows={2}
                  value={form.projectAddress}
                  onChange={(e) => set("projectAddress", e.target.value)}
                />
              </Field>
            </div>
          </div>
        )}
      </div>

      <Section step={1} title="Invoice" hint="what you're paying against">
        <div className={group}>
          <Field label="Nature of supply">
            <Input
              value={form.natureOfSupply}
              onChange={(e) => set("natureOfSupply", e.target.value)}
              placeholder="Plumbing Materials"
            />
          </Field>
          <Field label="Invoice no">
            <Input value={form.invoiceNumber} onChange={(e) => set("invoiceNumber", e.target.value)} />
          </Field>
          <Field label="Invoice date">
            <DateField value={form.invoiceDate} onChange={(iso) => set("invoiceDate", iso)} />
          </Field>
          <Field label="Invoice received date">
            <DateField
              value={form.invoiceReceivedDate}
              onChange={(iso) => set("invoiceReceivedDate", iso)}
            />
          </Field>
          <Field label="Payment due date">
            <DateField value={form.paymentDueDate} onChange={(iso) => set("paymentDueDate", iso)} />
          </Field>
          <Field label="Credit period">
            <Input
              value={form.creditPeriod}
              onChange={(e) => set("creditPeriod", e.target.value)}
              placeholder="30 days"
            />
          </Field>
          <Field label="Payment terms">
            <Input value={form.paymentTerms} onChange={(e) => set("paymentTerms", e.target.value)} />
          </Field>
        </div>
      </Section>

      <Section step={2} title="Amounts" hint="billed this time, and the order it sits under">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {moneyField("Original PO/WO value", "originalPoValue")}
          {moneyField("Amended PO/WO value", "amendedPoValue")}
          {moneyField("Final PO/WO value", "finalPoValue")}
        </div>

        <div className={group}>
          <Field label="Previous bill date" hint="blank if this is the first bill">
            <DateField
              value={form.previousBillDate}
              onChange={(iso) => set("previousBillDate", iso)}
            />
          </Field>
          {moneyField("Previous value of supply", "previousValueOfSupply")}
          <Field label="Present bill date">
            <DateField value={form.presentBillDate} onChange={(iso) => set("presentBillDate", iso)} />
          </Field>
          {moneyField("Present value of supply", "presentValueOfSupply", "this invoice, before tax")}
          {moneyField("Value of tax", "valueOfTax")}
          <Field label="% of supply">
            <Input
              type="number"
              {...noStep}
              step="any"
              value={form.percentOfSupply}
              onChange={(e) => set("percentOfSupply", e.target.value)}
              className="text-right"
              placeholder="100"
            />
          </Field>
        </div>
      </Section>

      <Section step={3} title="Deductions" hint="anything held back from the bill">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {moneyField("Less: TDS", "tds")}
          {moneyField("Less: Advance paid", "advancePaid")}
          {moneyField("Less: Debits if any", "debits")}
          {moneyField("Less: Retention", "retention")}
          {moneyField("Less: Hold / other", "holdOther")}
        </div>

        {/* The running sum sits on one line rather than stacked, to stay compact. */}
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-sm">
          <span className="text-zinc-600">
            Invoice value{" "}
            <span className="font-medium tabular-nums text-zinc-800">
              {money(totals.invoiceValue)}
            </span>
          </span>
          <span className="text-zinc-600">
            Deductions{" "}
            <span className="font-medium tabular-nums text-zinc-800">
              {totals.deductions ? `− ${money(totals.deductions)}` : "—"}
            </span>
          </span>
          <span className="ml-auto font-semibold text-zinc-900">
            Balance payable{" "}
            <span className="tabular-nums">{money(totals.payable)}</span>
          </span>
        </div>
      </Section>

      <Section step={4} title="Certification" hint="who signs it off">
        <div className={group}>
          <Field label="Accounts — prepared by">
            <Input value={form.preparedBy} onChange={(e) => set("preparedBy", e.target.value)} />
          </Field>
          <Field label="Finance head — checked by">
            <Input value={form.checkedBy} onChange={(e) => set("checkedBy", e.target.value)} />
          </Field>
          <Field label="Managing director — approved by">
            <Input value={form.approvedBy} onChange={(e) => set("approvedBy", e.target.value)} />
          </Field>
          <Field label="Payment recommend">
            <Input
              value={form.paymentRecommend}
              onChange={(e) => set("paymentRecommend", e.target.value)}
            />
          </Field>
        </div>
      </Section>

      {/*
        Pinned to the bottom of the dialog: the payable figure is the number
        that matters, and the buttons stay reachable without scrolling back
        down through a long form.
      */}
      <div className="sticky bottom-0 -mx-5 -mb-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-white/95 px-5 py-3 backdrop-blur">
        <div className="text-sm">
          <span className="text-zinc-500">Balance payable</span>
          <span className="ml-2 text-base font-semibold tabular-nums text-zinc-900">
            {money(totals.payable)}
          </span>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Spinner />}
            {saving ? "Saving…" : advice ? "Save changes" : "Add payment advice"}
          </Button>
        </div>
      </div>
    </form>
  );
}
