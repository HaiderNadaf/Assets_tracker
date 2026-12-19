"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  ClipboardList,
  FileText,
  FileUp,
  Landmark,
  Layers,
  ListChecks,
  Paperclip,
  Plus,
  RotateCcw,
  Save,
  ScrollText,
  Tag,
  Trash2,
  Truck,
  Wand2,
} from "lucide-react";

import DateField from "./DateField";
import MultiFileInput, { storedFileSlot, type FileSlot } from "./MultiFileInput";
import {
  Badge,
  Button,
  Field,
  Input,
  noStep,
  SectionCard,
  Select,
  Spinner,
  Textarea,
} from "./ui";
import {
  BUYER_PROFILES,
  CURRENCIES,
  DEFAULT_PO_TERMS,
  DEPARTMENTS,
  PO_CATEGORIES,
  PO_PURCHASING_GROUPS,
  PO_UNITS,
  VENDOR_CATEGORIES,
} from "@/lib/constants";

/** Select value for "Others" - not a real group name, never saved. */
const OTHER_GROUP = "__other__";
import { dateInput, money } from "@/lib/format";
import {
  apiError,
  createPurchaseOrder as createApi,
  extractPoFromPdf,
  fetchNextPoNumber,
  fetchNextVendorCode,
  fetchVendors,
  updatePurchaseOrder as updateApi,
} from "@/lib/api";
import {
  ENTITIES,
  GST_MODES,
  PO_STATUSES,
  type Entity,
  type GstMode,
  type PoFilterOptions,
  type PoItemKind,
  type PoStatus,
  type PurchaseOrder,
  type NextPoNumber,
  type Vendor,
} from "@/lib/types";

/* ------------------------------------------------------------------ */
/* Form state                                                          */
/* ------------------------------------------------------------------ */

interface PartyState {
  name: string;
  address: string;
  gstNumber: string;
}

/** One grid row as the form holds it — numbers stay strings while being typed. */
interface ItemRow {
  key: string;
  /**
   * The saved line's own id, sent back on save so it survives edits. Goods
   * receipts (GRNs) point at PO lines by this id, so a line that kept getting
   * a fresh one would lose everything already received against it.
   */
  itemId?: string;
  kind: PoItemKind;
  name: string;
  description: string;
  hsnCode: string;
  quantity: string;
  unit: string;
  price: string;
  /** This line's own GST rate; "0" for an exempt item. */
  gstPercent: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

interface LineTax {
  taxable: number;
  gst: number;
  cgst: number;
  sgst: number;
  igst: number;
}

/**
 * Each line's tax, the same way the server works it out: the discount is shared
 * across priced lines by amount, then tax is rounded per line, and under
 * CGST+SGST each half is rounded on its own.
 */
function computeLineTaxes(rows: ItemRow[], discountInput: string, mode: GstMode): LineTax[] {
  const amounts = rows.map((r) =>
    r.kind === "heading" ? 0 : round2((Number(r.quantity) || 0) * (Number(r.price) || 0))
  );
  const subTotal = round2(amounts.reduce((s, a) => s + a, 0));
  const discount = round2(Math.min(Math.max(0, Number(discountInput) || 0), subTotal));
  const lastPriced = amounts.reduce((last, a, i) => (a !== 0 ? i : last), -1);
  let left = discount;

  return rows.map((row, i) => {
    const amount = amounts[i] ?? 0;
    if (row.kind === "heading" || amount === 0) {
      return { taxable: 0, gst: 0, cgst: 0, sgst: 0, igst: 0 };
    }
    const share = i === lastPriced ? left : round2(subTotal ? (discount * amount) / subTotal : 0);
    left = round2(left - share);
    const taxable = round2(amount - share);
    const rate = Number(row.gstPercent) || 0;

    if (mode === "IGST") {
      const igst = round2((taxable * rate) / 100);
      return { taxable, gst: igst, cgst: 0, sgst: 0, igst };
    }
    const half = round2((taxable * rate) / 200);
    return { taxable, gst: round2(half * 2), cgst: half, sgst: half, igst: 0 };
  });
}

interface FormState {
  entity: Entity | "";
  poNumber: string;
  poDate: string;
  buyer: PartyState;
  supplier: PartyState & { contactPerson: string; phone: string; email: string };
  deliverTo: PartyState;
  vendorCode: string;
  currency: string;
  supplierRef: string;
  otherReference: string;
  paymentTerms: string;
  project: string;
  purchasingGroup: string;
  discount: string;
  gstPercent: string;
  gstMode: GstMode;
  status: PoStatus;
  expectedDate: string;
  department: string;
  requestedBy: string;
  approvedBy: string;
  notes: string;
}

let rowSeq = 0;
const nextKey = () => `po-row-${(rowSeq += 1)}`;

function emptyRow(kind: PoItemKind = "item", gstPercent = "18"): ItemRow {
  return {
    key: nextKey(),
    kind,
    name: "",
    description: "",
    hsnCode: "",
    quantity: kind === "heading" ? "" : "1",
    unit: kind === "heading" ? "" : "NOS",
    price: "",
    gstPercent,
  };
}

const emptyParty = (): PartyState => ({ name: "", address: "", gstNumber: "" });

function initialState(po?: PurchaseOrder): FormState {
  return {
    entity: po?.entity ?? "",
    poNumber: po?.poNumber ?? "",
    poDate: dateInput(po?.poDate) || dateInput(new Date()),
    buyer: po?.buyer ?? emptyParty(),
    supplier: {
      name: po?.supplier?.name ?? "",
      address: po?.supplier?.address ?? "",
      gstNumber: po?.supplier?.gstNumber ?? "",
      contactPerson: po?.supplier?.contactPerson ?? "",
      phone: po?.supplier?.phone ?? "",
      email: po?.supplier?.email ?? "",
    },
    deliverTo: po?.deliverTo ?? emptyParty(),
    vendorCode: po?.vendorCode ?? "",
    currency: po?.currency ?? "INR",
    supplierRef: po?.supplierRef ?? "",
    otherReference: po?.otherReference ?? "",
    paymentTerms: po?.paymentTerms ?? "",
    project: po?.project ?? "",
    purchasingGroup: po?.purchasingGroup ?? "",
    discount: po?.discount ? String(po.discount) : "",
    gstPercent: po?.gstPercent !== undefined ? String(po.gstPercent) : "18",
    gstMode: po?.gstMode ?? "CGST+SGST",
    status: po?.status ?? "Draft",
    expectedDate: dateInput(po?.expectedDate),
    department: po?.department ?? "",
    requestedBy: po?.requestedBy ?? "",
    approvedBy: po?.approvedBy ?? "",
    notes: po?.notes ?? "",
  };
}

function initialRows(po?: PurchaseOrder): ItemRow[] {
  const orderRate = po?.gstPercent !== undefined ? String(po.gstPercent) : "18";
  if (!po?.items?.length) return [emptyRow("item", orderRate)];
  return po.items.map((item) => ({
    key: nextKey(),
    itemId: item._id,
    kind: item.kind,
    name: item.name ?? "",
    description: item.description ?? "",
    hsnCode: item.hsnCode ?? "",
    quantity: item.quantity ? String(item.quantity) : "",
    unit: item.unit ?? "",
    price: item.price ? String(item.price) : "",
    // Orders saved before rates were per line come back with the order's rate.
    gstPercent: item.gstPercent !== undefined ? String(item.gstPercent) : orderRate,
  }));
}

/**
 * The printed S.No for each row, mirroring the server: a heading takes the next
 * number, the sub-rows beneath it take letters, and a plain item takes the next
 * number and closes the group.
 */
function computeLabels(rows: ItemRow[]): string[] {
  const labels: string[] = [];
  let group = 0;
  let letter = 0;
  let openGroup = false;

  for (const row of rows) {
    if (row.kind === "heading") {
      group += 1;
      letter = 0;
      openGroup = true;
      labels.push(String(group));
      continue;
    }

    if (row.kind === "sub" && openGroup) {
      labels.push(
        letter < 26
          ? String.fromCharCode(97 + letter)
          : `${String.fromCharCode(96 + Math.floor(letter / 26))}${String.fromCharCode(
              97 + (letter % 26)
            )}`
      );
      letter += 1;
      continue;
    }

    openGroup = false;
    group += 1;
    labels.push(String(group));
  }

  return labels;
}

const MAX_ATTACHMENTS = 10;
const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";

const KIND_LABELS: Record<PoItemKind, string> = {
  item: "Item",
  heading: "Group heading",
  sub: "Sub-item",
};

/* ------------------------------------------------------------------ */

export default function PurchaseOrderForm({
  order,
  options,
}: {
  order?: PurchaseOrder;
  options?: PoFilterOptions | null;
}) {
  const router = useRouter();
  const isEdit = !!order;
  // A new order always rounds to the rupee; an existing one keeps how it was created.
  const roundTotal = order ? !!order.roundTotal : true;

  const [form, setForm] = useState<FormState>(() => initialState(order));
  const [rows, setRows] = useState<ItemRow[]>(() => initialRows(order));
  const [terms, setTerms] = useState<string[]>(
    () => order?.terms ?? [...DEFAULT_PO_TERMS]
  );
  const [attachments, setAttachments] = useState<FileSlot[]>(() =>
    (order?.attachments ?? []).map(storedFileSlot)
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);

  /**
   * "Import from PDF or Photo": reads a vendor quotation/invoice/old PO - a
   * PDF, or a photo of one - and pre-fills the Supplier block and item grid
   * from it. Only offered when creating a new order - an existing one already
   * has its own data, and this would only overwrite edits in progress.
   * Deliberately does not touch GST% or tax mode: that's set deliberately by
   * the user, not guessed from a scan.
   */
  async function onPdfSelected(file: File) {
    setExtracting(true);
    const toastId = toast.loading("Reading document…");
    try {
      const data = await extractPoFromPdf(file);

      // GST exactly as the document states it. A rate the document does not
      // show stays at the form's own default rather than being guessed.
      const docMode = (GST_MODES as readonly string[]).includes(data.gstMode)
        ? (data.gstMode as GstMode)
        : null;
      const docRate = data.gstPercent !== null ? String(data.gstPercent) : null;

      setForm((f) => ({
        ...f,
        gstMode: docMode ?? f.gstMode,
        gstPercent: docRate ?? f.gstPercent,
        discount: data.discount > 0 ? String(data.discount) : f.discount,
        poDate: data.poDate || f.poDate,
        supplier: {
          name: data.supplier.name || f.supplier.name,
          address: data.supplier.address || f.supplier.address,
          gstNumber: data.supplier.gstNumber || f.supplier.gstNumber,
          contactPerson: data.supplier.contactPerson || f.supplier.contactPerson,
          phone: data.supplier.phone || f.supplier.phone,
          email: data.supplier.email || f.supplier.email,
        },
        vendorCode: data.vendorCode || f.vendorCode,
        currency: data.currency || f.currency,
        supplierRef: data.supplierRef || f.supplierRef,
        paymentTerms: data.paymentTerms || f.paymentTerms,
        notes: data.notes || f.notes,
      }));

      if (data.items.length) {
        setRows(
          data.items.map((item) => ({
            key: nextKey(),
            kind: "item",
            name: item.name,
            description: item.description,
            hsnCode: item.hsnCode,
            quantity: item.quantity ? String(item.quantity) : "1",
            unit: item.unit || "NOS",
            price: item.price ? String(item.price) : "",
            gstPercent:
              item.gstPercent !== null
                ? String(item.gstPercent)
                : (docRate ?? (form.gstPercent || "0")),
          }))
        );
      }

      const lineRates = Array.from(
        new Set(data.items.map((i) => i.gstPercent).filter((r): r is number => r !== null))
      );
      const rates = lineRates.length ? lineRates : docRate !== null ? [Number(docRate)] : [];
      const gstNote = rates.length
        ? `GST ${rates.map((r) => `${r}%`).join(", ")}${docMode ? ` (${docMode})` : ""}`
        : docMode
          ? `${docMode}, but no rate shown - check the GST %`
          : "no GST found on the document - check the GST %";
      toast.success(
        `Imported from PDF${
          data.items.length ? ` - ${data.items.length} item${data.items.length === 1 ? "" : "s"}` : ""
        }, ${gstNote}. Review everything before saving.`,
        { id: toastId, duration: 6000 }
      );
    } catch (err) {
      toast.error(apiError(err, "Could not read that PDF"), { id: toastId });
    } finally {
      setExtracting(false);
    }
  }

  // The vendor master, fetched once - a suggestion source only, so a failed
  // request leaves the Supplier section exactly as free-form as it always was.
  const [vendors, setVendors] = useState<Vendor[]>([]);
  useEffect(() => {
    fetchVendors()
      .then(setVendors)
      .catch(() => setVendors([]));
  }, []);

  // Picking a saved vendor's exact name fills in the rest of the Supplier
  // section from the vendor master, the same way choosing the company fills
  // in the buyer block.
  const matchedVendor = useMemo(
    () =>
      vendors.find(
        (v) => v.name.trim().toLowerCase() === form.supplier.name.trim().toLowerCase()
      ) ?? null,
    [vendors, form.supplier.name]
  );

  // New "what they supply" tags to fold into the vendor master on save - kept
  // separate from `matchedVendor.suppliesTags`, which is just a read-only
  // display of what the vendor master already knows.
  const [supplyTagInput, setSupplyTagInput] = useState("");
  const [supplyTags, setSupplyTags] = useState<string[]>([]);

  const addSupplyTag = () => {
    const value = supplyTagInput.trim();
    if (!value) return;
    const known = matchedVendor?.suppliesTags ?? [];
    const already = [...known, ...supplyTags].some(
      (t) => t.toLowerCase() === value.toLowerCase()
    );
    if (!already) setSupplyTags((list) => [...list, value]);
    setSupplyTagInput("");
  };

  const removeSupplyTag = (tag: string) =>
    setSupplyTags((list) => list.filter((t) => t !== tag));

  // Only asked for a brand-new vendor - a matched vendor already has its own
  // category, set from the Vendor tab. Suggestions merge the vendor master's
  // own categories with a starter list, same idea as the supplier datalist.
  const [supplierCategory, setSupplierCategory] = useState("");
  const categoryOptions = useMemo(
    () =>
      Array.from(
        new Set([...VENDOR_CATEGORIES, ...vendors.map((v) => v.category).filter(Boolean)])
      ).sort(),
    [vendors]
  );

  /**
   * A suggested code for a brand-new vendor, the same "Auto" pattern the PO
   * number uses. Only relevant when the supplier doesn't match a saved
   * vendor - a matched vendor's own code already fills the field, and
   * overriding that with a freshly generated one would be wrong. Debounced:
   * category is free text, so a fetch per keystroke would hammer the API.
   */
  const [autoVendorCode, setAutoVendorCode] = useState<string | null>(null);
  const [manualVendorCode, setManualVendorCode] = useState(isEdit);

  useEffect(() => {
    if (isEdit) return;
    let cancelled = false;
    const t = setTimeout(() => {
      // No category typed yet -> a new vendor would land in General, so the
      // suggestion matches that series until a category is actually picked.
      fetchNextVendorCode(supplierCategory || "General")
        .then((code) => {
          if (!cancelled) setAutoVendorCode(code);
        })
        .catch(() => {
          if (!cancelled) setAutoVendorCode(null);
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [isEdit, supplierCategory]);

  const vendorCode =
    !matchedVendor && !manualVendorCode ? (autoVendorCode ?? form.vendorCode) : form.vendorCode;

  function onSupplierNameChange(value: string) {
    const match = vendors.find(
      (v) => v.name.trim().toLowerCase() === value.trim().toLowerCase()
    );
    if (match) {
      setForm((f) => ({
        ...f,
        vendorCode: match.vendorCode || f.vendorCode,
        supplier: {
          name: match.name,
          gstNumber: match.gstNumber,
          address: match.address,
          contactPerson: match.contactPerson,
          phone: match.phone,
          email: match.email,
        },
      }));
    } else {
      setSupplier({ name: value });
    }
  }

  /**
   * The number the server would hand out next for this company, and whether the
   * user has overridden it.
   *
   * An existing order is never renumbered, so editing starts out "manual" and
   * the suggestion is never applied.
   */
  const [autoNumber, setAutoNumber] = useState<NextPoNumber | null>(null);
  const [manualNumber, setManualNumber] = useState(isEdit);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  // Ask for the next number whenever the company or the order date changes -
  // the date matters because the sequence restarts each financial year.
  useEffect(() => {
    if (isEdit || !form.entity) return;
    let cancelled = false;
    fetchNextPoNumber(form.entity, form.poDate)
      .then((next) => {
        if (!cancelled) setAutoNumber(next);
      })
      .catch(() => {
        // Suggestion only - a failure here must not block typing a number.
        if (!cancelled) setAutoNumber(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isEdit, form.entity, form.poDate]);

  /**
   * The suggestion, but only while it still belongs to the company on screen.
   *
   * Matching on entity is what stops a number fetched for GCC being shown, or
   * saved, against ENP in the moment after the company is switched and before
   * the new request lands.
   */
  const suggestion =
    !isEdit && form.entity && autoNumber?.entity === form.entity ? autoNumber : null;

  // Derived rather than written into form state: the field shows the suggestion
  // until the user types, and their own value from then on.
  const poNumber = manualNumber ? form.poNumber : (suggestion?.poNumber ?? form.poNumber);

  const setParty = (
    which: "buyer" | "deliverTo",
    patch: Partial<PartyState>
  ): void => setForm((f) => ({ ...f, [which]: { ...f[which], ...patch } }));

  const setSupplier = (patch: Partial<FormState["supplier"]>): void =>
    setForm((f) => ({ ...f, supplier: { ...f.supplier, ...patch } }));

  const updateRow = (key: string, patch: Partial<ItemRow>) =>
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  /**
   * Choosing the company fills the buyer and delivery blocks from its profile,
   * but never overwrites something already typed.
   *
   * The PO number is the exception: it belongs to the company's own series, so
   * switching company always re-derives it. Carrying GCC's 050 across to ENP
   * would merge two registers that are meant to be counted separately.
   */
  function onEntityChange(value: Entity | "") {
    const profile = value ? BUYER_PROFILES[value] : undefined;
    // Back to automatic: the number is re-derived from the new company's series.
    if (!isEdit) setManualNumber(false);
    setForm((f) => {
      const buyer = f.buyer.name ? f.buyer : profile ?? emptyParty();
      return {
        ...f,
        entity: value,
        buyer,
        deliverTo: f.deliverTo.name ? f.deliverTo : buyer,
      };
    });
  }

  const copyBuyerToDelivery = () => setForm((f) => ({ ...f, deliverTo: { ...f.buyer } }));

  /* -------- Row operations -------- */

  const addRow = (kind: PoItemKind) =>
    setRows((list) => [...list, emptyRow(kind, form.gstPercent || "0")]);

  /**
   * Changes the default rate, and moves every line still on the old default with
   * it. Lines given their own rate (a 0% item, say) keep it.
   */
  const setDefaultRate = (value: string) => {
    const previous = form.gstPercent;
    setRows((list) =>
      list.map((r) => (r.gstPercent === previous ? { ...r, gstPercent: value } : r))
    );
    set("gstPercent", value);
  };

  const removeRow = (key: string) =>
    setRows((list) => (list.length === 1 ? list : list.filter((r) => r.key !== key)));

  const moveRow = (key: string, delta: number) =>
    setRows((list) => {
      const at = list.findIndex((r) => r.key === key);
      const to = at + delta;
      if (at < 0 || to < 0 || to >= list.length) return list;
      const next = [...list];
      const [row] = next.splice(at, 1);
      next.splice(to, 0, row!);
      return next;
    });

  /* -------- Live totals, mirroring the server -------- */

  const lineTaxes = useMemo(
    () => computeLineTaxes(rows, form.discount, form.gstMode),
    [rows, form.discount, form.gstMode]
  );

  const totals = useMemo(() => {
    const subTotal = round2(
      rows
        .filter((r) => r.kind !== "heading")
        .reduce((sum, r) => sum + round2((Number(r.quantity) || 0) * (Number(r.price) || 0)), 0)
    );
    const discount = round2(Math.min(Math.max(0, Number(form.discount) || 0), subTotal));
    const taxable = round2(subTotal - discount);

    // The tax summed per rate, lowest first, as the totals ladder prints it.
    const slabMap = new Map<number, { rate: number; gst: number; cgst: number; sgst: number; igst: number }>();
    rows.forEach((r, i) => {
      if (r.kind === "heading") return;
      const rate = Number(r.gstPercent) || 0;
      const line = lineTaxes[i]!;
      const slab = slabMap.get(rate) ?? { rate, gst: 0, cgst: 0, sgst: 0, igst: 0 };
      slab.gst = round2(slab.gst + line.gst);
      slab.cgst = round2(slab.cgst + line.cgst);
      slab.sgst = round2(slab.sgst + line.sgst);
      slab.igst = round2(slab.igst + line.igst);
      slabMap.set(rate, slab);
    });
    const slabs = [...slabMap.values()].sort((a, b) => a.rate - b.rate);

    // One rate across every line: tax on the order total, as the server does.
    if (slabs.length === 1) {
      const rate = slabs[0]!.rate;
      const whole = round2((taxable * rate) / 100);
      const half = round2(whole / 2);
      const igst = form.gstMode === "IGST";
      slabs[0] = {
        rate,
        gst: whole,
        cgst: igst ? 0 : half,
        sgst: igst ? 0 : round2(whole - half),
        igst: igst ? whole : 0,
      };
    }
    const gstAmount = round2(slabs.reduce((s, x) => s + x.gst, 0));

    const exact = round2(taxable + gstAmount);
    // Half a rupee rounds up: 115.4 -> 115, 115.5 -> 116.
    const grandTotal = roundTotal ? Math.round(exact) : exact;

    return {
      subTotal,
      discount,
      taxable,
      gstAmount,
      slabs,
      roundOff: round2(grandTotal - exact),
      grandTotal,
    };
  }, [rows, lineTaxes, form.discount, form.gstMode, roundTotal]);

  // A 0% rate needs no tax line unless every line is exempt.
  const taxedSlabs = totals.slabs.filter((s) => s.rate !== 0);
  const shownSlabs = taxedSlabs.length ? taxedSlabs : totals.slabs.slice(0, 1);

  // The S.No each row will print with, so what you see while typing is what the
  // PDF produces.
  const labels = useMemo(() => computeLabels(rows), [rows]);

  /**
   * Says which series the number comes from, so it is never mistaken for the
   * company field sitting next to it.
   */
  const numberHint = isEdit
    ? "Changing this renumbers the order"
    : !form.entity
      ? "Pick the company first - it is numbered automatically"
      : suggestion
        ? manualNumber
          ? `Your own number. Next free for ${form.entity} is ${suggestion.poNumber}`
          : suggestion.financialYear
            ? `Next in ${form.entity}'s ${suggestion.financialYear} series - each company counts separately`
            : `Next in ${form.entity}'s series - each company counts separately`
        : "As printed, e.g. 049/2025-26";

  // Suppliers already used on a PO, plus every saved vendor - so a vendor with
  // no orders yet still shows up as a suggestion.
  const supplierSuggestions = useMemo(
    () =>
      Array.from(
        new Set([...(options?.suppliers ?? []), ...vendors.map((v) => v.name)])
      ).sort(),
    [options, vendors]
  );

  const departmentOptions = useMemo(
    () => Array.from(new Set([...DEPARTMENTS, ...(options?.departments ?? [])])).sort(),
    [options]
  );
  const projectOptions = useMemo(
    () => Array.from(new Set(options?.projects ?? [])).sort(),
    [options]
  );
  const purchasingGroupOptions = useMemo(
    () =>
      Array.from(
        new Set(
          [...PO_PURCHASING_GROUPS, ...(options?.purchasingGroups ?? [])]
            .map((g) => g.trim())
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b)),
    [options]
  );
  // True once "Others" is picked, so the typed-name box shows even while empty.
  const [purchasingGroupOther, setPurchasingGroupOther] = useState(false);
  // Worked out on render: a saved group that is not in the list shows as
  // "Others" with its name in the box.
  const isOtherGroup =
    purchasingGroupOther ||
    (form.purchasingGroup.trim() !== "" &&
      !purchasingGroupOptions.includes(form.purchasingGroup.trim()));
  const unitOptions = useMemo(
    () => Array.from(new Set([...PO_UNITS, ...(options?.units ?? [])])),
    [options]
  );

  /* -------- Validation + submit -------- */

  function validate(): boolean {
    const next: Record<string, string> = {};
    const nextRowErrors: Record<string, string> = {};

    if (!poNumber.trim()) next.poNumber = "Enter the PO number";
    if (!form.entity) next.entity = "Choose ENP or GCC";
    if (!form.supplier.name.trim()) next.supplierName = "Enter the supplier";
    const pricedRows = rows.filter(
      (r) => r.kind !== "heading" && (r.name.trim() || r.description.trim())
    );
    if (!pricedRows.length) next.items = "Add at least one priced line";
    if (Number(form.gstPercent) < 0 || Number(form.gstPercent) > 100)
      next.gstPercent = "GST must be between 0 and 100";
    if (pricedRows.some((r) => Number(r.gstPercent) < 0 || Number(r.gstPercent) > 100))
      next.items = "Each item's GST % must be between 0 and 100";
    if (Number(form.discount) < 0) next.discount = "Discount cannot be negative";
    if (form.supplier.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.supplier.email))
      next.supplierEmail = "Enter a valid email";
    if (
      form.poDate &&
      form.expectedDate &&
      new Date(form.expectedDate) < new Date(form.poDate)
    )
      next.expectedDate = "Delivery cannot be before the order date";

    // Contact person, phone and a per-line HSN/SAC code are only enforced when
    // raising a new order - an older order saved before this rule existed can
    // still be opened and re-saved without being forced to backfill data that
    // didn't used to be asked for.
    if (!isEdit) {
      if (!vendorCode.trim()) next.vendorCode = "Enter a vendor code";
      if (!form.supplier.contactPerson.trim())
        next.supplierContact = "Enter a contact person";
      if (!form.supplier.phone.trim()) next.supplierPhone = "Enter a phone number";
      for (const row of pricedRows) {
        if (!row.hsnCode.trim()) nextRowErrors[row.key] = "HSN/SAC is required";
      }
      if (Object.keys(nextRowErrors).length && !next.items) {
        next.items = "Add an HSN/SAC code for every item";
      }
    }

    setErrors(next);
    setRowErrors(nextRowErrors);
    return Object.keys(next).length === 0;
  }

  function buildFormData(): FormData {
    const fd = new FormData();
    fd.append("entity", form.entity);
    fd.append("poNumber", poNumber.trim());
    fd.append("poDate", form.poDate);
    fd.append("vendorCode", vendorCode.trim());
    fd.append("currency", form.currency.trim() || "INR");
    fd.append("supplierRef", form.supplierRef.trim());
    fd.append("otherReference", form.otherReference.trim());
    fd.append("paymentTerms", form.paymentTerms.trim());
    fd.append("project", form.project.trim());
    fd.append("purchasingGroup", form.purchasingGroup.trim());
    fd.append("discount", form.discount || "0");
    fd.append("gstPercent", form.gstPercent || "0");
    fd.append("gstMode", form.gstMode);
    fd.append("status", form.status);
    fd.append("expectedDate", form.expectedDate);
    fd.append("department", form.department.trim());
    fd.append("requestedBy", form.requestedBy.trim());
    fd.append("approvedBy", form.approvedBy.trim());
    fd.append("notes", form.notes.trim());

    fd.append("buyer", JSON.stringify(form.buyer));
    fd.append("deliverTo", JSON.stringify(form.deliverTo));
    fd.append("supplier", JSON.stringify(form.supplier));
    // Not part of the order itself - folded into the vendor master on save.
    fd.append("supplierSuppliesTags", JSON.stringify(supplyTags));
    fd.append("supplierCategory", supplierCategory.trim());

    // Blank rows are dropped rather than saved as empty lines.
    fd.append(
      "items",
      JSON.stringify(
        rows
          .filter((r) => r.name.trim() || r.description.trim())
          .map((r) => ({
            _id: r.itemId,
            kind: r.kind,
            name: r.name.trim(),
            description: r.description.trim(),
            hsnCode: r.hsnCode.trim(),
            quantity: Number(r.quantity) || 0,
            unit: r.unit.trim(),
            price: Number(r.price) || 0,
            gstPercent: Number(r.gstPercent) || 0,
          }))
      )
    );

    fd.append("terms", JSON.stringify(terms.map((t) => t.trim()).filter(Boolean)));

    // The id list sets the stored order server-side; new picks are appended.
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
    if (!validate()) {
      toast.error("Please fix the highlighted fields");
      return;
    }

    setSaving(true);
    try {
      const fd = buildFormData();
      const saved = isEdit ? await updateApi(order!._id, fd) : await createApi(fd);
      toast.success(isEdit ? "Purchase order updated" : `PO ${saved.poNumber} created`);
      router.push(`/purchase-orders/${encodeURIComponent(saved._id)}`);
      router.refresh();
    } catch (err) {
      const message = apiError(err, "Could not save the purchase order");
      toast.error(message);

      // Someone else took the number while this form was open. Nothing is
      // reserved until save, so fetch the next free one rather than leaving the
      // user to guess what it should be.
      if (!isEdit && /already in use/i.test(message) && form.entity) {
        try {
          const next = await fetchNextPoNumber(form.entity, form.poDate);
          setAutoNumber(next);
          setManualNumber(false);
          toast(`Moved on to ${next.poNumber} - press save again`, { icon: "🔢" });
        } catch {
          // Leave the typed number alone if even this fails.
        }
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {/* ---------------- Import from PDF or photo ---------------- */}
      {!isEdit && (
        <SectionCard
          title="Import from PDF or Photo"
          icon={<FileUp size={16} />}
          description="Upload a vendor quotation, invoice, or old PO - a PDF, or a photo of it - to pre-fill this form"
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
                Click to choose a PDF or photo, or drag one here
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
                if (file) void onPdfSelected(file);
              }}
            />
          </label>
          <p className="mt-2 text-xs text-zinc-500">
            Fills in the supplier and item details below - GST%, dates and
            everything else still need your own check before saving.
          </p>
        </SectionCard>
      )}

      {/* ---------------- Order header ---------------- */}
      <SectionCard
        title="Order"
        icon={<ClipboardList size={16} />}
        description="Who is ordering, the PO number, and when"
      >
        <div className={grid}>
          <Field label="Raised by" required error={errors.entity}>
            <Select
              value={form.entity}
              invalid={!!errors.entity}
              onChange={(e) => onEntityChange(e.target.value as Entity | "")}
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
            label="PO number"
            required
            error={errors.poNumber}
            hint={errors.poNumber ? undefined : numberHint}
          >
            <div className="flex items-center gap-2">
              <Input
                value={poNumber}
                invalid={!!errors.poNumber}
                onChange={(e) => {
                  // Typing takes over: the suggestion stops filling the field.
                  setManualNumber(true);
                  set("poNumber", e.target.value);
                }}
                placeholder="049/2025-26"
                className="font-mono"
              />
              {!isEdit && suggestion && manualNumber && (
                <button
                  type="button"
                  onClick={() => setManualNumber(false)}
                  title={`Use ${suggestion.poNumber}, the next number for ${form.entity}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-2.5 py-2 text-xs font-medium text-brand-800 hover:bg-brand-100"
                >
                  <RotateCcw size={13} />
                  Auto
                </button>
              )}
              {!isEdit && !manualNumber && poNumber && (
                <span
                  title="Filled automatically - type over it to use your own"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-brand-100 px-2 py-1.5 text-[11px] font-semibold text-brand-800"
                >
                  <Wand2 size={12} />
                  Auto
                </span>
              )}
            </div>
          </Field>

          <Field label="PO date">
            <DateField value={form.poDate} onChange={(iso) => set("poDate", iso)} />
          </Field>

          <Field label="Status">
            <Select
              value={form.status}
              onChange={(e) => set("status", e.target.value as PoStatus)}
            >
              {PO_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Expected delivery" error={errors.expectedDate}>
            <DateField
              value={form.expectedDate}
              invalid={!!errors.expectedDate}
              onChange={(iso) => set("expectedDate", iso)}
            />
          </Field>

          <Field label="Department">
            <Input
              list="po-departments"
              value={form.department}
              onChange={(e) => set("department", e.target.value)}
              placeholder="Which department is this for?"
            />
            <datalist id="po-departments">
              {departmentOptions.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </Field>

          <Field label="Supplier's ref." hint="Their quotation number">
            <Input
              value={form.supplierRef}
              onChange={(e) => set("supplierRef", e.target.value)}
              placeholder="FTMEP/1158/2026-27"
            />
          </Field>

          <Field label="Other reference(s)">
            <Input
              value={form.otherReference}
              onChange={(e) => set("otherReference", e.target.value)}
              placeholder="PROPOSAL"
            />
          </Field>

          <Field label="Requested by">
            <Input
              value={form.requestedBy}
              onChange={(e) => set("requestedBy", e.target.value)}
            />
          </Field>

          <Field label="Currency">
            <Select value={form.currency} onChange={(e) => set("currency", e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Payment terms" hint="Printed on the order header">
            <Input
              value={form.paymentTerms}
              onChange={(e) => set("paymentTerms", e.target.value)}
              placeholder="As per PO / quotation"
            />
          </Field>

          <Field label="Project" hint="The job this order is raised against">
            <Input
              list="po-projects"
              value={form.project}
              onChange={(e) => set("project", e.target.value)}
              placeholder="Construction of Warehouse"
            />
            <datalist id="po-projects">
              {projectOptions.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </Field>

          <Field label="Purchasing group">
            <Select
              value={isOtherGroup ? OTHER_GROUP : form.purchasingGroup.trim()}
              onChange={(e) => {
                const v = e.target.value;
                if (v === OTHER_GROUP) {
                  setPurchasingGroupOther(true);
                  set("purchasingGroup", "");
                } else {
                  setPurchasingGroupOther(false);
                  set("purchasingGroup", v);
                }
              }}
            >
              <option value="">Select purchasing group…</option>
              {purchasingGroupOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
              <option value={OTHER_GROUP}>Others</option>
            </Select>
            {isOtherGroup && (
              <Input
                value={form.purchasingGroup}
                onChange={(e) => set("purchasingGroup", e.target.value)}
                placeholder="Type the purchasing group"
                autoFocus={purchasingGroupOther}
              />
            )}
          </Field>
        </div>
      </SectionCard>

      {/* ---------------- Supplier ---------------- */}
      <SectionCard
        title="Supplier"
        icon={<Building2 size={16} />}
        description="Who the order is placed with"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Supplier name"
            required
            error={errors.supplierName}
            hint={
              errors.supplierName
                ? undefined
                : "Pick a saved vendor to fill in their details, or type a new one"
            }
            className="sm:col-span-2"
          >
            <Input
              list="po-suppliers"
              value={form.supplier.name}
              invalid={!!errors.supplierName}
              onChange={(e) => onSupplierNameChange(e.target.value)}
              placeholder="FUTURE TECH MEP SERVICES"
            />
            <datalist id="po-suppliers">
              {supplierSuggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>

          {!matchedVendor && (
            <Field
              label="Category"
              className="sm:col-span-2"
              hint="Pick one, or type a new category - only asked for a brand-new vendor"
            >
              <Input
                list="po-vendor-categories"
                value={supplierCategory}
                onChange={(e) => setSupplierCategory(e.target.value)}
                placeholder="Steel & Structural"
              />
              <datalist id="po-vendor-categories">
                {categoryOptions.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
          )}

          <div className="sm:col-span-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
              <Tag size={13} />
              What do they supply?
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Saved to the vendor list even if it isn&rsquo;t part of this order - helps you
              find this vendor later.
            </p>

            {(matchedVendor?.suppliesTags.length || supplyTags.length) ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {(matchedVendor?.suppliesTags ?? []).map((tag) => (
                  <Badge key={`known-${tag}`} className="bg-brand-100 text-brand-800 ring-brand-200">
                    {tag}
                  </Badge>
                ))}
                {supplyTags.map((tag) => (
                  <span
                    key={`new-${tag}`}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-brand-400 bg-white px-2.5 py-1 text-xs font-medium text-brand-700"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeSupplyTag(tag)}
                      aria-label={`Remove ${tag}`}
                      className="rounded-full hover:bg-brand-50"
                    >
                      <Trash2 size={11} />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="mt-2.5 flex items-center gap-2">
              <Input
                value={supplyTagInput}
                onChange={(e) => setSupplyTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSupplyTag();
                  }
                }}
                placeholder="Brick"
                className="max-w-[220px]"
              />
              <Button type="button" variant="secondary" onClick={addSupplyTag}>
                <Plus size={14} />
                Add
              </Button>
            </div>
          </div>

          <Field label="GST number">
            <Input
              value={form.supplier.gstNumber}
              onChange={(e) => setSupplier({ gstNumber: e.target.value.toUpperCase() })}
              placeholder="29BFRPD9068Q1Z9"
              className="font-mono uppercase"
            />
          </Field>

          <Field
            label="Vendor code"
            required={!isEdit}
            error={errors.vendorCode}
            hint={matchedVendor ? "Their code in your vendor master" : undefined}
          >
            <div className="flex items-center gap-2">
              <Input
                value={vendorCode}
                invalid={!!errors.vendorCode}
                onChange={(e) => {
                  setManualVendorCode(true);
                  set("vendorCode", e.target.value);
                }}
                placeholder="SCPRO14"
                className="font-mono"
              />
              {!isEdit && !matchedVendor && autoVendorCode && manualVendorCode && (
                <button
                  type="button"
                  onClick={() => setManualVendorCode(false)}
                  title={`Use ${autoVendorCode}, the next free code`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-2.5 py-2 text-xs font-medium text-brand-800 hover:bg-brand-100"
                >
                  <RotateCcw size={13} />
                  Auto
                </button>
              )}
              {!isEdit && !matchedVendor && !manualVendorCode && vendorCode && (
                <span
                  title="Filled automatically for this new vendor - type over it to use your own"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-brand-100 px-2 py-1.5 text-[11px] font-semibold text-brand-800"
                >
                  <Wand2 size={12} />
                  Auto
                </span>
              )}
            </div>
          </Field>

          <Field label="Address" className="sm:col-span-2">
            <Textarea
              rows={2}
              value={form.supplier.address}
              onChange={(e) => setSupplier({ address: e.target.value })}
              placeholder="Office no-1 no-44, Shivasmruthy, Banjara Layout, Horamavu Bangalore-560043."
            />
          </Field>

          <Field
            label="Contact person"
            required={!isEdit}
            error={errors.supplierContact}
          >
            <Input
              value={form.supplier.contactPerson}
              invalid={!!errors.supplierContact}
              onChange={(e) => setSupplier({ contactPerson: e.target.value })}
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Phone" required={!isEdit} error={errors.supplierPhone}>
              <Input
                value={form.supplier.phone}
                invalid={!!errors.supplierPhone}
                onChange={(e) => setSupplier({ phone: e.target.value })}
              />
            </Field>
            <Field label="Email" error={errors.supplierEmail}>
              <Input
                type="email"
                value={form.supplier.email}
                invalid={!!errors.supplierEmail}
                onChange={(e) => setSupplier({ email: e.target.value })}
              />
            </Field>
          </div>
        </div>
      </SectionCard>

      {/* ---------------- Addresses ---------------- */}
      <SectionCard
        title="Addresses"
        icon={<Landmark size={16} />}
        description="Printed at the top of the order — pre-filled from the company profile"
        action={
          <button
            type="button"
            onClick={copyBuyerToDelivery}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <Truck size={14} />
            Deliver to buyer address
          </button>
        }
      >
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
              Buyer
            </p>
            <Field label="Name">
              <Input
                value={form.buyer.name}
                onChange={(e) => setParty("buyer", { name: e.target.value })}
              />
            </Field>
            <Field label="Address">
              <Textarea
                rows={3}
                value={form.buyer.address}
                onChange={(e) => setParty("buyer", { address: e.target.value })}
              />
            </Field>
            <Field label="GSTN">
              <Input
                value={form.buyer.gstNumber}
                onChange={(e) =>
                  setParty("buyer", { gstNumber: e.target.value.toUpperCase() })
                }
                className="font-mono uppercase"
              />
            </Field>
          </div>

          <div className="flex flex-col gap-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
              Place of delivery
            </p>
            <Field label="Name">
              <Input
                value={form.deliverTo.name}
                onChange={(e) => setParty("deliverTo", { name: e.target.value })}
              />
            </Field>
            <Field label="Address">
              <Textarea
                rows={3}
                value={form.deliverTo.address}
                onChange={(e) => setParty("deliverTo", { address: e.target.value })}
              />
            </Field>
            <Field label="GSTN">
              <Input
                value={form.deliverTo.gstNumber}
                onChange={(e) =>
                  setParty("deliverTo", { gstNumber: e.target.value.toUpperCase() })
                }
                className="font-mono uppercase"
              />
            </Field>
          </div>
        </div>
      </SectionCard>

      {/* ---------------- Line items ---------------- */}
      <SectionCard
        title="Items"
        icon={<Layers size={16} />}
        description="A group heading numbers as 1, 2, 3 and its sub-items as a, b, c"
      >
        {errors.items && <p className="mb-3 text-xs text-rose-600">{errors.items}</p>}

        <div className="flex flex-col gap-3">
          {rows.map((row, index) => {
            const heading = row.kind === "heading";
            const amount = (Number(row.quantity) || 0) * (Number(row.price) || 0);
            const tax = lineTaxes[index];
            const rate = Number(row.gstPercent) || 0;

            return (
              <div
                key={row.key}
                className={
                  heading
                    ? "rounded-lg border border-brand-200 bg-brand-50/60 p-3"
                    : "rounded-lg border border-zinc-200 bg-white p-3"
                }
                style={row.kind === "sub" ? { marginLeft: 20 } : undefined}
              >
                <div className="mb-2.5 flex flex-wrap items-center gap-2">
                  <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-zinc-900 px-1.5 font-mono text-[11px] font-bold text-white">
                    {labels[index]}
                  </span>

                  <Select
                    value={row.kind}
                    onChange={(e) =>
                      updateRow(row.key, { kind: e.target.value as PoItemKind })
                    }
                    className="w-auto py-1 text-xs"
                  >
                    {(Object.keys(KIND_LABELS) as PoItemKind[]).map((k) => (
                      <option key={k} value={k}>
                        {KIND_LABELS[k]}
                      </option>
                    ))}
                  </Select>

                  {!heading && (
                    <span className="text-xs font-semibold text-zinc-700">
                      {money(amount)}
                    </span>
                  )}
                  {!heading && tax && (
                    <span className="text-[11px] text-zinc-500">
                      {rate === 0
                        ? "No GST"
                        : form.gstMode === "IGST"
                          ? `IGST ${rate}% ${money(tax.igst)}`
                          : `CGST ${rate / 2}% ${money(tax.cgst)} · SGST ${rate / 2}% ${money(tax.sgst)}`}
                    </span>
                  )}

                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveRow(row.key, -1)}
                      disabled={index === 0}
                      aria-label="Move up"
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-30"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveRow(row.key, 1)}
                      disabled={index === rows.length - 1}
                      aria-label="Move down"
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-30"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRow(row.key)}
                      disabled={rows.length === 1}
                      aria-label="Remove line"
                      className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {heading ? (
                  <Field label="Group name">
                    <Input
                      list="po-categories"
                      value={row.name}
                      onChange={(e) => updateRow(row.key, { name: e.target.value })}
                      placeholder="Kitchen Wood"
                      className="font-semibold"
                    />
                  </Field>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-12">
                    <Field label="Product name" className="col-span-2 lg:col-span-4">
                      <Input
                        list="po-categories"
                        value={row.name}
                        onChange={(e) => updateRow(row.key, { name: e.target.value })}
                        placeholder="2RMT SS Kitchen Wood including filter"
                      />
                    </Field>
                    <Field label="Description" className="col-span-2 lg:col-span-2">
                      <Input
                        value={row.description}
                        onChange={(e) =>
                          updateRow(row.key, { description: e.target.value })
                        }
                        placeholder="Optional detail"
                      />
                    </Field>
                    <Field label="Qty" className="lg:col-span-1">
                      <Input
                        type="number"
                        {...noStep}
                        min={0}
                        step="any"
                        value={row.quantity}
                        onChange={(e) => updateRow(row.key, { quantity: e.target.value })}
                      />
                    </Field>
                    <Field label="Unit" className="lg:col-span-1">
                      <Input
                        list="po-units"
                        value={row.unit}
                        onChange={(e) => updateRow(row.key, { unit: e.target.value })}
                      />
                    </Field>
                    <Field label="Price" className="lg:col-span-2">
                      <Input
                        type="number"
                        {...noStep}
                        min={0}
                        step="any"
                        value={row.price}
                        onChange={(e) => updateRow(row.key, { price: e.target.value })}
                      />
                    </Field>
                    <Field
                      label="HSN/SAC"
                      required={!isEdit}
                      error={rowErrors[row.key]}
                      className="lg:col-span-1"
                    >
                      <Input
                        value={row.hsnCode}
                        invalid={!!rowErrors[row.key]}
                        onChange={(e) => updateRow(row.key, { hsnCode: e.target.value })}
                      />
                    </Field>
                    <Field label="GST %" className="lg:col-span-1">
                      <Input
                        type="number"
                        {...noStep}
                        min={0}
                        max={100}
                        step="any"
                        value={row.gstPercent}
                        onChange={(e) => updateRow(row.key, { gstPercent: e.target.value })}
                      />
                    </Field>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <datalist id="po-units">
          {unitOptions.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <datalist id="po-categories">
          {PO_CATEGORIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => addRow("item")}>
            <Plus size={15} />
            Add item
          </Button>
          <Button type="button" variant="secondary" onClick={() => addRow("heading")}>
            <Plus size={15} />
            Add group heading
          </Button>
          <Button type="button" variant="secondary" onClick={() => addRow("sub")}>
            <Plus size={15} />
            Add sub-item
          </Button>
        </div>
      </SectionCard>

      {/* ---------------- Totals ---------------- */}
      <SectionCard
        title="Totals"
        icon={<FileText size={16} />}
        description="Discount comes off before GST is charged"
      >
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className={grid.replace("lg:grid-cols-3", "lg:grid-cols-2")}>
            <Field label="Less discount" error={errors.discount} hint="In rupees">
              <Input
                type="number"
                {...noStep}
                min={0}
                step="any"
                value={form.discount}
                invalid={!!errors.discount}
                onChange={(e) => set("discount", e.target.value)}
                placeholder="0"
              />
            </Field>
            <Field
              label="Default GST %"
              error={errors.gstPercent}
              hint="New items start at this rate. Set each item's own rate in its GST % box."
            >
              <Input
                type="number"
                {...noStep}
                min={0}
                max={100}
                step="any"
                value={form.gstPercent}
                invalid={!!errors.gstPercent}
                onChange={(e) => setDefaultRate(e.target.value)}
              />
            </Field>
            <Field label="Tax line" hint="How the tax prints on the PDF">
              <Select
                value={form.gstMode}
                onChange={(e) => set("gstMode", e.target.value as GstMode)}
              >
                {GST_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m === "GST" ? "Single GST line" : m}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Approved by">
              <Input
                value={form.approvedBy}
                onChange={(e) => set("approvedBy", e.target.value)}
              />
            </Field>
          </div>

          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4">
            <dl className="flex flex-col gap-2 text-sm">
              <Row label="Total" value={money(totals.subTotal)} />
              {totals.discount > 0 && (
                <Row label="Less discount" value={`- ${money(totals.discount)}`} />
              )}
              <Row label="Total amount" value={money(totals.taxable)} />
              {shownSlabs.map((s) =>
                form.gstMode === "CGST+SGST" ? (
                  <Fragment key={s.rate}>
                    <Row label={`CGST @ ${s.rate / 2}%`} value={money(s.cgst)} />
                    <Row label={`SGST @ ${s.rate / 2}%`} value={money(s.sgst)} />
                  </Fragment>
                ) : (
                  <Row
                    key={s.rate}
                    label={`${form.gstMode === "IGST" ? "IGST" : "GST"} @ ${s.rate}%`}
                    value={money(form.gstMode === "IGST" ? s.igst : s.gst)}
                  />
                )
              )}
              {totals.roundOff !== 0 && (
                <Row
                  label="Round off"
                  value={`${totals.roundOff > 0 ? "+" : "-"} ${money(Math.abs(totals.roundOff))}`}
                />
              )}
              <div className="mt-1 flex items-center justify-between border-t border-zinc-300 pt-2">
                <dt className="text-sm font-semibold text-zinc-800">Sub total</dt>
                <dd className="text-base font-bold text-brand-700">
                  {money(totals.grandTotal)}
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-[11px] text-zinc-500">
              {rows.filter((r) => r.kind !== "heading").length} priced line
              {rows.filter((r) => r.kind !== "heading").length === 1 ? "" : "s"}
            </p>
          </div>
        </div>
      </SectionCard>

      {/* ---------------- Terms + attachments ---------------- */}
      <SectionCard
        title="Terms & attachments"
        icon={<ScrollText size={16} />}
        description="Printed under the grid, numbered in order"
      >
        <div className="flex flex-col gap-3">
          {terms.map((term, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-2 w-4 shrink-0 text-sm font-semibold text-zinc-500">
                {i + 1}
              </span>
              <Input
                value={term}
                onChange={(e) =>
                  setTerms((list) => list.map((t, j) => (j === i ? e.target.value : t)))
                }
                placeholder="Delivery: Within 3 days after receipt of PO"
              />
              <button
                type="button"
                onClick={() => setTerms((list) => list.filter((_, j) => j !== i))}
                aria-label={`Remove term ${i + 1}`}
                className="mt-1 rounded p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setTerms((list) => [...list, ""])}
            >
              <ListChecks size={15} />
              Add term
            </Button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <MultiFileInput
            label="Attachments"
            hint="Quotations, proposals, the signed copy"
            accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
            slots={attachments}
            onChange={setAttachments}
            max={MAX_ATTACHMENTS}
          />
          <Field label="Notes" hint="Printed under the terms">
            <Textarea
              rows={4}
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
            />
          </Field>
        </div>
      </SectionCard>

      {/* ---------------- Save ---------------- */}
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white/95 p-3 shadow-lg backdrop-blur">
        <div className="flex items-center gap-2 text-sm text-zinc-600">
          <Paperclip size={15} className="text-zinc-400" />
          <span>
            {form.poNumber ? (
              <>
                PO <span className="font-mono font-semibold">{form.poNumber}</span>
              </>
            ) : (
              "New purchase order"
            )}
          </span>
          <Badge className="bg-brand-100 text-brand-800 ring-brand-200">
            {money(totals.grandTotal)}
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? <Spinner /> : <Save size={15} />}
            {saving ? "Saving…" : isEdit ? "Save changes" : "Create purchase order"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-zinc-600">{label}</dt>
      <dd className="font-medium text-zinc-800">{value}</dd>
    </div>
  );
}
