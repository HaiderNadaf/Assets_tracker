"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Plus, RotateCcw, Trash2, Wand2 } from "lucide-react";
import clsx from "clsx";

import DateField from "./DateField";
import { Button, Checkbox, Field, Input, Select, Spinner, Textarea } from "./ui";
import { GATE_PASS_PURPOSES, STORE_UNITS } from "@/lib/constants";
import { dateInput } from "@/lib/format";
import { fetchNextPassNumber, fetchStoreItems, fetchAssets, type GatePassInput } from "@/lib/api";
import {
  ENTITIES,
  type Asset,
  type Entity,
  type GatePass,
  type GatePassDirection,
  type GatePassSource,
  type StoreItem,
} from "@/lib/types";

/**
 * Issuing a gate pass.
 *
 * A line can point at a tagged asset, a store line, or be typed in free -
 * because what actually leaves a property is a mix of all three, and a gate
 * book that only accepted one of them would get bypassed for the rest.
 */

interface LineRow {
  key: string;
  source: GatePassSource;
  refCode: string;
  name: string;
  quantity: string;
  unit: string;
  remarks: string;
  /** Preserved across an edit so a recorded return is never undone by the form. */
  returnedQuantity: number;
  _id?: string;
}

let seq = 0;
const nextKey = () => `gp-line-${(seq += 1)}`;

const emptyLine = (): LineRow => ({
  key: nextKey(),
  source: "other",
  refCode: "",
  name: "",
  quantity: "1",
  unit: "NOS",
  remarks: "",
  returnedQuantity: 0,
});

export default function GatePassForm({
  pass,
  saving,
  onCancel,
  onSave,
}: {
  pass?: GatePass;
  saving: boolean;
  onCancel: () => void;
  onSave: (payload: GatePassInput) => void;
}) {
  const isEdit = !!pass;

  const [entity, setEntity] = useState<Entity | "">((pass?.entity as Entity) ?? "");
  const [direction, setDirection] = useState<GatePassDirection>(pass?.direction ?? "outward");
  const [passNumber, setPassNumber] = useState(pass?.passNumber ?? "");
  const [passDate, setPassDate] = useState(dateInput(pass?.passDate) || dateInput(new Date()));
  const [purpose, setPurpose] = useState(pass?.purpose ?? GATE_PASS_PURPOSES[0]);

  const [partyName, setPartyName] = useState(pass?.partyName ?? "");
  const [partyAddress, setPartyAddress] = useState(pass?.partyAddress ?? "");
  const [contactPerson, setContactPerson] = useState(pass?.contactPerson ?? "");
  const [phone, setPhone] = useState(pass?.phone ?? "");
  const [vehicleNumber, setVehicleNumber] = useState(pass?.vehicleNumber ?? "");
  const [driverName, setDriverName] = useState(pass?.driverName ?? "");

  const [returnable, setReturnable] = useState(pass?.returnable ?? true);
  const [expectedReturnDate, setExpectedReturnDate] = useState(
    dateInput(pass?.expectedReturnDate)
  );

  const [issuedBy, setIssuedBy] = useState(pass?.issuedBy ?? "");
  const [approvedBy, setApprovedBy] = useState(pass?.approvedBy ?? "");
  const [securityCheckedBy, setSecurityCheckedBy] = useState(pass?.securityCheckedBy ?? "");
  const [notes, setNotes] = useState(pass?.notes ?? "");

  const [lines, setLines] = useState<LineRow[]>(() =>
    pass?.items?.length
      ? pass.items.map((i) => ({
          key: nextKey(),
          _id: i._id,
          source: i.source,
          refCode: i.refCode,
          name: i.name,
          quantity: String(i.quantity),
          unit: i.unit,
          remarks: i.remarks,
          returnedQuantity: i.returnedQuantity,
        }))
      : [emptyLine()]
  );

  const [errors, setErrors] = useState<Record<string, string>>({});

  // What can be put on a line, so picking an asset or a stock line fills the
  // name and unit instead of making someone retype them.
  const [assets, setAssets] = useState<Asset[]>([]);
  const [stock, setStock] = useState<StoreItem[]>([]);

  useEffect(() => {
    if (!entity) return;
    fetchAssets({ entity, limit: 500 })
      .then((r) => setAssets(r.data))
      .catch(() => setAssets([]));
    fetchStoreItems({ entity })
      .then(setStock)
      .catch(() => setStock([]));
  }, [entity]);

  // The next number in this company's series for this direction.
  const [autoNumber, setAutoNumber] = useState<string | null>(null);
  const [manualNumber, setManualNumber] = useState(isEdit);

  useEffect(() => {
    if (isEdit || !entity) return;
    let cancelled = false;
    fetchNextPassNumber(entity, direction)
      .then((n) => {
        if (!cancelled) setAutoNumber(n);
      })
      .catch(() => {
        if (!cancelled) setAutoNumber(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isEdit, entity, direction]);

  const shownNumber = manualNumber ? passNumber : (autoNumber ?? passNumber);

  const updateLine = (key: string, patch: Partial<LineRow>) =>
    setLines((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  /** Picking a tracked thing fills in what we already know about it. */
  function onPickRef(key: string, source: GatePassSource, refCode: string) {
    if (source === "asset") {
      const a = assets.find((x) => x.assetCode === refCode);
      updateLine(key, {
        refCode,
        name: a ? `${a.product}${a.brand ? ` — ${a.brand}` : ""}` : "",
        unit: "NOS",
      });
      return;
    }
    if (source === "store") {
      const s = stock.find((x) => x.itemCode === refCode);
      updateLine(key, { refCode, name: s?.name ?? "", unit: s?.unit ?? "NOS" });
      return;
    }
    updateLine(key, { refCode });
  }

  const totalQuantity = useMemo(
    () => lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0),
    [lines]
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!entity) next.entity = "Choose ENP or GCC";
    if (!shownNumber.trim()) next.passNumber = "Enter a pass number";
    if (!partyName.trim()) next.partyName = "Who is it going to / coming from?";
    if (!lines.some((l) => l.name.trim())) next.lines = "Add at least one item";
    setErrors(next);
    if (Object.keys(next).length) return;

    onSave({
      entity,
      passNumber: shownNumber.trim().toUpperCase(),
      direction,
      passDate: passDate || null,
      purpose: purpose.trim(),
      partyName: partyName.trim(),
      partyAddress: partyAddress.trim(),
      contactPerson: contactPerson.trim(),
      phone: phone.trim(),
      vehicleNumber: vehicleNumber.trim().toUpperCase(),
      driverName: driverName.trim(),
      returnable: direction === "outward" && returnable,
      expectedReturnDate: expectedReturnDate || null,
      items: lines
        .filter((l) => l.name.trim())
        .map((l) => ({
          _id: l._id ?? "",
          source: l.source,
          refCode: l.refCode.trim().toUpperCase(),
          name: l.name.trim(),
          quantity: Number(l.quantity) || 0,
          unit: l.unit.trim(),
          returnedQuantity: l.returnedQuantity,
          remarks: l.remarks.trim(),
        })),
      issuedBy: issuedBy.trim(),
      approvedBy: approvedBy.trim(),
      securityCheckedBy: securityCheckedBy.trim(),
      notes: notes.trim(),
    });
  }

  const grid = "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {/* Which way it is crossing */}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["outward", "Going out", ArrowUpFromLine],
            ["inward", "Coming in", ArrowDownToLine],
          ] as const
        ).map(([d, label, Icon]) => (
          <button
            key={d}
            type="button"
            disabled={isEdit}
            onClick={() => {
              setDirection(d);
              if (!isEdit) setManualNumber(false);
            }}
            className={clsx(
              "flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition disabled:opacity-60",
              direction === d
                ? "border-brand-500 bg-brand-50 text-brand-800 ring-1 ring-brand-500/30"
                : "border-zinc-200 text-zinc-600 hover:bg-zinc-50"
            )}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      <div className={grid}>
        <Field label="Company" required error={errors.entity}>
          <Select
            value={entity}
            invalid={!!errors.entity}
            disabled={isEdit}
            onChange={(e) => {
              setEntity(e.target.value as Entity | "");
              if (!isEdit) setManualNumber(false);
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

        <Field label="Pass number" required error={errors.passNumber}>
          <div className="flex items-center gap-2">
            <Input
              value={shownNumber}
              invalid={!!errors.passNumber}
              disabled={isEdit}
              onChange={(e) => {
                setManualNumber(true);
                setPassNumber(e.target.value.toUpperCase());
              }}
              className="font-mono uppercase"
            />
            {!isEdit && autoNumber && manualNumber && (
              <button
                type="button"
                onClick={() => setManualNumber(false)}
                title={`Use ${autoNumber}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-2.5 py-2 text-xs font-medium text-brand-800 hover:bg-brand-100"
              >
                <RotateCcw size={13} />
                Auto
              </button>
            )}
            {!isEdit && !manualNumber && shownNumber && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-brand-100 px-2 py-1.5 text-[11px] font-semibold text-brand-800">
                <Wand2 size={12} />
                Auto
              </span>
            )}
          </div>
        </Field>

        <Field label="Date">
          <DateField value={passDate} onChange={setPassDate} />
        </Field>

        <Field label="Purpose">
          <Input
            list="gate-pass-purposes"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
          />
          <datalist id="gate-pass-purposes">
            {GATE_PASS_PURPOSES.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </Field>
      </div>

      <div className={grid}>
        <Field
          label={direction === "outward" ? "Going to" : "Coming from"}
          required
          error={errors.partyName}
        >
          <Input
            value={partyName}
            invalid={!!errors.partyName}
            onChange={(e) => setPartyName(e.target.value)}
            placeholder="Cool Air Services"
          />
        </Field>
        <Field label="Contact person">
          <Input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
        </Field>
        <Field label="Phone">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label="Address">
          <Input value={partyAddress} onChange={(e) => setPartyAddress(e.target.value)} />
        </Field>
        <Field label="Vehicle number">
          <Input
            value={vehicleNumber}
            onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
            className="font-mono uppercase"
            placeholder="KA05AB1234"
          />
        </Field>
        <Field label="Driver / carried by">
          <Input value={driverName} onChange={(e) => setDriverName(e.target.value)} />
        </Field>

        {direction === "outward" && (
          <>
            <div className="flex items-end pb-2 sm:col-span-2 lg:col-span-1">
              <Checkbox
                label="Returnable — must come back"
                checked={returnable}
                onChange={(e) => setReturnable(e.target.checked)}
              />
            </div>
            {returnable && (
              <Field label="Expected back by">
                <DateField value={expectedReturnDate} onChange={setExpectedReturnDate} />
              </Field>
            )}
          </>
        )}
      </div>

      {/* ---------------- What is on the pass ---------------- */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between border-b border-zinc-200 pb-1.5">
          <h3 className="text-sm font-semibold text-zinc-800">Items on this pass</h3>
          <span className="text-xs text-zinc-500">{totalQuantity} total</span>
        </div>
        {errors.lines && <p className="text-xs text-rose-600">{errors.lines}</p>}

        <div className="flex flex-col gap-2">
          {lines.map((line) => (
            <div
              key={line.key}
              className="grid grid-cols-1 gap-2 rounded-lg border border-zinc-200 p-3 sm:grid-cols-2 lg:grid-cols-12"
            >
              <Field label="From" className="lg:col-span-2">
                <Select
                  value={line.source}
                  onChange={(e) =>
                    updateLine(line.key, {
                      source: e.target.value as GatePassSource,
                      refCode: "",
                      name: "",
                    })
                  }
                >
                  <option value="asset">Asset</option>
                  <option value="store">Store</option>
                  <option value="other">Other</option>
                </Select>
              </Field>

              {line.source !== "other" ? (
                <Field label={line.source === "asset" ? "FA code" : "Item code"} className="lg:col-span-2">
                  <Select
                    value={line.refCode}
                    onChange={(e) => onPickRef(line.key, line.source, e.target.value)}
                  >
                    <option value="">Select…</option>
                    {line.source === "asset"
                      ? assets.map((a) => (
                          <option key={a.assetCode} value={a.assetCode}>
                            {a.assetCode} — {a.product}
                          </option>
                        ))
                      : stock.map((s) => (
                          <option key={s.itemCode} value={s.itemCode}>
                            {s.itemCode} — {s.name}
                          </option>
                        ))}
                  </Select>
                </Field>
              ) : (
                <Field label="Ref" className="lg:col-span-2">
                  <Input
                    value={line.refCode}
                    onChange={(e) => updateLine(line.key, { refCode: e.target.value })}
                  />
                </Field>
              )}

              <Field label="Description" className="lg:col-span-3">
                <Input
                  value={line.name}
                  onChange={(e) => updateLine(line.key, { name: e.target.value })}
                  placeholder="What is it"
                />
              </Field>

              <Field label="Qty" className="lg:col-span-1">
                <Input
                  type="number"
                  step="any"
                  value={line.quantity}
                  onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                  className="text-right"
                />
              </Field>

              <Field label="Unit" className="lg:col-span-1">
                <Input
                  list="gate-pass-units"
                  value={line.unit}
                  onChange={(e) => updateLine(line.key, { unit: e.target.value.toUpperCase() })}
                  className="uppercase"
                />
              </Field>

              <Field label="Remarks" className="lg:col-span-2">
                <Input
                  value={line.remarks}
                  onChange={(e) => updateLine(line.key, { remarks: e.target.value })}
                />
              </Field>

              <div className="flex items-end pb-1 lg:col-span-1">
                <button
                  type="button"
                  onClick={() =>
                    setLines((rows) =>
                      rows.length === 1 ? [emptyLine()] : rows.filter((r) => r.key !== line.key)
                    )
                  }
                  title="Remove line"
                  className="rounded-md p-2 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              {line.returnedQuantity > 0 && (
                <p className="text-xs text-emerald-700 lg:col-span-12">
                  {line.returnedQuantity} of {line.quantity} already returned
                </p>
              )}
            </div>
          ))}
        </div>

        <datalist id="gate-pass-units">
          {STORE_UNITS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>

        <div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setLines((rows) => [...rows, emptyLine()])}
          >
            <Plus size={15} />
            Add line
          </Button>
        </div>
      </section>

      <div className={grid}>
        <Field label="Issued by">
          <Input value={issuedBy} onChange={(e) => setIssuedBy(e.target.value)} />
        </Field>
        <Field label="Approved by">
          <Input value={approvedBy} onChange={(e) => setApprovedBy(e.target.value)} />
        </Field>
        <Field label="Security checked by">
          <Input
            value={securityCheckedBy}
            onChange={(e) => setSecurityCheckedBy(e.target.value)}
          />
        </Field>
        <Field label="Notes">
          <Textarea rows={1} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>

      <div className="sticky bottom-0 -mx-5 -mb-4 flex justify-end gap-2 border-t border-zinc-200 bg-white/95 px-5 py-3 backdrop-blur">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving && <Spinner />}
          {saving ? "Saving…" : isEdit ? "Save changes" : "Issue pass"}
        </Button>
      </div>
    </form>
  );
}
