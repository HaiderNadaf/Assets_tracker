"use client";

import { useEffect, useState } from "react";
import { RotateCcw, Wand2 } from "lucide-react";

import { Button, Checkbox, Field, Input, Select, Spinner, Textarea } from "./ui";
import {
  STORE_CATEGORIES,
  STORE_LOCATIONS,
  STORE_UNITS,
} from "@/lib/constants";
import { fetchNextItemCode } from "@/lib/api";
import { ENTITIES, type Entity, type StoreItem, type StoreOptions } from "@/lib/types";
import type { StoreItemInput } from "@/lib/api";

/**
 * Adding or editing a line in the stock register.
 *
 * Stock itself is never typed in here once the item exists - it only moves by
 * recording a receipt, issue or adjustment, so the register always has a
 * reason on file for every change. The one exception is the opening balance,
 * which a new item can start with and which is itself written as a movement.
 */

interface FormState {
  entity: Entity | "";
  itemCode: string;
  name: string;
  category: string;
  unit: string;
  location: string;
  hsnCode: string;
  reorderLevel: string;
  rate: string;
  openingStock: string;
  preferredVendor: string;
  notes: string;
  active: boolean;
}

function initialState(item?: StoreItem): FormState {
  return {
    entity: (item?.entity as Entity) ?? "",
    itemCode: item?.itemCode ?? "",
    name: item?.name ?? "",
    category: item?.category ?? "",
    unit: item?.unit ?? "NOS",
    location: item?.location ?? "",
    hsnCode: item?.hsnCode ?? "",
    reorderLevel: item?.reorderLevel ? String(item.reorderLevel) : "",
    rate: item?.rate ? String(item.rate) : "",
    openingStock: "",
    preferredVendor: item?.preferredVendor ?? "",
    active: item?.active ?? true,
    notes: item?.notes ?? "",
  };
}

export default function StoreItemForm({
  item,
  options,
  saving,
  onCancel,
  onSave,
}: {
  item?: StoreItem;
  options?: StoreOptions | null;
  saving: boolean;
  onCancel: () => void;
  onSave: (payload: StoreItemInput) => void;
}) {
  const isEdit = !!item;
  const [form, setForm] = useState<FormState>(() => initialState(item));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  // The next code in this company's series, same "Auto" pattern as FA codes.
  const [autoCode, setAutoCode] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState(isEdit);

  useEffect(() => {
    if (isEdit || !form.entity) return;
    let cancelled = false;
    fetchNextItemCode(form.entity)
      .then((c) => {
        if (!cancelled) setAutoCode(c);
      })
      .catch(() => {
        if (!cancelled) setAutoCode(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isEdit, form.entity]);

  const itemCode = manualCode ? form.itemCode : (autoCode ?? form.itemCode);

  const merged = (starter: string[], extra?: string[]) =>
    Array.from(new Set([...starter, ...(extra ?? [])])).sort();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.entity) next.entity = "Choose ENP or GCC";
    if (!itemCode.trim()) next.itemCode = "Enter an item code";
    if (!form.name.trim()) next.name = "Enter the item name";
    setErrors(next);
    if (Object.keys(next).length) return;

    onSave({
      entity: form.entity,
      itemCode: itemCode.trim().toUpperCase(),
      name: form.name.trim(),
      category: form.category.trim(),
      unit: form.unit.trim() || "NOS",
      location: form.location.trim(),
      hsnCode: form.hsnCode.trim(),
      reorderLevel: Number(form.reorderLevel) || 0,
      rate: Number(form.rate) || 0,
      preferredVendor: form.preferredVendor.trim(),
      notes: form.notes.trim(),
      active: form.active,
      ...(isEdit ? {} : { openingStock: Number(form.openingStock) || 0 }),
    });
  }

  const grid = "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className={grid}>
        <Field label="Company" required error={errors.entity}>
          <Select
            value={form.entity}
            invalid={!!errors.entity}
            disabled={isEdit}
            onChange={(e) => {
              set("entity", e.target.value as Entity | "");
              if (!isEdit) setManualCode(false);
            }}
          >
            <option value="">Select company…</option>
            {ENTITIES.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Item code"
          required
          error={errors.itemCode}
          hint={isEdit ? "Fixed — the movement history is filed under it" : undefined}
        >
          <div className="flex items-center gap-2">
            <Input
              value={itemCode}
              invalid={!!errors.itemCode}
              disabled={isEdit}
              onChange={(e) => {
                setManualCode(true);
                set("itemCode", e.target.value.toUpperCase());
              }}
              className="font-mono uppercase"
            />
            {!isEdit && autoCode && manualCode && (
              <button
                type="button"
                onClick={() => setManualCode(false)}
                title={`Use ${autoCode}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-2.5 py-2 text-xs font-medium text-brand-800 hover:bg-brand-100"
              >
                <RotateCcw size={13} />
                Auto
              </button>
            )}
            {!isEdit && !manualCode && itemCode && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-brand-100 px-2 py-1.5 text-[11px] font-semibold text-brand-800">
                <Wand2 size={12} />
                Auto
              </span>
            )}
          </div>
        </Field>

        <Field label="Item name" required error={errors.name}>
          <Input
            value={form.name}
            invalid={!!errors.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder="Basmati Rice"
          />
        </Field>

        <Field label="Category">
          <Input
            list="store-categories"
            value={form.category}
            onChange={(e) => set("category", e.target.value)}
          />
          <datalist id="store-categories">
            {merged(STORE_CATEGORIES, options?.categories).map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>

        <Field label="Unit">
          <Input
            list="store-units"
            value={form.unit}
            onChange={(e) => set("unit", e.target.value.toUpperCase())}
            className="uppercase"
          />
          <datalist id="store-units">
            {merged(STORE_UNITS, options?.units).map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </Field>

        <Field label="Kept in">
          <Input
            list="store-locations"
            value={form.location}
            onChange={(e) => set("location", e.target.value)}
          />
          <datalist id="store-locations">
            {merged(STORE_LOCATIONS, options?.locations).map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
        </Field>

        <Field label="Reorder level" hint="Flagged when stock falls to this">
          <Input
            type="number"
            step="any"
            value={form.reorderLevel}
            onChange={(e) => set("reorderLevel", e.target.value)}
            className="text-right"
          />
        </Field>

        <Field label={`Rate per ${form.unit || "unit"}`} hint="Used to value the stock">
          <Input
            type="number"
            step="any"
            value={form.rate}
            onChange={(e) => set("rate", e.target.value)}
            className="text-right"
          />
        </Field>

        {!isEdit && (
          <Field label="Opening stock" hint="Recorded as the first movement">
            <Input
              type="number"
              step="any"
              value={form.openingStock}
              onChange={(e) => set("openingStock", e.target.value)}
              className="text-right"
            />
          </Field>
        )}

        <Field label="Usual supplier">
          <Input
            list="store-vendors"
            value={form.preferredVendor}
            onChange={(e) => set("preferredVendor", e.target.value)}
          />
          <datalist id="store-vendors">
            {(options?.vendors ?? []).map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        </Field>

        <Field label="HSN/SAC">
          <Input
            value={form.hsnCode}
            onChange={(e) => set("hsnCode", e.target.value)}
            className="font-mono"
          />
        </Field>
      </div>

      <Field label="Notes">
        <Textarea rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>

      {isEdit && (
        <Checkbox
          label="Active — uncheck to retire this line while keeping its history"
          checked={form.active}
          onChange={(e) => set("active", e.target.checked)}
        />
      )}

      <div className="sticky bottom-0 -mx-5 -mb-4 flex justify-end gap-2 border-t border-zinc-200 bg-white/95 px-5 py-3 backdrop-blur">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving && <Spinner />}
          {saving ? "Saving…" : isEdit ? "Save changes" : "Add item"}
        </Button>
      </div>
    </form>
  );
}
