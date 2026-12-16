import axios, { AxiosError } from "axios";
import type {
  Asset,
  Grn,
  GrnQuery,
  GrnSummary,
  OpenPo,
  PoReceipts,
  Indent,
  IndentQuery,
  IndentSummary,
  IndentOptions,
  ExtractedIndentData,
  AssetQuery,
  ExtractedAssetData,
  ExtractedPoData,
  GatePass,
  GatePassQuery,
  GatePassSummary,
  FilterOptions,
  ListResponse,
  NextPoNumber,
  PaymentAdvice,
  PoFilterOptions,
  PoListResponse,
  PoQuery,
  PoStats,
  PurchaseOrder,
  Stats,
  StockMovement,
  StoreItem,
  StoreItemDetail,
  StoreOptions,
  StoreQuery,
  StoreSummary,
  MovementKind,
  Vendor,
} from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:5000";

export const api = axios.create({
  baseURL: `${API_BASE}/api`,
  withCredentials: true,
  timeout: 60000,
});

/** Turns any axios/network failure into a single readable sentence. */
export function apiError(err: unknown, fallback = "Something went wrong"): string {
  const e = err as AxiosError<{ message?: string; errors?: Record<string, string> }>;
  if (e?.response?.data?.errors) {
    return Object.values(e.response.data.errors).join(", ");
  }
  if (e?.response?.data?.message) return e.response.data.message;
  if (e?.code === "ECONNABORTED") return "Request timed out";
  if (e?.message === "Network Error") {
    return `Cannot reach the API at ${API_BASE}. Is the backend running?`;
  }
  return e?.message || fallback;
}

/**
 * Asset ids are FA codes typed by hand, so they can contain spaces or slashes.
 * Encoding here keeps them from breaking the path; the API decodes on the way in.
 */
const codePath = (id: string) => encodeURIComponent(id);

function toParams(query: Record<string, unknown>): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params[key] = String(value);
  }
  return params;
}

export async function fetchAssets(query: AssetQuery): Promise<ListResponse> {
  const { data } = await api.get<ListResponse>("/assets", {
    params: toParams(query as Record<string, unknown>),
  });
  return data;
}

export async function fetchAsset(id: string): Promise<Asset> {
  const { data } = await api.get<{ data: Asset }>(`/assets/${codePath(id)}`);
  return data.data;
}

export async function createAsset(form: FormData): Promise<Asset> {
  const { data } = await api.post<{ data: Asset }>("/assets", form);
  return data.data;
}

export async function updateAsset(id: string, form: FormData): Promise<Asset> {
  const { data } = await api.put<{ data: Asset }>(`/assets/${codePath(id)}`, form);
  return data.data;
}

export async function deleteAsset(id: string): Promise<void> {
  await api.delete(`/assets/${codePath(id)}`);
}

export async function addServiceRecord(id: string, form: FormData): Promise<Asset> {
  const { data } = await api.post<{ data: Asset }>(`/assets/${codePath(id)}/service`, form);
  return data.data;
}

export async function addTransfer(id: string, form: FormData): Promise<Asset> {
  const { data } = await api.post<{ data: Asset }>(`/assets/${codePath(id)}/transfer`, form);
  return data.data;
}

export async function verifyAsset(id: string, form: FormData): Promise<Asset> {
  const { data } = await api.post<{ data: Asset }>(`/assets/${codePath(id)}/verify`, form);
  return data.data;
}

export async function fetchOptions(): Promise<FilterOptions> {
  const { data } = await api.get<{ data: FilterOptions }>("/assets/meta/options");
  return data.data;
}

export async function fetchStats(): Promise<Stats> {
  const { data } = await api.get<{ data: Stats }>("/assets/meta/stats");
  return data.data;
}

/**
 * Fetches a file and saves it through a temporary object URL.
 *
 * A plain <a href> to the API would navigate the tab, so any error response
 * (a 503 while Mongo reconnects, a 404) replaces the app with raw JSON. Some
 * browsers also refuse cross-origin downloads without a `download` attribute.
 */
export async function downloadFile(url: string, fallbackName: string): Promise<void> {
  let response;
  try {
    response = await axios.get<Blob>(url, {
      responseType: "blob",
      withCredentials: true,
      timeout: 120000,
    });
  } catch (err) {
    // With responseType "blob" the error body is a Blob, not parsed JSON.
    let message: string | null = null;
    const data = (err as AxiosError).response?.data;
    if (data instanceof Blob) {
      const text = await data.text().catch(() => "");
      try {
        message = (JSON.parse(text) as { message?: string })?.message ?? null;
      } catch {
        message = null;
      }
    }
    throw new Error(message ?? apiError(err, "Download failed"));
  }

  const disposition = String(response.headers["content-disposition"] ?? "");
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  const name = match?.[1] ? decodeURIComponent(match[1]) : fallbackName;

  const href = URL.createObjectURL(response.data);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Give the browser a moment to take the blob before releasing it.
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}

/** Direct link to a single asset's one-page PDF record. */
export const invoiceUrl = (id: string) =>
  `${API_BASE}/api/assets/${codePath(id)}/invoice`;

/**
 * Direct link to the .xlsx export. Plain navigation rather than a fetch, so the
 * browser handles the download and the Content-Disposition filename.
 */
export function exportUrl(query: AssetQuery): string {
  const params = new URLSearchParams(toParams(query as Record<string, unknown>));
  const qs = params.toString();
  return `${API_BASE}/api/assets/export${qs ? `?${qs}` : ""}`;
}

/* ------------------------------------------------------------------ */
/* Purchase orders                                                     */
/* ------------------------------------------------------------------ */

export async function fetchPurchaseOrders(query: PoQuery): Promise<PoListResponse> {
  const { data } = await api.get<PoListResponse>("/purchase-orders", {
    params: toParams(query as Record<string, unknown>),
  });
  return data;
}

export async function fetchPurchaseOrder(id: string): Promise<PurchaseOrder> {
  const { data } = await api.get<{ data: PurchaseOrder }>(
    `/purchase-orders/${codePath(id)}`
  );
  return data.data;
}

export async function createPurchaseOrder(form: FormData): Promise<PurchaseOrder> {
  const { data } = await api.post<{ data: PurchaseOrder }>("/purchase-orders", form);
  return data.data;
}

export async function updatePurchaseOrder(
  id: string,
  form: FormData
): Promise<PurchaseOrder> {
  const { data } = await api.put<{ data: PurchaseOrder }>(
    `/purchase-orders/${codePath(id)}`,
    form
  );
  return data.data;
}

/** Moves an order along its workflow without reopening the whole form. */
export async function setPurchaseOrderStatus(
  id: string,
  status: string
): Promise<PurchaseOrder> {
  const { data } = await api.patch<{ data: PurchaseOrder }>(
    `/purchase-orders/${codePath(id)}/status`,
    { status }
  );
  return data.data;
}

export async function deletePurchaseOrder(id: string): Promise<void> {
  await api.delete(`/purchase-orders/${codePath(id)}`);
}

/** Emails the printed PO to its supplier, from the buying company's own mailbox. */
export async function emailPurchaseOrder(
  id: string
): Promise<{ to: string; from: string }> {
  const { data } = await api.post<{ data: { to: string; from: string } }>(
    `/purchase-orders/${codePath(id)}/email`
  );
  return data.data;
}

/**
 * The next PO number in one company's series.
 *
 * Only a suggestion - nothing is reserved until the order is saved, so two
 * people filling the form at once can be handed the same number and the second
 * save is rejected as a duplicate.
 */
export async function fetchNextPoNumber(
  entity: string,
  date?: string
): Promise<NextPoNumber> {
  const { data } = await api.get<{ data: NextPoNumber }>(
    "/purchase-orders/meta/next-number",
    { params: toParams({ entity, date }) }
  );
  return data.data;
}

/**
 * Reads a vendor quotation/invoice/old-PO PDF and returns fields to pre-fill
 * the New PO form with. Nothing is saved by this call - it only reads the
 * file; the order is still created through the normal save, same as always.
 */
export async function extractPoFromPdf(file: File): Promise<ExtractedPoData> {
  const fd = new FormData();
  fd.append("pdf", file);
  const { data } = await api.post<{ data: ExtractedPoData }>(
    "/purchase-orders/meta/extract-pdf",
    fd,
    { timeout: 120000 }
  );
  return data.data;
}

/**
 * The next FA code in one company's series.
 *
 * Only a suggestion - nothing is reserved until the asset is saved, so two
 * people filling the form at once can be handed the same code and the second
 * save is rejected as a duplicate.
 */
export async function fetchNextAssetCode(entity: string): Promise<string> {
  const { data } = await api.get<{ data: { assetCode: string } }>("/assets/meta/next-code", {
    params: toParams({ entity }),
  });
  return data.data.assetCode;
}

/**
 * Reads a purchase invoice PDF or photo and returns fields to pre-fill the
 * Create Asset form with. Nothing is saved by this call - it only reads the
 * file; the asset is still created through the normal save, same as always.
 */
export async function extractAssetFromDocument(file: File): Promise<ExtractedAssetData> {
  const fd = new FormData();
  fd.append("pdf", file);
  const { data } = await api.post<{ data: ExtractedAssetData }>(
    "/assets/meta/extract-pdf",
    fd,
    { timeout: 120000 }
  );
  return data.data;
}

export async function fetchPoOptions(): Promise<PoFilterOptions> {
  const { data } = await api.get<{ data: PoFilterOptions }>(
    "/purchase-orders/meta/options"
  );
  return data.data;
}

export async function fetchPoStats(): Promise<PoStats> {
  const { data } = await api.get<{ data: PoStats }>("/purchase-orders/meta/stats");
  return data.data;
}

/** Direct link to the printed PO. */
export const poPdfUrl = (id: string) =>
  `${API_BASE}/api/purchase-orders/${codePath(id)}/pdf`;

/* ------------------------------------------------------------------ */
/* Payment advices                                                     */
/* ------------------------------------------------------------------ */

/**
 * Anything left out of the payload is filled in from the order itself -
 * supplier block, project, payment terms, order value - so the form only has
 * to carry what a purchase order cannot know.
 */
export type PaymentAdviceInput = Partial<
  Omit<PaymentAdvice, "_id" | "createdAt" | "updatedAt" | "totals">
>;

export async function addPaymentAdvice(
  poId: string,
  payload: PaymentAdviceInput
): Promise<PurchaseOrder> {
  const { data } = await api.post<{ data: PurchaseOrder }>(
    `/purchase-orders/${codePath(poId)}/payment-advices`,
    payload
  );
  return data.data;
}

export async function updatePaymentAdvice(
  poId: string,
  adviceId: string,
  payload: PaymentAdviceInput
): Promise<PurchaseOrder> {
  const { data } = await api.put<{ data: PurchaseOrder }>(
    `/purchase-orders/${codePath(poId)}/payment-advices/${codePath(adviceId)}`,
    payload
  );
  return data.data;
}

export async function deletePaymentAdvice(
  poId: string,
  adviceId: string
): Promise<PurchaseOrder> {
  const { data } = await api.delete<{ data: PurchaseOrder }>(
    `/purchase-orders/${codePath(poId)}/payment-advices/${codePath(adviceId)}`
  );
  return data.data;
}

/** Direct link to a printed payment advice. */
export const paymentAdvicePdfUrl = (poId: string, adviceId: string) =>
  `${API_BASE}/api/purchase-orders/${codePath(poId)}/payment-advices/${codePath(adviceId)}/pdf`;

/** Direct link to the .xlsx export of the purchase register. */
export function poExportUrl(query: PoQuery): string {
  const params = new URLSearchParams(toParams(query as Record<string, unknown>));
  const qs = params.toString();
  return `${API_BASE}/api/purchase-orders/export${qs ? `?${qs}` : ""}`;
}

/* ------------------------------------------------------------------ */
/* Vendors                                                             */
/* ------------------------------------------------------------------ */

export async function fetchVendors(search?: string): Promise<Vendor[]> {
  const { data } = await api.get<{ data: Vendor[] }>("/vendors", {
    params: toParams({ search }),
  });
  return data.data;
}

/** The next free code in the plain "VEN0001" series - a suggestion only. */
export async function fetchNextVendorCode(category?: string): Promise<string> {
  const { data } = await api.get<{ data: { vendorCode: string } }>(
    "/vendors/meta/next-code",
    { params: toParams({ category }) }
  );
  return data.data.vendorCode;
}

/** Every category already used by a saved vendor - suggestions, not a fixed list. */
export async function fetchVendorCategories(): Promise<string[]> {
  const { data } = await api.get<{ data: string[] }>("/vendors/meta/categories");
  return data.data;
}

export async function fetchVendor(id: string): Promise<Vendor> {
  const { data } = await api.get<{ data: Vendor }>(`/vendors/${codePath(id)}`);
  return data.data;
}

export async function createVendor(
  payload: Omit<Vendor, "_id" | "createdAt" | "updatedAt">
): Promise<Vendor> {
  const { data } = await api.post<{ data: Vendor }>("/vendors", payload);
  return data.data;
}

export async function updateVendor(
  id: string,
  payload: Omit<Vendor, "_id" | "createdAt" | "updatedAt">
): Promise<Vendor> {
  const { data } = await api.put<{ data: Vendor }>(`/vendors/${codePath(id)}`, payload);
  return data.data;
}

export async function deleteVendor(id: string): Promise<void> {
  await api.delete(`/vendors/${codePath(id)}`);
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

export async function fetchStoreItems(query: StoreQuery = {}): Promise<StoreItem[]> {
  const { data } = await api.get<{ data: StoreItem[] }>("/store/items", {
    params: toParams(query as Record<string, unknown>),
  });
  return data.data;
}

export async function fetchStoreItem(id: string): Promise<StoreItemDetail> {
  const { data } = await api.get<{ data: StoreItemDetail }>(`/store/items/${codePath(id)}`);
  return data.data;
}

export type StoreItemInput = Partial<
  Omit<
    StoreItem,
    "_id" | "id" | "createdAt" | "updatedAt" | "stockValue" | "needsReorder" | "outOfStock"
  >
> & { openingStock?: number };

export async function createStoreItem(payload: StoreItemInput): Promise<StoreItem> {
  const { data } = await api.post<{ data: StoreItem }>("/store/items", payload);
  return data.data;
}

export async function updateStoreItem(
  id: string,
  payload: StoreItemInput
): Promise<StoreItem> {
  const { data } = await api.put<{ data: StoreItem }>(`/store/items/${codePath(id)}`, payload);
  return data.data;
}

export async function deleteStoreItem(id: string): Promise<void> {
  await api.delete(`/store/items/${codePath(id)}`);
}

export interface MovementInput {
  kind: MovementKind;
  quantity: number;
  direction?: number;
  date?: string | null;
  rate?: number;
  vendor?: string;
  poNumber?: string;
  invoiceNumber?: string;
  department?: string;
  issuedTo?: string;
  purpose?: string;
  reason?: string;
  notes?: string;
  recordedBy?: string;
}

/** Records a receipt, issue or adjustment, and returns the item with its new balance. */
export async function addStockMovement(
  id: string,
  payload: MovementInput
): Promise<{ item: StoreItem; movement: StockMovement }> {
  const { data } = await api.post<{ data: { item: StoreItem; movement: StockMovement } }>(
    `/store/items/${codePath(id)}/movements`,
    payload
  );
  return data.data;
}

export async function fetchStoreSummary(entity?: string): Promise<StoreSummary> {
  const { data } = await api.get<{ data: StoreSummary }>("/store/meta/summary", {
    params: toParams({ entity }),
  });
  return data.data;
}

export async function fetchStoreOptions(): Promise<StoreOptions> {
  const { data } = await api.get<{ data: StoreOptions }>("/store/meta/options");
  return data.data;
}

export async function fetchNextItemCode(entity: string): Promise<string> {
  const { data } = await api.get<{ data: { itemCode: string } }>("/store/meta/next-code", {
    params: toParams({ entity }),
  });
  return data.data.itemCode;
}

/* ------------------------------------------------------------------ */
/* Gate passes                                                         */
/* ------------------------------------------------------------------ */

export async function fetchGatePasses(query: GatePassQuery = {}): Promise<GatePass[]> {
  const { data } = await api.get<{ data: GatePass[] }>("/gate-passes", {
    params: toParams(query as Record<string, unknown>),
  });
  return data.data;
}

export async function fetchGatePass(id: string): Promise<GatePass> {
  const { data } = await api.get<{ data: GatePass }>(`/gate-passes/${codePath(id)}`);
  return data.data;
}

export type GatePassInput = Partial<
  Omit<
    GatePass,
    | "_id" | "id" | "createdAt" | "updatedAt" | "pendingQuantity" | "fullyReturned"
    | "overdue" | "status" | "itemCount" | "totalQuantity" | "events" | "history"
  >
>;

export async function createGatePass(payload: GatePassInput): Promise<GatePass> {
  const { data } = await api.post<{ data: GatePass }>("/gate-passes", payload);
  return data.data;
}

export async function updateGatePass(id: string, payload: GatePassInput): Promise<GatePass> {
  const { data } = await api.put<{ data: GatePass }>(`/gate-passes/${codePath(id)}`, payload);
  return data.data;
}

export async function deleteGatePass(id: string): Promise<void> {
  await api.delete(`/gate-passes/${codePath(id)}`);
}

/** Records what has come back against an outward pass; partial returns allowed. */
export async function recordGatePassReturn(
  id: string,
  payload: {
    returns: { _id: string; quantity: number }[];
    returnedOn?: string | null;
    closedByPassNumber?: string;
    receivedBy?: string;
    notes?: string;
  }
): Promise<GatePass> {
  const { data } = await api.post<{ data: GatePass }>(
    `/gate-passes/${codePath(id)}/return`,
    payload
  );
  return data.data;
}

export async function fetchGatePassSummary(entity?: string): Promise<GatePassSummary> {
  const { data } = await api.get<{ data: GatePassSummary }>("/gate-passes/meta/summary", {
    params: toParams({ entity }),
  });
  return data.data;
}

export async function fetchNextPassNumber(
  entity: string,
  direction: string
): Promise<string> {
  const { data } = await api.get<{ data: { passNumber: string } }>(
    "/gate-passes/meta/next-number",
    { params: toParams({ entity, direction }) }
  );
  return data.data.passNumber;
}

/* ------------------------------------------------------------------ */
/* Indents                                                             */
/* ------------------------------------------------------------------ */

export async function fetchIndents(
  query: IndentQuery
): Promise<{ data: Indent[]; summary: IndentSummary }> {
  const { data } = await api.get<{ data: Indent[]; summary: IndentSummary }>("/indents", {
    params: toParams(query as Record<string, unknown>),
  });
  return data;
}

export async function fetchIndent(id: string): Promise<Indent> {
  const { data } = await api.get<{ data: Indent }>(`/indents/${codePath(id)}`);
  return data.data;
}

export async function createIndent(form: FormData): Promise<Indent> {
  const { data } = await api.post<{ data: Indent }>("/indents", form);
  return data.data;
}

export async function updateIndent(id: string, form: FormData): Promise<Indent> {
  const { data } = await api.put<{ data: Indent }>(`/indents/${codePath(id)}`, form);
  return data.data;
}

export async function setIndentStatus(id: string, status: string): Promise<Indent> {
  const { data } = await api.patch<{ data: Indent }>(`/indents/${codePath(id)}/status`, {
    status,
  });
  return data.data;
}

export async function deleteIndent(id: string): Promise<void> {
  await api.delete(`/indents/${codePath(id)}`);
}

/** Suggestions for the form and the department filter. */
export async function fetchIndentOptions(): Promise<IndentOptions> {
  const { data } = await api.get<{ data: IndentOptions }>("/indents/meta/options");
  return data.data;
}

/** A preview - the real number is assigned on save. */
export async function fetchNextIndentNumber(entity: string, date?: string): Promise<string> {
  const { data } = await api.get<{ data: { indentNumber: string } }>(
    "/indents/meta/next-number",
    { params: toParams({ entity, date }) }
  );
  return data.data.indentNumber;
}

/** Reads a bill/quotation (PDF or photo) and returns suggestions. Saves nothing. */
export async function extractIndentFromDocument(file: File): Promise<ExtractedIndentData> {
  const fd = new FormData();
  fd.append("pdf", file);
  const { data } = await api.post<{ data: ExtractedIndentData }>("/indents/meta/extract", fd, {
    timeout: 120000,
  });
  return data.data;
}

export const indentPdfUrl = (id: string) => `${API_BASE}/api/indents/${codePath(id)}/pdf`;

/** The .xlsx export of the filtered indent register. */
export function indentExportUrl(query: IndentQuery): string {
  const qs = new URLSearchParams(toParams(query as Record<string, unknown>)).toString();
  return `${API_BASE}/api/indents/export${qs ? `?${qs}` : ""}`;
}

/* ------------------------------------------------------------------ */
/* Goods receipt notes (GRN)                                           */
/* ------------------------------------------------------------------ */

export async function fetchGrns(query: GrnQuery): Promise<{ data: Grn[]; summary: GrnSummary }> {
  const { data } = await api.get<{ data: Grn[]; summary: GrnSummary }>("/grns", {
    params: toParams(query as Record<string, unknown>),
  });
  return data;
}

export async function fetchGrn(id: string): Promise<Grn> {
  const { data } = await api.get<{ data: Grn }>(`/grns/${codePath(id)}`);
  return data.data;
}

/** Returns the saved GRN and the server's message (which names the PO's new status). */
export async function createGrn(form: FormData): Promise<{ grn: Grn; message: string }> {
  const { data } = await api.post<{ data: Grn; message: string }>("/grns", form);
  return { grn: data.data, message: data.message };
}

export async function updateGrn(id: string, form: FormData): Promise<{ grn: Grn; message: string }> {
  const { data } = await api.put<{ data: Grn; message: string }>(`/grns/${codePath(id)}`, form);
  return { grn: data.data, message: data.message };
}

export async function deleteGrn(id: string): Promise<string> {
  const { data } = await api.delete<{ message: string }>(`/grns/${codePath(id)}`);
  return data.message;
}

/** Adds files (e.g. the signed GRN) without touching the quantities. */
export async function addGrnAttachments(id: string, files: File[]): Promise<Grn> {
  const fd = new FormData();
  files.forEach((f) => fd.append("attachment", f));
  const { data } = await api.post<{ data: Grn }>(`/grns/${codePath(id)}/attachments`, fd);
  return data.data;
}

/** Purchase orders with something still to receive - the "Create GRN" picker. */
export async function fetchOpenPos(): Promise<OpenPo[]> {
  const { data } = await api.get<{ data: OpenPo[] }>("/grns/meta/open-pos");
  return data.data;
}

/** One PO's lines with ordered / accepted / pending, and its GRNs. */
export async function fetchPoReceipts(poId: string, excludeGrnId?: string): Promise<PoReceipts> {
  const { data } = await api.get<{ data: PoReceipts }>(`/grns/meta/po/${codePath(poId)}`, {
    params: toParams({ exclude: excludeGrnId }),
  });
  return data.data;
}

/** A preview - the real number is assigned on save. */
export async function fetchNextGrnNumber(entity: string, date?: string): Promise<string> {
  const { data } = await api.get<{ data: { grnNumber: string } }>("/grns/meta/next-number", {
    params: toParams({ entity, date }),
  });
  return data.data.grnNumber;
}

export const grnPdfUrl = (id: string) => `${API_BASE}/api/grns/${codePath(id)}/pdf`;

export function grnExportUrl(query: GrnQuery): string {
  const qs = new URLSearchParams(toParams(query as Record<string, unknown>)).toString();
  return `${API_BASE}/api/grns/export${qs ? `?${qs}` : ""}`;
}
