"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ClipboardList, FileUp, Package, Paperclip, Plus, Save, StickyNote, Trash2 } from "lucide-react";

import DateField from "./DateField";
import FileInput from "./FileInput";
import MultiFileInput, { fileSlotKey, storedFileSlot, type FileSlot } from "./MultiFileInput";
import { Button, buttonClass, Field, Input, SectionCard, Select, Spinner, Textarea } from "./ui";
import {
  apiError,
  createIndent,
  extractIndentFromDocument,
  fetchNextIndentNumber,
  updateIndent,
} from "@/lib/api";
import { STORE_DEPARTMENTS } from "@/lib/constants";
import { dateInput, money } from "@/lib/format";
import {
  ENTITIES,
  INDENT_STATUSES,
  type Indent,
  type IndentOptions,
  type IndentStatus,
} from "@/lib/types";

const MAX_ATTACHMENTS = 10;
/** Pre-filled as the approver on every new indent - can be removed or changed. */
const DEFAULT_APPROVER = "Bharath";
/** Select value for "Others" - not a real department name, never saved. */
const OTHERS = "__other__";
const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";

/** The company picked last time, so a run of new indents does not ask every time. */
const LAST_ENTITY_KEY = "indents.lastEntity";

function rememberedEntity(): string {
  try {
    return localStorage.getItem(LAST_ENTITY_KEY) ?? "";
  } catch {
    return "";
  }
}

function rememberEntity(entity: string): void {
  try {
    localStorage.setItem(LAST_ENTITY_KEY, entity);
  } catch {
    /* storage blocked - only the convenience is lost */
  }
}

const toNumber = (value: string): number => Number(value.replace(/,/g, ""));

const MAX_ITEMS = 100;

/** One editable item row. Numbers stay as typed text until save. */
interface ItemRow {
  key: string;
  name: string;
  quantity: string;
  unitPrice: string;
}

let rowSeq = 0;
const rowKey = () => `ir-${(rowSeq += 1)}`;
const blankRow = (): ItemRow => ({ key: rowKey(), name: "", quantity: "1", unitPrice: "" });
const isBlank = (r: ItemRow) => !r.name.trim() && !r.unitPrice.trim();

const rowQty = (r: ItemRow) => toNumber(r.quantity);
const rowPrice = (r: ItemRow) => (r.unitPrice.trim() === "" ? 0 : toNumber(r.unitPrice));
function rowAmount(r: ItemRow): number {
  const q = rowQty(r);
  const p = rowPrice(r);
  return Number.isFinite(q) && Number.isFinite(p) ? Math.round(q * p * 100) / 100 : 0;
}

type RowErrors = Record<string, { name?: string; quantity?: string; unitPrice?: string }>;

/**
 * Create / edit one indent, as a full page - the same shape as the PO form:
 * optional import from a bill, then the document header, the item rows, files and
 * notes. Saving goes to the indent's own page.
 */
export default function IndentForm({
  indent,
  options,
}: {
  /** The indent being edited; absent for a new one. */
  indent?: Indent;
  options: IndentOptions | null;
}) {
  const router = useRouter();
  const isEdit = !!indent;

  const [entity, setEntity] = useState(() => indent?.entity ?? rememberedEntity());
  const [date, setDate] = useState(() => dateInput(indent?.date ?? new Date()));
  const [status, setStatus] = useState<IndentStatus>(indent?.status ?? "Draft");
  const [department, setDepartment] = useState(indent?.department ?? "");
  const [requestedBy, setRequestedBy] = useState(indent?.requestedBy ?? "");
  // A new indent starts with the usual approver; an edited one shows its own.
  const [approvedBy, setApprovedBy] = useState(indent ? indent.approvedBy : DEFAULT_APPROVER);
  const [rows, setRows] = useState<ItemRow[]>(() =>
    indent?.items.length
      ? indent.items.map((i) => ({
          key: rowKey(),
          name: i.name,
          quantity: String(i.quantity),
          unitPrice: String(i.unitPrice),
        }))
      : [blankRow()]
  );
  const [rowErrors, setRowErrors] = useState<RowErrors>({});
  const [notes, setNotes] = useState(indent?.notes ?? "");
  /** True once "Others" is picked, so the typed name box shows even while empty. */
  const [departmentOther, setDepartmentOther] = useState(false);

  const [photo, setPhoto] = useState<File | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [attachments, setAttachments] = useState<FileSlot[]>(() =>
    (indent?.attachments ?? []).map(storedFileSlot)
  );

  const [nextNumber, setNextNumber] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);

  // Preview the number this indent will get. Only a preview: the server assigns
  // the real one on save, so two people filling the form at once never clash.
  const numberEntity = isEdit && entity === indent!.entity ? "" : entity;
  useEffect(() => {
    if (!numberEntity) return;
    let cancelled = false;
    fetchNextIndentNumber(numberEntity, date)
      .then((n) => {
        if (!cancelled) setNextNumber(n);
      })
      .catch(() => {
        if (!cancelled) setNextNumber(null);
      });
    return () => {
      cancelled = true;
    };
  }, [numberEntity, date]);

  const shownNumber = !numberEntity ? indent?.indentNumber || "—" : nextNumber ?? "…";

  const total = Math.round(rows.reduce((sum, r) => sum + rowAmount(r), 0) * 100) / 100;

  const updateRow = (key: string, patch: Partial<ItemRow>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function addRow() {
    if (rows.length >= MAX_ITEMS) {
      toast.error(`At most ${MAX_ITEMS} items per indent`);
      return;
    }
    const row = blankRow();
    setRows((rs) => [...rs, row]);
    // Put the cursor in the new row's name box once it renders.
    setTimeout(() => document.getElementById(`indent-item-${row.key}`)?.focus(), 0);
  }

  function removeRow(key: string) {
    // The last row is emptied rather than removed, so there is always one to type in.
    setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== key) : [blankRow()]));
    setRowErrors((e) => {
      const next = { ...e };
      delete next[key];
      return next;
    });
  }

  // The standard departments plus any typed under "Others" before, so a custom
  // one only has to be typed once.
  const departments = Array.from(
    new Set([...(options?.departments ?? []), ...STORE_DEPARTMENTS])
  ).sort((a, b) => a.localeCompare(b));

  // Worked out on render rather than stored: an edited indent whose department
  // is not in the list shows as "Others" with its name in the box.
  const isOtherDepartment =
    departmentOther || (department !== "" && !departments.includes(department));

  /**
   * "Import from PDF or Photo": reads a bill or quotation and adds every line
   * on it as an item row, plus the date. The file itself is added to the
   * attachments, so the bill is kept with the indent without a second upload.
   */
  async function onImport(file: File) {
    setExtracting(true);
    const toastId = toast.loading("Reading document…");
    try {
      const data = await extractIndentFromDocument(file);

      if (data.items.length) {
        const imported: ItemRow[] = data.items.map((i) => ({
          key: rowKey(),
          name: i.name,
          quantity: String(i.quantity),
          unitPrice: i.unitPrice ? String(i.unitPrice) : "",
        }));
        // Rows already typed are kept; empty ones make way for the bill's lines.
        setRows((rs) => [...rs.filter((r) => !isBlank(r)), ...imported].slice(0, MAX_ITEMS));
        setRowErrors({});
      }
      if (data.date) setDate(data.date);

      const source = [
        data.vendor && `Bought from ${data.vendor}`,
        data.billNumber && `Bill No. ${data.billNumber}`,
      ]
        .filter(Boolean)
        .join(" · ");
      const extra = [source, data.notes].filter(Boolean).join("\n");
      if (extra) setNotes((n) => (n.trim() ? `${n.trim()}\n${extra}` : extra));

      if (attachments.length < MAX_ATTACHMENTS) {
        setAttachments((slots) => [
          ...slots,
          {
            key: fileSlotKey(),
            file,
            preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
          },
        ]);
      }

      toast.success(
        data.items.length
          ? `Added ${data.items.length} item${data.items.length === 1 ? "" : "s"} from the document - check before saving`
          : "No items found on the document - the file was still attached",
        { id: toastId }
      );
    } catch (err) {
      toast.error(apiError(err, "Could not read that document"), { id: toastId });
    } finally {
      setExtracting(false);
    }
  }

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (!entity) next.entity = "Pick the company";
    if (!date) next.date = "Pick the date";
    if (isOtherDepartment && !department.trim()) next.department = "Type the department name";

    // Fully empty rows are ignored on save, so only half-filled ones are errors.
    const filled = rows.filter((r) => !isBlank(r));
    const nextRows: RowErrors = {};
    for (const r of filled) {
      const e: RowErrors[string] = {};
      if (!r.name.trim()) e.name = "Item name?";
      const q = rowQty(r);
      if (!Number.isFinite(q) || q <= 0) e.quantity = "More than 0";
      const p = rowPrice(r);
      if (!Number.isFinite(p) || p < 0) e.unitPrice = "0 or more";
      if (Object.keys(e).length) nextRows[r.key] = e;
    }
    if (!filled.length) next.items = "Add at least one item";

    setErrors(next);
    setRowErrors(nextRows);
    return Object.keys(next).length === 0 && Object.keys(nextRows).length === 0;
  }

  function buildFormData(): FormData {
    const fd = new FormData();
    fd.append("entity", entity);
    fd.append("date", date);
    fd.append("status", status);
    fd.append("department", department.trim());
    fd.append("requestedBy", requestedBy.trim());
    fd.append("approvedBy", approvedBy.trim());
    fd.append(
      "items",
      JSON.stringify(
        rows
          .filter((r) => !isBlank(r))
          .map((r) => ({ name: r.name.trim(), quantity: rowQty(r), unitPrice: rowPrice(r) }))
      )
    );
    fd.append("notes", notes.trim());

    if (photo) fd.append("photo", photo);
    if (photoRemoved && !photo) fd.append("removePhoto", "true");

    // The id list sets the kept files and their order; new picks are appended.
    fd.append(
      "attachmentIds",
      JSON.stringify(attachments.filter((s) => s.stored).map((s) => s.stored!.publicId))
    );
    attachments.forEach((s) => {
      if (s.file) fd.append("attachment", s.file);
    });
    return fd;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!validate()) {
      toast.error("Please fix the highlighted fields");
      return;
    }

    setSaving(true);
    try {
      const fd = buildFormData();
      const saved = isEdit ? await updateIndent(indent!._id, fd) : await createIndent(fd);
      rememberEntity(entity);
      toast.success(isEdit ? "Indent updated" : `Indent ${saved.indentNumber} created`);
      router.push(`/indents/${encodeURIComponent(saved._id)}`);
      router.refresh();
    } catch (err) {
      toast.error(apiError(err, "Could not save the indent"));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {/* ---------------- Import from PDF or photo ---------------- */}
      {!isEdit && (
        <SectionCard
          title="Import from PDF or Photo"
          icon={<FileUp size={16} />}
          description="Upload a bill or quotation - a PDF, or a photo of it - to pre-fill this form"
        >
          <label
            className={`flex cursor-pointer items-center justify-center gap-2.5 rounded-lg border-2 border-dashed px-4 py-6 text-sm transition ${
              extracting
                ? "cursor-not-allowed border-zinc-200 bg-zinc-50 text-zinc-400"
                : "border-brand-300 bg-brand-50/40 text-brand-700 hover:bg-brand-50"
            }`}
          >
            {extracting ? (
              <>
                <Spinner className="h-4 w-4" />
                Reading document…
              </>
            ) : (
              <>
                <FileUp size={16} />
                Click to choose a PDF or photo
              </>
            )}
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/jpg,image/png,image/webp,image/heic"
              disabled={extracting}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void onImport(file);
              }}
            />
          </label>
          <p className="mt-2 text-xs text-zinc-500">
            Adds every line on the bill as an item row, sets the date, and keeps the file as an attachment.
            Check everything before saving.
          </p>
        </SectionCard>
      )}

      {/* ---------------- Indent header ---------------- */}
      <SectionCard
        title="Indent"
        icon={<ClipboardList size={16} />}
        description="Which company, the indent number, and who is asking"
      >
        <div className={grid}>
          <Field label="Company" required error={errors.entity}>
            <Select value={entity} invalid={!!errors.entity} onChange={(e) => setEntity(e.target.value)}>
              <option value="">Select company…</option>
              {ENTITIES.map((en) => (
                <option key={en} value={en}>
                  {en}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Indent No."
            hint={numberEntity ? "Assigned automatically when you save" : undefined}
          >
            <Input value={entity ? shownNumber : "Pick the company first"} disabled readOnly />
          </Field>

          <Field label="Date" required error={errors.date}>
            <DateField value={date} onChange={setDate} invalid={!!errors.date} />
          </Field>

          <Field label="Department" error={errors.department}>
            <Select
              value={isOtherDepartment ? OTHERS : department}
              invalid={!!errors.department}
              onChange={(e) => {
                const v = e.target.value;
                if (v === OTHERS) {
                  setDepartmentOther(true);
                  setDepartment("");
                } else {
                  setDepartmentOther(false);
                  setDepartment(v);
                }
              }}
            >
              <option value="">Select department…</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
              <option value={OTHERS}>Others</option>
            </Select>
            {isOtherDepartment && (
              <Input
                value={department}
                invalid={!!errors.department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Type the department name"
                autoFocus={departmentOther}
              />
            )}
          </Field>

          <Field label="Requested by">
            <Input
              value={requestedBy}
              onChange={(e) => setRequestedBy(e.target.value)}
              list="indent-requesters"
              placeholder="Name of the person asking"
            />
            <datalist id="indent-requesters">
              {(options?.requesters ?? []).map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </Field>

          <Field label="Approved by">
            <Input
              value={approvedBy}
              onChange={(e) => setApprovedBy(e.target.value)}
              list="indent-approvers"
              placeholder="Name of the approver"
            />
            <datalist id="indent-approvers">
              {(options?.approvers ?? [DEFAULT_APPROVER]).map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </Field>

          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value as IndentStatus)}>
              {INDENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </SectionCard>

      {/* ---------------- Items ---------------- */}
      <SectionCard
        title="Items"
        icon={<Package size={16} />}
        description="What is needed, how many, and the price - add as many rows as you need"
        action={
          <Button type="button" variant="secondary" onClick={addRow}>
            <Plus size={15} />
            Add item
          </Button>
        }
      >
        <datalist id="indent-items">
          {(options?.items ?? []).map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>

        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs font-semibold text-zinc-600">
                <th className="w-10 px-2 py-2 text-center">#</th>
                <th className="px-2 py-2">
                  Item <span className="text-rose-500">*</span>
                </th>
                <th className="w-28 px-2 py-2">
                  Qty <span className="text-rose-500">*</span>
                </th>
                <th className="w-36 px-2 py-2">Price / unit (₹)</th>
                <th className="w-36 px-2 py-2 text-right">Amount</th>
                <th className="w-10 px-2 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((r, i) => {
                const e = rowErrors[r.key] ?? {};
                return (
                  <tr key={r.key} className="align-top">
                    <td className="px-2 py-2 pt-4 text-center text-xs text-zinc-500">{i + 1}</td>
                    <td className="px-2 py-2">
                      <Input
                        id={`indent-item-${r.key}`}
                        value={r.name}
                        invalid={!!e.name}
                        onChange={(ev) => updateRow(r.key, { name: ev.target.value })}
                        placeholder="e.g. LED bulb 9W"
                        list="indent-items"
                        aria-label={`Item ${i + 1} name`}
                        autoFocus={!isEdit && i === 0}
                      />
                      {e.name && <p className="mt-1 text-xs text-rose-600">{e.name}</p>}
                    </td>
                    <td className="px-2 py-2">
                      <Input
                        inputMode="decimal"
                        value={r.quantity}
                        invalid={!!e.quantity}
                        onChange={(ev) => updateRow(r.key, { quantity: ev.target.value })}
                        aria-label={`Item ${i + 1} quantity`}
                      />
                      {e.quantity && <p className="mt-1 text-xs text-rose-600">{e.quantity}</p>}
                    </td>
                    <td className="px-2 py-2">
                      <Input
                        inputMode="decimal"
                        value={r.unitPrice}
                        invalid={!!e.unitPrice}
                        onChange={(ev) => updateRow(r.key, { unitPrice: ev.target.value })}
                        placeholder="0.00"
                        aria-label={`Item ${i + 1} price per unit`}
                      />
                      {e.unitPrice && <p className="mt-1 text-xs text-rose-600">{e.unitPrice}</p>}
                    </td>
                    <td className="px-2 py-2 pt-4 text-right font-medium tabular-nums text-zinc-800">
                      {money(rowAmount(r), true)}
                    </td>
                    <td className="px-2 py-2 pt-3 text-center">
                      <button
                        type="button"
                        onClick={() => removeRow(r.key)}
                        aria-label={`Remove item ${i + 1}`}
                        title="Remove"
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-zinc-200">
                <td colSpan={4} className="px-2 py-3 text-right text-sm font-semibold text-zinc-700">
                  Total ({rows.filter((r) => !isBlank(r)).length} item
                  {rows.filter((r) => !isBlank(r)).length === 1 ? "" : "s"})
                </td>
                <td className="px-2 py-3 text-right text-base font-bold tabular-nums text-brand-700">
                  {money(total, true)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="mt-2 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline"
          >
            <Plus size={14} />
            Add another item
          </button>
          {errors.items && <p className="text-xs text-rose-600">{errors.items}</p>}
        </div>
      </SectionCard>

      {/* ---------------- Files ---------------- */}
      <SectionCard
        title="Photo & attachments"
        icon={<Paperclip size={16} />}
        description="A picture of the items, and the signed indent copy, bills or quotations"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <FileInput
            label="Item photo"
            existing={indent?.photo}
            file={photo}
            onFileChange={setPhoto}
            removed={photoRemoved}
            onRemovedChange={setPhotoRemoved}
            variant="image"
            hint="JPG, PNG or WEBP · max 10 MB · printed on the PDF"
          />
          <MultiFileInput
            label="Attachments"
            hint="Signed indent copy, bills, quotations"
            accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
            slots={attachments}
            onChange={setAttachments}
            max={MAX_ATTACHMENTS}
          />
        </div>
      </SectionCard>

      {/* ---------------- Notes ---------------- */}
      <SectionCard title="Notes" icon={<StickyNote size={16} />} description="Printed on the indent as the purpose">
        <Textarea
          rows={4}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Why it is needed, where it will be used, where it was bought…"
        />
      </SectionCard>

      <div className="flex items-center justify-end gap-2">
        <Link
          href={isEdit ? `/indents/${encodeURIComponent(indent!._id)}` : "/indents"}
          className={buttonClass("secondary")}
        >
          Cancel
        </Link>
        <Button type="submit" disabled={saving || extracting}>
          {saving ? <Spinner /> : <Save size={15} />}
          {saving ? "Saving…" : isEdit ? "Save changes" : "Create indent"}
        </Button>
      </div>
    </form>
  );
}
