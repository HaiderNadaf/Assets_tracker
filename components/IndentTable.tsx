"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import toast from "react-hot-toast";
import {
  ClipboardList,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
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
import { isImage } from "./FilePreview";
import { Badge, Button, Card, EmptyState, Spinner } from "./ui";
import {
  apiError,
  deleteIndent,
  downloadFile,
  fetchIndentOptions,
  fetchIndents,
  indentExportUrl,
  indentPdfUrl,
} from "@/lib/api";
import { ENTITY_STYLES, INDENT_STATUS_STYLES, indentTitle, money, shortDate } from "@/lib/format";
import { ENTITIES, INDENT_STATUSES, type Indent, type IndentSummary } from "@/lib/types";

const COLUMNS = 10;
const th = "whitespace-nowrap px-3 py-2.5 text-xs font-semibold text-zinc-700";
const selectClass =
  "cursor-pointer rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

const EMPTY_SUMMARY: IndentSummary = { count: 0, totalAmount: 0, byStatus: {} };

const qtyLabel = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toLocaleString("en-IN", { maximumFractionDigits: 3 });

const detailHref = (p: Indent) => `/indents/${encodeURIComponent(p._id)}`;

export default function IndentTable() {
  const [rows, setRows] = useState<Indent[]>([]);
  const [summary, setSummary] = useState<IndentSummary>(EMPTY_SUMMARY);
  const [departments, setDepartments] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [entity, setEntity] = useState("");
  const [status, setStatus] = useState("");
  const [department, setDepartment] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [pendingDelete, setPendingDelete] = useState<Indent | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [printing, setPrinting] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Debounce typing so every keystroke is not a request.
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
    fetchIndents({ search, entity, status, department, from, to })
      .then((res) => {
        if (cancelled) return;
        setRows(res.data);
        setSummary(res.summary);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(apiError(err, "Could not load indents"));
        setRows([]);
        setSummary(EMPTY_SUMMARY);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [search, entity, status, department, from, to, reloadKey]);

  // Department filter choices - suggestions only, the list works without them.
  useEffect(() => {
    fetchIndentOptions()
      .then((o) => setDepartments(o.departments))
      .catch(() => setDepartments([]));
  }, [reloadKey]);

  const reload = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  /** Changing a filter refetches; show the spinner while it does. */
  const setFilter = (set: (v: string) => void) => (v: string) => {
    setLoading(true);
    set(v);
  };

  const hasFilters = !!(searchText || entity || status || department || from || to);

  function clearFilters() {
    setLoading(true);
    setSearchText("");
    setSearch("");
    setEntity("");
    setStatus("");
    setDepartment("");
    setFrom("");
    setTo("");
  }

  async function onExport() {
    if (exporting) return;
    setExporting(true);
    const toastId = toast.loading("Building spreadsheet…");
    try {
      await downloadFile(
        indentExportUrl({ search, entity, status, department, from, to }),
        "indents.xlsx"
      );
      toast.success("Excel downloaded", { id: toastId });
    } catch (err) {
      toast.error((err as Error).message, { id: toastId });
    } finally {
      setExporting(false);
    }
  }

  async function onDownloadPdf(p: Indent) {
    if (printing) return;
    setPrinting(p._id);
    const toastId = toast.loading("Building PDF…");
    try {
      await downloadFile(indentPdfUrl(p._id), `Indent-${p.indentNumber}.pdf`);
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
      await deleteIndent(pendingDelete._id);
      toast.success(`Indent ${pendingDelete.indentNumber} deleted`);
      setPendingDelete(null);
      reload();
    } catch (err) {
      toast.error(apiError(err, "Could not delete the indent"));
    } finally {
      setDeleting(false);
    }
  }

  const empty = !loading && rows.length === 0;

  return (
    <div className="flex flex-col gap-3">
      {/* ---------- Summary ---------- */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr]">
        <Card className="p-4">
          <p className="text-xs text-zinc-500">{hasFilters ? "Matching indents" : "Indents"}</p>
          <p className="text-xl font-semibold text-zinc-800">{summary.count}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-zinc-500">{hasFilters ? "Total value (filtered)" : "Total value"}</p>
          <p className="text-xl font-semibold text-brand-700">{money(summary.totalAmount, true)}</p>
        </Card>
        <Card className="flex flex-wrap items-center gap-2 p-4 sm:col-span-2 lg:col-span-1">
          {INDENT_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilter(setStatus)(status === s ? "" : s)}
              className={clsx(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition",
                INDENT_STATUS_STYLES[s],
                status === s ? "ring-2 ring-brand-600" : "opacity-90 hover:opacity-100"
              )}
              title={status === s ? "Show all statuses" : `Show only ${s}`}
            >
              {s}
              <span className="font-semibold">{summary.byStatus[s] ?? 0}</span>
            </button>
          ))}
        </Card>
      </div>

      {/* ---------- Toolbar ---------- */}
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
            href="/indents/new"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus size={16} />
            Create indent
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
              placeholder="Search by indent no., any item, department, requester, notes…"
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

          <select
            value={status}
            onChange={(e) => setFilter(setStatus)(e.target.value)}
            aria-label="Status"
            className={selectClass}
          >
            <option value="">All statuses</option>
            {INDENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={department}
            onChange={(e) => setFilter(setDepartment)(e.target.value)}
            aria-label="Department"
            className={selectClass}
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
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

      {/* ---------- Table ---------- */}
      <Card className="overflow-hidden">
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[1040px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-brand-50/80 text-left">
                <th className={th}>Indent No.</th>
                <th className={clsx(th, "text-center")}>Company</th>
                <th className={th}>Date</th>
                <th className={th}>Item</th>
                <th className={th}>Department</th>
                <th className={clsx(th, "text-center")}>Items</th>
                <th className={clsx(th, "text-right")}>Total</th>
                <th className={clsx(th, "text-center")}>Status</th>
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
                        title="Could not load indents"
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
                        icon={<ClipboardList size={40} />}
                        title={hasFilters ? "No matching indents" : "No indents yet"}
                        description={
                          hasFilters
                            ? "Nothing matches these filters."
                            : "Raise an indent for everyday items - a bulb, cups, cleaning supplies."
                        }
                        action={
                          !hasFilters && (
                            <Link
                              href="/indents/new"
                              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                            >
                              <Plus size={16} />
                              Create indent
                            </Link>
                          )
                        }
                      />
                    )}
                  </td>
                </tr>
              ) : (
                rows.map((p) => (
                  <tr key={p._id} className="hover:bg-zinc-50/70">
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <Link
                        href={detailHref(p)}
                        className="font-mono font-semibold text-brand-700 hover:underline"
                      >
                        {p.indentNumber || "—"}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Badge className={ENTITY_STYLES[p.entity]}>{p.entity}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-zinc-600">{shortDate(p.date)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex min-w-0 max-w-[280px] items-center gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-zinc-200 bg-zinc-50">
                          {p.photo && isImage(p.photo) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.photo.url} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <ImageIcon size={15} className="text-zinc-300" />
                          )}
                        </span>
                        <span
                          className="truncate font-medium text-zinc-800"
                          title={p.items.map((i) => `${i.name} × ${qtyLabel(i.quantity)}`).join("\n")}
                        >
                          {indentTitle(p)}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="truncate text-zinc-700">{p.department || "—"}</p>
                      {p.requestedBy && (
                        <p className="truncate text-[11px] text-zinc-400">{p.requestedBy}</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-center tabular-nums text-zinc-700">
                      {p.items.length}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums text-brand-700">
                      {money(p.amount, true)}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Badge className={INDENT_STATUS_STYLES[p.status]}>{p.status}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-center text-zinc-500">
                      {p.attachments.length ? (
                        <span className="inline-flex items-center gap-1 text-xs" title="Attachments">
                          <Paperclip size={13} />
                          {p.attachments.length}
                        </span>
                      ) : (
                        <span className="text-zinc-300">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Link
                          href={detailHref(p)}
                          aria-label={`View indent ${p.indentNumber}`}
                          title="View"
                          className="rounded-md p-1.5 text-zinc-500 hover:bg-brand-100 hover:text-brand-700"
                        >
                          <Eye size={16} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => void onDownloadPdf(p)}
                          disabled={printing === p._id}
                          aria-label={`Download indent ${p.indentNumber}`}
                          title="Download PDF"
                          className="rounded-md p-1.5 text-zinc-500 hover:bg-brand-100 hover:text-brand-700 disabled:opacity-40"
                        >
                          {printing === p._id ? <Spinner /> : <FileText size={16} />}
                        </button>
                        <Link
                          href={`${detailHref(p)}/edit`}
                          aria-label={`Edit indent ${p.indentNumber}`}
                          title="Edit"
                          className="rounded-md p-1.5 text-zinc-500 hover:bg-brand-100 hover:text-brand-700"
                        >
                          <Pencil size={16} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(p)}
                          aria-label={`Delete indent ${p.indentNumber}`}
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
        title="Delete indent"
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
          Indent{" "}
          <span className="font-mono font-semibold text-zinc-800">{pendingDelete?.indentNumber}</span>{" "}
          ({pendingDelete ? indentTitle(pendingDelete) : ""}) will be removed, along with its photo and attachments. This
          cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
