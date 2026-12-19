export const ASSET_STATUSES = ["Active", "Repair", "Sold", "Scrapped"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

/** Which company the asset belongs to. */
export const ENTITIES = ["ENP", "GCC"] as const;
export type Entity = (typeof ENTITIES)[number];

export const DEPRECIATION_METHODS = ["SLM", "WDV", "None"] as const;
export type DepreciationMethod = (typeof DEPRECIATION_METHODS)[number];

export interface StoredFile {
  url: string;
  publicId: string;
  fileName: string;
  format: string;
  bytes: number;
  resourceType: string;
  uploadedAt: string;
}

/** One maintenance / service event with its own invoice and photo. */
export interface ServiceRecord {
  _id?: string;
  description: string;
  purchaseDate: string | null;
  serviceDate: string | null;
  paymentDate: string | null;
  purchaseCost: number;
  serviceCost: number;
  invoiceNumber: string;
  vendor: string;
  warrantyPeriod: string;
  photo?: StoredFile | null;
}

export interface TransferEntry {
  _id?: string;
  date: string;
  fromEmployee: string;
  toEmployee: string;
  fromDepartment: string;
  toDepartment: string;
  fromLocation: string;
  toLocation: string;
  remarks: string;
}

export interface BookValue {
  yearsElapsed: number;
  annualDepreciation: number;
  accumulatedDepreciation: number;
  currentValue: number;
}

export interface Asset {
  _id: string;
  /** FA code, typed in by hand. */
  assetCode: string;
  entity: Entity;
  photo?: StoredFile | null;
  product: string;
  category: string;
  brand: string;
  productNumber: string;
  purchaseDate: string | null;
  paymentDate: string | null;
  /** Full list. `purchaseInvoice` is the server-derived primary (index 0). */
  purchaseInvoices: StoredFile[];
  purchaseInvoice?: StoredFile | null;
  invoiceNumber: string;
  vendor: string;
  purchaseCost: number;
  gstPercent: number;
  /** Derived on the server from purchaseCost and gstPercent. */
  gstAmount?: number;
  totalCost?: number;
  depreciation: {
    method: DepreciationMethod;
    ratePercent: number;
    usefulLifeYears: number;
    salvageValue: number;
  };
  assignedEmployee: {
    name: string;
    employeeId: string;
    email: string;
  };
  department: string;
  location: string;
  serviceRecords: ServiceRecord[];
  warranty: {
    provider: string;
    expiryDate: string | null;
    documents: StoredFile[];
    document?: StoredFile | null;
  };
  physicalVerification: {
    verified: boolean;
    verifiedOn: string | null;
    verifiedBy: string;
    remarks: string;
    photo?: StoredFile | null;
  };
  transferHistory: TransferEntry[];
  status: AssetStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
  book?: BookValue;
  warrantyStatus?: "In Warranty" | "Expiring Soon" | "Expired" | "Unknown";
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  from: number;
  to: number;
}

export interface ListResponse {
  success: boolean;
  data: Asset[];
  pagination: Pagination;
}

export interface FilterOptions {
  statuses: AssetStatus[];
  entities: Entity[];
  entitiesInUse: string[];
  departments: string[];
  locations: string[];
  categories: string[];
  products: string[];
  employees: string[];
}

export interface Stats {
  totalAssets: number;
  totalPurchaseValue: number;
  totalBookValue: number;
  totalDepreciation: number;
  unverified: number;
  warrantyExpiring: number;
  warrantyExpired: number;
  statusCounts: Record<AssetStatus, number>;
  byStatus: { name: string; count: number; value: number }[];
  byEntity: { name: string; count: number; value: number }[];
  byDepartment: { name: string; count: number; value: number }[];
  byCategory: { name: string; count: number }[];
  monthly: { month: string; count: number; value: number }[];
}

export interface AssetQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  entity?: string;
  department?: string;
  location?: string;
  category?: string;
  product?: string;
  verified?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

/* ------------------------------------------------------------------ */
/* Purchase orders                                                     */
/* ------------------------------------------------------------------ */

export const PO_STATUSES = [
  "Draft",
  "Sent",
  "Approved",
  "Partially Received",
  "Received",
  "Cancelled",
] as const;
export type PoStatus = (typeof PO_STATUSES)[number];

/** How the tax line prints: one combined line, or split into its components. */
export const GST_MODES = ["GST", "CGST+SGST", "IGST"] as const;
export type GstMode = (typeof GST_MODES)[number];

/**
 * What a row of the order grid is. A heading names a group and carries no money,
 * a sub is a priced member of the group above it, and an item is a priced row on
 * its own. This is what drives the 1 / a / b / c / 2 numbering when printed.
 */
export const PO_ITEM_KINDS = ["item", "heading", "sub"] as const;
export type PoItemKind = (typeof PO_ITEM_KINDS)[number];

/** A buyer, supplier or delivery address block as printed on the order. */
export interface Party {
  name: string;
  address: string;
  gstNumber: string;
}

export interface Supplier extends Party {
  contactPerson: string;
  phone: string;
  email: string;
}

export interface PoItem {
  _id?: string;
  kind: PoItemKind;
  name: string;
  description: string;
  hsnCode: string;
  quantity: number;
  unit: string;
  price: number;
  /** This line's own GST rate, e.g. 5, 18, or 0 for an exempt item. */
  gstPercent: number;
  /** Server-derived: the printed S.No, and quantity x price. */
  label?: string;
  amount?: number;
  /** Server-derived: this line's tax, after its share of the discount. */
  taxableAmount?: number;
  gstAmount?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
}

/** Everything charged at one GST rate. */
export interface TaxSlab {
  rate: number;
  taxableAmount: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
}

export interface PoTotals {
  subTotal: number;
  discount: number;
  taxableAmount: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  /** What rounding to the nearest rupee added (+) or took off (-). Absent from an older server. */
  roundOff?: number;
  grandTotal: number;
  itemCount: number;
  /** The tax summed per rate, lowest first. Absent from an older server. */
  taxBreakdown?: TaxSlab[];
}

export interface PurchaseOrder {
  _id: string;
  entity: Entity;
  poNumber: string;
  poDate: string | null;

  buyer: Party;
  supplier: Supplier;
  deliverTo: Party;

  vendorCode: string;
  currency: string;
  supplierRef: string;
  otherReference: string;
  paymentTerms: string;
  project: string;
  purchasingGroup: string;

  items: PoItem[];

  discount: number;
  gstPercent: number;
  gstMode: GstMode;
  /** True when the grand total is rounded to the nearest rupee (every order created since). */
  roundTotal?: boolean;

  status: PoStatus;
  expectedDate: string | null;
  department: string;
  requestedBy: string;
  approvedBy: string;

  terms: string[];
  notes: string;
  attachments: StoredFile[];
  /** Payment advices raised against this order, oldest first. */
  paymentAdvices: PaymentAdvice[];

  createdAt: string;
  updatedAt: string;
  /** Derived on the server from the lines up. */
  totals: PoTotals;
}

export interface PoListResponse {
  success: boolean;
  data: PurchaseOrder[];
  pagination: Pagination;
}

export interface PoFilterOptions {
  statuses: PoStatus[];
  entities: Entity[];
  gstModes: GstMode[];
  suppliers: string[];
  departments: string[];
  requesters: string[];
  projects: string[];
  purchasingGroups: string[];
  units: string[];
  buyers: Record<string, Party>;
}

export interface PoStats {
  totalOrders: number;
  totalValue: number;
  openOrders: number;
  openValue: number;
  statusCounts: Record<PoStatus, number>;
  byStatus: { name: string; count: number }[];
  bySupplier: { name: string; count: number; value: number }[];
  byEntity: { name: string; count: number; value: number }[];
  monthly: { month: string; count: number; value: number }[];
}

/**
 * The next number in one company's series.
 *
 * `style` says which convention that company already uses: "financial-year" for
 * 049/2025-26, which restarts each April, or "plain" for a running 032 that
 * never restarts. `financialYear` is null for the plain style.
 */
export interface NextPoNumber {
  poNumber: string;
  entity: string;
  style: "financial-year" | "plain";
  financialYear: string | null;
}

export interface PoQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  entity?: string;
  supplier?: string;
  department?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

/* ------------------------------------------------------------------ */
/* Vendors                                                             */
/* ------------------------------------------------------------------ */

/**
 * The vendor master: one shared list across both companies. Picking a vendor
 * on a purchase order pre-fills the Supplier section from here, but the PO
 * keeps its own copy from then on - editing a vendor later does not rewrite
 * orders already raised against it.
 */
export interface Vendor {
  _id: string;
  name: string;
  vendorCode: string;
  /** What this vendor is bought for, e.g. "STEEL" - drives the vendor code's prefix. */
  category: string;
  gstNumber: string;
  address: string;
  contactPerson: string;
  phone: string;
  email: string;
  /** What this vendor is known to supply, e.g. "MS Structural Steel". */
  suppliesTags: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Payment advices                                                     */
/* ------------------------------------------------------------------ */

export interface PaymentAdviceTotals {
  totalInvoiceValue: number;
  totalBillValue: number;
  totalDeductions: number;
  balancePayable: number;
}

/**
 * One payment advice raised against a purchase order. An order can carry
 * several - one per invoice when a vendor bills in stages, which is what the
 * previous/present supply figures are for.
 */
export interface PaymentAdvice {
  _id: string;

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
  invoiceDate: string | null;
  invoiceReceivedDate: string | null;
  paymentDueDate: string | null;

  originalPoValue: number;
  amendedPoValue: number;
  finalPoValue: number;

  previousBillDate: string | null;
  previousValueOfSupply: number;
  presentBillDate: string | null;
  presentValueOfSupply: number;
  valueOfTax: number;
  percentOfSupply: number;

  tds: number;
  advancePaid: number;
  debits: number;
  retention: number;
  holdOther: number;

  paymentRecommend: string;
  preparedBy: string;
  checkedBy: string;
  approvedBy: string;

  createdAt: string;
  updatedAt: string;
  totals: PaymentAdviceTotals;
}

/* ------------------------------------------------------------------ */
/* PDF import                                                          */
/* ------------------------------------------------------------------ */

export interface ExtractedPoItem {
  name: string;
  description: string;
  hsnCode: string;
  quantity: number;
  unit: string;
  /** Unit rate before GST. */
  price: number;
  /** This line's combined GST rate, or null when the document does not show one. */
  gstPercent: number | null;
}

/** What "Import from PDF" pulls out of a vendor quotation/invoice/old PO. */
export interface ExtractedPoData {
  supplier: {
    name: string;
    gstNumber: string;
    address: string;
    contactPerson: string;
    phone: string;
    email: string;
  };
  vendorCode: string;
  poDate: string;
  supplierRef: string;
  currency: string;
  paymentTerms: string;
  items: ExtractedPoItem[];
  /** "GST" | "CGST+SGST" | "IGST", or "" when the document shows no tax. */
  gstMode: string;
  /** The main combined GST rate, or null when the document shows none. */
  gstPercent: number | null;
  /** Total discount in rupees, 0 if none. */
  discount: number;
  notes: string;
}

/**
 * What "Import from PDF or Photo" pulls off a purchase invoice for an asset.
 *
 * Only what the vendor's document states - the FA code, entity, depreciation
 * policy, assignment and location stay the user's own to fill in.
 */
export interface ExtractedAssetData {
  product: string;
  category: string;
  brand: string;
  productNumber: string;
  purchaseDate: string;
  paymentDate: string;
  invoiceNumber: string;
  vendor: string;
  purchaseCost: number;
  gstPercent: number;
  warrantyProvider: string;
  warrantyExpiry: string;
  notes: string;
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

export const MOVEMENT_KINDS = ["receipt", "issue", "adjustment"] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

/** One line in the store's stock register. */
export interface StoreItem {
  _id: string;
  id: string;
  entity: Entity | string;
  itemCode: string;
  name: string;
  category: string;
  unit: string;
  location: string;
  hsnCode: string;
  currentStock: number;
  reorderLevel: number;
  rate: number;
  preferredVendor: string;
  notes: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  /** Derived on the server. */
  stockValue: number;
  needsReorder: boolean;
  outOfStock: boolean;
}

/** One thing that happened to the stock of one item. */
export interface StockMovement {
  _id: string;
  id: string;
  entity: string;
  itemCode: string;
  itemName: string;
  unit: string;
  kind: MovementKind;
  quantity: number;
  balanceAfter: number;
  date: string | null;
  vendor: string;
  poNumber: string;
  invoiceNumber: string;
  rate: number;
  department: string;
  issuedTo: string;
  purpose: string;
  reason: string;
  direction: number;
  notes: string;
  recordedBy: string;
  createdAt: string;
  /** Signed: positive into the store, negative out of it. */
  change: number;
  amount: number;
}

export type StoreItemDetail = StoreItem & { movements: StockMovement[] };

export interface StoreSummary {
  itemCount: number;
  stockValue: number;
  lowStockCount: number;
  outOfStockCount: number;
  lowStock: StoreItem[];
}

export interface StoreOptions {
  categories: string[];
  locations: string[];
  units: string[];
  vendors: string[];
}

export interface StoreQuery {
  entity?: string;
  search?: string;
  category?: string;
  location?: string;
  lowStock?: string;
  active?: string;
}

/* ------------------------------------------------------------------ */
/* Gate passes                                                         */
/* ------------------------------------------------------------------ */

export const GATE_PASS_DIRECTIONS = ["outward", "inward"] as const;
export type GatePassDirection = (typeof GATE_PASS_DIRECTIONS)[number];

export const GATE_PASS_SOURCES = ["asset", "store", "other"] as const;
export type GatePassSource = (typeof GATE_PASS_SOURCES)[number];

export interface GatePassItem {
  _id: string;
  source: GatePassSource;
  /** Asset FA code or store item code; empty when the source is "other". */
  refCode: string;
  name: string;
  quantity: number;
  unit: string;
  returnedQuantity: number;
  remarks: string;
}

export const GATE_PASS_EVENT_KINDS = ["issued", "returned", "closed", "edited"] as const;
export type GatePassEventKind = (typeof GATE_PASS_EVENT_KINDS)[number];

/** One line in a pass's trail: when it went out, when part of it came back. */
export interface GatePassEvent {
  _id: string;
  kind: GatePassEventKind;
  at: string | null;
  note: string;
  by: string;
  lines: { refCode: string; name: string; quantity: number; unit: string }[];
}

/** The record of something crossing the property line. */
export interface GatePass {
  _id: string;
  id: string;
  entity: Entity | string;
  passNumber: string;
  direction: GatePassDirection;
  passDate: string | null;
  purpose: string;

  partyName: string;
  partyAddress: string;
  contactPerson: string;
  phone: string;

  vehicleNumber: string;
  driverName: string;

  returnable: boolean;
  expectedReturnDate: string | null;
  returnedOn: string | null;
  closedByPassNumber: string;

  items: GatePassItem[];
  events: GatePassEvent[];

  issuedBy: string;
  approvedBy: string;
  securityCheckedBy: string;
  notes: string;

  createdAt: string;
  updatedAt: string;

  /** Derived on the server. */
  /** The trail to show, oldest first; rebuilt from dates for older passes. */
  history: GatePassEvent[];
  pendingQuantity: number;
  fullyReturned: boolean;
  overdue: boolean;
  status: "Open" | "Partly returned" | "Returned" | "Overdue" | "Closed";
  itemCount: number;
  totalQuantity: number;
}

export interface GatePassSummary {
  total: number;
  outward: number;
  inward: number;
  stillOutCount: number;
  overdueCount: number;
  stillOut: GatePass[];
}

export interface GatePassQuery {
  entity?: string;
  search?: string;
  direction?: string;
  /** "pending" for anything still out, "overdue" for past its return date. */
  status?: string;
  refCode?: string;
}

/* ------------------------------------------------------------------ */
/* Indents                                                             */
/* ------------------------------------------------------------------ */

export const INDENT_STATUSES = ["Draft", "Approved", "Purchased", "Cancelled"] as const;
export type IndentStatus = (typeof INDENT_STATUSES)[number];

/** One row on an indent. */
export interface IndentItem {
  name: string;
  quantity: number;
  unitPrice: number;
  /** quantity x unitPrice, worked out by the API. */
  amount: number;
}

/** One indent: everyday items raised by a department, priced and bought. */
export interface Indent {
  _id: string;
  id: string;
  /** "001/2026-27" - per company, assigned when the indent is first saved. */
  indentNumber: string;
  entity: string;
  date: string | null;
  status: IndentStatus;
  department: string;
  requestedBy: string;
  /** Who signs off the indent. */
  approvedBy: string;
  items: IndentItem[];
  /** Sum of the item amounts, worked out by the API. */
  amount: number;
  notes: string;
  photo: StoredFile | null;
  /** Signed copy, bills, quotations. */
  attachments: StoredFile[];
  createdAt: string;
  updatedAt: string;
}

export interface IndentSummary {
  count: number;
  totalAmount: number;
  byStatus: Record<string, number>;
}

export interface IndentQuery {
  entity?: string;
  status?: string;
  department?: string;
  search?: string;
  /** yyyy-MM-dd, inclusive. */
  from?: string;
  to?: string;
}

export interface IndentOptions {
  departments: string[];
  requesters: string[];
  /** Names used as approvers before (always includes "Bharath"). */
  approvers: string[];
  items: string[];
}

export interface ExtractedIndentData {
  items: { name: string; quantity: number; unitPrice: number }[];
  date: string;
  vendor: string;
  billNumber: string;
  notes: string;
}

/* ------------------------------------------------------------------ */
/* Goods receipt notes (GRN)                                           */
/* ------------------------------------------------------------------ */

/** One PO line on a GRN: what arrived, and how much was accepted. */
export interface GrnItem {
  poItemId: string;
  /** The PO line's printed S.No. */
  label: string;
  name: string;
  description: string;
  hsnCode: string;
  unit: string;
  orderedQty: number;
  price: number;
  receivedQty: number;
  rejectedQty: number;
  acceptedQty: number;
  acceptedValue: number;
  remarks: string;
}

export interface GrnTotals {
  lineCount: number;
  receivedQty: number;
  rejectedQty: number;
  acceptedQty: number;
  acceptedValue: number;
}

export interface Grn {
  _id: string;
  id: string;
  /** "001/2026-27" - per company, assigned when the GRN is saved. */
  grnNumber: string;
  entity: string;
  /** The PO's id, for links: "GCC~049/2025-26". */
  poId: string;
  poNumber: string;
  poDate: string | null;
  /** Date the goods arrived. */
  date: string | null;
  supplierName: string;
  supplierGst: string;
  vendorCode: string;
  invoiceNumber: string;
  invoiceDate: string | null;
  challanNumber: string;
  vehicleNumber: string;
  receivedBy: string;
  inspectedBy: string;
  items: GrnItem[];
  notes: string;
  attachments: StoredFile[];
  totals: GrnTotals;
  createdAt: string;
  updatedAt: string;
}

export interface GrnSummary {
  count: number;
  acceptedValue: number;
}

export interface GrnQuery {
  entity?: string;
  search?: string;
  /** A PO id, to list only that order's GRNs. */
  po?: string;
  /** yyyy-MM-dd, inclusive. */
  from?: string;
  to?: string;
}

/** A PO that still has something left to receive. */
export interface OpenPo {
  id: string;
  poNumber: string;
  entity: string;
  poDate: string | null;
  status: string;
  supplierName: string;
  grandTotal: number;
  lineCount: number;
  pendingLines: number;
}

/** One PO line with what has come in so far across its GRNs. */
export interface PoReceiptLine {
  poItemId: string;
  label: string;
  name: string;
  description: string;
  hsnCode: string;
  unit: string;
  orderedQty: number;
  price: number;
  acceptedQty: number;
  rejectedQty: number;
  pendingQty: number;
}

export interface PoReceipts {
  po: {
    id: string;
    poNumber: string;
    entity: string;
    poDate: string | null;
    status: string;
    supplierName: string;
    supplierGst: string;
    vendorCode: string;
  };
  lines: PoReceiptLine[];
  grns: Grn[];
}
