"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import toast from "react-hot-toast";
import {
  Download,
  Eye,
  FileText,
  PackageCheck,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";

import Modal from "./Modal";
import DateField from "./DateField";
import { Badge, Button, Card, EmptyState, Spinner } from "./ui";
import {
  apiError,
  deleteGrn,
  downloadFile,
  fetchGrns,
  grnExportUrl,
  grnPdfUrl,
} from "@/lib/api";
import { ENTITY_STYLES, money, shortDate } from "@/lib/format";
import { ENTITIES, type Grn, type GrnSummary } from "@/lib/types";

const COLUMNS = 10;
const th = "whitespace-nowrap px-3 py-2.5 text-xs font-semibold text-zinc-700";
const selectClass =
  "cursor-pointer rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

const qtyLabel = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toLocaleString("en-IN", { maximumFractionDigits: 3 });

const detailHref = (g: Grn) => `/grns/${encodeURIComponent(g._id)}`;

export default function GrnTable() {
  const [rows, setRows] = useState<Grn[]>([]);
  const [summary, setSummary] = useState<GrnSummary>({ count: 0, acceptedValue: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [entity, setEntity] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [pendingDelete, setPendingDelete] = useState<Grn | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [printing, setPrinting] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (searchText === search) return;
    const t = setTimeout(() => {
      setLoading(true);
      setSearch(searchText);
    }, 300);
    return () => clearTimeout(t);
  }, [searchText, search]);

  useEffect(() => {
    let cancelled = false;
    fetchGrns({ search, entity, from, to })
      .then((res) => {
        if (cancelled) return;
        setRows(res.data);
        setSummary(res.summary);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(apiError(err, "Could not load GRNs"));
        setRows([]);
        setSummary({ count: 0, acceptedValue: 0 });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [search, entity, from, to, reloadKey]);

  const reload = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  const setFilter = (set: (v: string) => void) => (v: string) => {
    setLoading(true);
    set(v);
  };

  const hasFilters = !!(searchText || entity || from || to);

  function clearFilters() {
    setLoading(true);
    setSearchText("");
    setSearch("");
    setEntity("");
    setFrom("");
    setTo("");
  }

  async function onExport() {
    if (exporting) return;
    setExporting(true);
    const toastId = toast.loading("Building spreadsheet…");
    try {
      await downloadFile(grnExportUrl({ search, entity, from, to }), "grns.xlsx");
      toast.success("Excel downloaded", { id: toastId });
    } catch (err) {
      toast.error((err as Error).message, { id: toastId });
    } finally {
      setExporting(false);
    }
  }

  async function onDownloadPdf(g: Grn) {
    if (printing) return;
    setPrinting(g._id);
    const toastId = toast.loading("Building PDF…");
    try {
      await downloadFile(grnPdfUrl(g._id), `GRN-${g.grnNumber}.pdf`);
      toast.success("PDF downloaded", { id: toastId });
    } catch (err) {
      toast.error((err as Error).message, { id: toastId });
    } finally {
      setPrinting(null);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      toast.success(await deleteGrn(pendingDelete._id), { duration: 5000 });
      setPendingDelete(null);
      reload();
    } catch (err) {
      toast.error(apiError(err, "Could not delete the GRN"));
    } finally {
      setDeleting(false);
    }
  }

  const empty = !loading && rows.length === 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="p-4">
          <p className="text-xs text-zinc-500">{hasFilters ? "Matching GRNs" : "GRNs"}</p>
          <p className="text-xl font-semibold text-zinc-800">{summary.count}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-zinc-500">
            {hasFilters ? "Value accepted (filtered)" : "Value accepted"} · before tax
          </p>
          <p className="text-xl font-semibold text-brand-700">{money(summary.acceptedValue, true)}</p>
        </Card>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={reload}
            aria-label="Refresh"
            className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-600 hover:bg-zinc-50"
          >
            <RefreshCw size={16} className={clsx(loading && "animate-spin")} />
          </button>
          <Link
            href="/grns/new"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus size={16} />
            Create GRN
          </Link>
          <Button variant="secondary" onClick={() => void onExport()} disabled={exporting}>
            {exporting ? <Spinner /> : <Download size={15} />}
            Export Excel
          </Button>
          <div className="relative min-w-[220px] flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search by GRN no., PO no., supplier, invoice, challan, vehicle, item…"
              className="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-9 pr-3 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            value={entity}
            onChange={(e) => setFilter(setEntity)(e.target.value)}
            aria-label="Company"
            className={selectClass}
          >
            <option value="">All companies</option>
            {ENTITIES.map((en) => (
              <option key={en} value={en}>
                {en}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1.5">
            <div className="w-[150px]">
              <DateField value={from} onChange={setFilter(setFrom)} placeholder="From" />
            </div>
            <span className="text-xs text-zinc-500">to</span>
            <div className="w-[150px]">
              <DateField value={to} onChange={setFilter(setTo)} placeholder="To" />
            </div>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <X size={12} />
              Clear filters
            </button>
          )}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[1080px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-brand-50/80 text-left">
                <th className={th}>GRN No.</th>
                <th className={clsx(th, "text-center")}>Company</th>
                <th className={th}>Received on</th>
                <th className={th}>PO No.</th>
                <th className={th}>Supplier</th>
                <th className={th}>Invoice / Challan</th>
                <th className={clsx(th, "text-right")}>Accepted qty</th>
                <th className={clsx(th, "text-right")}>Value</th>
                <th className={clsx(th, "text-center")}>Files</th>
                <th className={clsx(th, "text-center")}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading && rows.length === 0 ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: COLUMNS }).map((__, j) => (
                      <td key={j} className="px-3 py-2.5">
                        <div className="h-4 w-full animate-pulse rounded bg-zinc-100" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : empty ? (
                <tr>
                  <td colSpan={COLUMNS}>
                    {error ? (
                      <EmptyState
                        title="Could not load GRNs"
                        description={error}
                        action={
                          <Button variant="secondary" onClick={reload}>
                            <RefreshCw size={15} />
                            Try again
                          </Button>
                        }
                      />
                    ) : (
                      <EmptyState
                        icon={<PackageCheck size={40} />}
                        title={hasFilters ? "No matching GRNs" : "No GRNs yet"}
                        description={
                          hasFilters
                            ? "Nothing matches these filters."
                            : "Record a delivery against a purchase order to create the first GRN."
                        }
                        action={
                          !hasFilters && (
                            <Link
                              href="/grns/new"
                              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                            >
                              <Plus size={16} />
                              Create GRN
                            </Link>
                          )
                        }
                      />
                    )}
                  </td>
                </tr>
              ) : (
                rows.map((g) => (
                  <tr key={g._id} className="hover:bg-zinc-50/70">
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <Link href={detailHref(g)} className="font-mono font-semibold text-brand-700 hover:underline">
                        {g.grnNumber || "—"}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Badge className={ENTITY_STYLES[g.entity]}>{g.entity}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-zinc-600">{shortDate(g.date)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <Link
                        href={`/purchase-orders/${encodeURIComponent(g.poId)}`}
                        className="font-mono text-zinc-700 hover:text-brand-700 hover:underline"
                      >
                        {g.poNumber}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="max-w-[220px] truncate font-medium text-zinc-800">{g.supplierName || "—"}</p>
                      <p className="max-w-[220px] truncate text-[11px] text-zinc-400" title={g.items.map((i) => i.name).join(", ")}>
                        {g.items.length} line{g.items.length === 1 ? "" : "s"}: {g.items.map((i) => i.name).join(", ")}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-zinc-600">
                      <p className="truncate">{g.invoiceNumber || "—"}</p>
                      {g.challanNumber && <p className="truncate text-[11px] text-zinc-400">DC {g.challanNumber}</p>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-zinc-700">
                      {qtyLabel(g.totals.acceptedQty)}
                      {g.totals.rejectedQty > 0 && (
                        <p className="text-[11px] text-rose-600">{qtyLabel(g.totals.rejectedQty)} rejected</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums text-brand-700">
                      {money(g.totals.acceptedValue, true)}
                    </td>
                    <td className="px-3 py-2.5 text-center text-zinc-500">
                      {g.attachments.length ? (
                        <span className="inline-flex items-center gap-1 text-xs" title="Attachments">
                          <Paperclip size={13} />
                          {g.attachments.length}
                        </span>
                      ) : (
                        <span className="text-zinc-300">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Link
                          href={detailHref(g)}
                          aria-label={`View GRN ${g.grnNumber}`}
                          title="View"
                          className="rounded-md p-1.5 text-zinc-500 hover:bg-brand-100 hover:text-brand-700"
                        >
                          <Eye size={16} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => void onDownloadPdf(g)}
                          disabled={printing === g._id}
                          aria-label={`Download GRN ${g.grnNumber}`}
                          title="Download PDF"
                          className="rounded-md p-1.5 text-zinc-500 hover:bg-brand-100 hover:text-brand-700 disabled:opacity-40"
                        >
                          {printing === g._id ? <Spinner /> : <FileText size={16} />}
                        </button>
                        <Link
                          href={`${detailHref(g)}/edit`}
                          aria-label={`Edit GRN ${g.grnNumber}`}
                          title="Edit"
                          className="rounded-md p-1.5 text-zinc-500 hover:bg-brand-100 hover:text-brand-700"
                        >
                          <Pencil size={16} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(g)}
                          aria-label={`Delete GRN ${g.grnNumber}`}
                          title="Delete"
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={!!pendingDelete}
        title="Delete GRN"
        onClose={() => !deleting && setPendingDelete(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingDelete(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()} disabled={deleting}>
              {deleting ? <Spinner /> : <Trash2 size={15} />}
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-zinc-600">
          GRN <span className="font-mono font-semibold text-zinc-800">{pendingDelete?.grnNumber}</span>{" "}
          will be removed with its attachments. Its quantities go back to pending on PO{" "}
          <span className="font-mono">{pendingDelete?.poNumber}</span>, and the PO&rsquo;s status is
          updated. This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
