"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  CalendarDays,
  FileText,
  PackageCheck,
  Paperclip,
  Pencil,
  StickyNote,
  Trash2,
  TriangleAlert,
  Truck,
  Upload,
} from "lucide-react";

import Modal from "./Modal";
import FilePreviewModal, { isImage, type Preview } from "./FilePreview";
import { Badge, Button, Card, EmptyState, SectionCard, Spinner } from "./ui";
import {
  addGrnAttachments,
  apiError,
  deleteGrn,
  downloadFile,
  fetchGrn,
  grnPdfUrl,
} from "@/lib/api";
import { ENTITY_STYLES, dateTime, fileSize, money, shortDate } from "@/lib/format";
import type { Grn } from "@/lib/types";

const MAX_ATTACHMENTS = 10;
const MAX_BYTES = 10 * 1024 * 1024;

const qtyLabel = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toLocaleString("en-IN", { maximumFractionDigits: 3 });

export default function GrnDetail({ id }: { id: string }) {
  const router = useRouter();
  const [grn, setGrn] = useState<Grn | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [preview, setPreview] = useState<Preview | null>(null);
  const [printing, setPrinting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchGrn(id)
      .then((data) => {
        if (!cancelled) setGrn(data);
      })
      .catch((err) => {
        if (!cancelled) setError(apiError(err, "Could not load this GRN"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function onDownloadPdf() {
    if (!grn || printing) return;
    setPrinting(true);
    const toastId = toast.loading("Building PDF…");
    try {
      await downloadFile(grnPdfUrl(grn._id), `GRN-${grn.grnNumber}.pdf`);
      toast.success("PDF downloaded", { id: toastId });
    } catch (err) {
      toast.error((err as Error).message, { id: toastId });
    } finally {
      setPrinting(false);
    }
  }

  async function onUpload(picked: FileList | null) {
    if (!grn || !picked?.length) return;
    const files = Array.from(picked);
    if (uploadRef.current) uploadRef.current.value = "";
    const tooBig = files.filter((f) => f.size > MAX_BYTES);
    if (tooBig.length) {
      toast.error(`${tooBig.map((f) => f.name).join(", ")}: over 10 MB`);
      return;
    }
    if (grn.attachments.length + files.length > MAX_ATTACHMENTS) {
      toast.error(`At most ${MAX_ATTACHMENTS} attachments per GRN`);
      return;
    }
    setUploading(true);
    const toastId = toast.loading(files.length > 1 ? `Uploading ${files.length} files…` : "Uploading…");
    try {
      setGrn(await addGrnAttachments(grn._id, files));
      toast.success(files.length > 1 ? `${files.length} files attached` : "File attached", {
        id: toastId,
      });
    } catch (err) {
      toast.error(apiError(err, "Upload failed"), { id: toastId });
    } finally {
      setUploading(false);
    }
  }

  async function onDelete() {
    if (!grn) return;
    setDeleting(true);
    try {
      toast.success(await deleteGrn(grn._id), { duration: 5000 });
      router.push("/grns");
      router.refresh();
    } catch (err) {
      toast.error(apiError(err, "Could not delete the GRN"));
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <Card className="flex items-center justify-center gap-3 p-16 text-zinc-500">
        <Spinner className="h-5 w-5" />
        Loading GRN...
      </Card>
    );
  }

  if (error || !grn) {
    return (
      <Card>
        <EmptyState
          icon={<TriangleAlert size={40} />}
          title="GRN not available"
          description={error ?? "This record may have been deleted."}
          action={
            <Link
              href="/grns"
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Back to GRNs
            </Link>
          }
        />
      </Card>
    );
  }

  const remarks = grn.items.filter((i) => i.remarks);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      {/* ---------------- Header ---------------- */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/grns"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <ArrowLeft size={15} />
            Back
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-lg font-semibold text-brand-800">
                GRN {grn.grnNumber || "—"}
              </h2>
              <Badge className={ENTITY_STYLES[grn.entity]}>{grn.entity}</Badge>
            </div>
            <p className="truncate text-sm text-zinc-600">
              {grn.supplierName} · against PO{" "}
              <Link
                href={`/purchase-orders/${encodeURIComponent(grn.poId)}`}
                className="font-mono font-medium text-brand-700 hover:underline"
              >
                {grn.poNumber}
              </Link>{" "}
              · {money(grn.totals.acceptedValue, true)} accepted
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => void onDownloadPdf()} disabled={printing}>
              {printing ? <Spinner /> : <FileText size={15} />}
              {printing ? "Building…" : "Download PDF"}
            </Button>
            <Link
              href={`/grns/${encodeURIComponent(grn._id)}/edit`}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              <Pencil size={15} />
              Edit
            </Link>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Delete"
              aria-label="Delete GRN"
              className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      </Card>

      {/* ---------------- Receipt details ---------------- */}
      <SectionCard title="Receipt details" icon={<Truck size={16} />}>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Row label="GRN No." value={grn.grnNumber || "—"} mono />
          <Row label="Received on" value={shortDate(grn.date)} />
          <Row label="PO No." value={grn.poNumber} mono />
          <Row label="PO date" value={shortDate(grn.poDate)} />
          <Row label="Supplier" value={grn.supplierName || "—"} />
          <Row label="Vendor code" value={grn.vendorCode || "—"} mono />
          <Row label="Supplier GSTIN" value={grn.supplierGst || "—"} mono />
          <Row label="Invoice No. / date" value={[grn.invoiceNumber, grn.invoiceDate && shortDate(grn.invoiceDate)].filter(Boolean).join(" · ") || "—"} />
          <Row label="Challan / DC No." value={grn.challanNumber || "—"} />
          <Row label="Vehicle No." value={grn.vehicleNumber || "—"} mono />
          <Row label="Received by" value={grn.receivedBy || "—"} />
          <Row label="Inspected by" value={grn.inspectedBy || "—"} />
          <Row label="Created" value={dateTime(grn.createdAt)} />
          <Row label="Last updated" value={dateTime(grn.updatedAt)} />
        </dl>
      </SectionCard>

      {/* ---------------- Lines ---------------- */}
      <SectionCard title={`Material received (${grn.items.length})`} icon={<PackageCheck size={16} />}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                <th className="w-12 py-2 pr-2 text-center font-medium">S.No</th>
                <th className="px-3 py-2 font-medium">Item</th>
                <th className="px-3 py-2 text-right font-medium">Ordered</th>
                <th className="px-3 py-2 text-right font-medium">Received</th>
                <th className="px-3 py-2 text-right font-medium">Rejected</th>
                <th className="px-3 py-2 text-right font-medium">Accepted</th>
                <th className="px-3 py-2 text-right font-medium">Rate</th>
                <th className="py-2 pl-3 text-right font-medium">Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {grn.items.map((i) => (
                <tr key={i.poItemId}>
                  <td className="py-2.5 pr-2 text-center text-xs text-zinc-500">{i.label}</td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium text-zinc-800">{i.name}</p>
                    {i.description && <p className="text-xs text-zinc-500">{i.description}</p>}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-zinc-600">
                    {qtyLabel(i.orderedQty)} {i.unit}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{qtyLabel(i.receivedQty)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-rose-700">
                    {i.rejectedQty ? qtyLabel(i.rejectedQty) : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-brand-700">
                    {qtyLabel(i.acceptedQty)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{money(i.price, true)}</td>
                  <td className="py-2.5 pl-3 text-right tabular-nums">{money(i.acceptedValue, true)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-zinc-200 font-semibold">
                <td colSpan={3} className="py-2.5 pr-3 text-right text-zinc-700">
                  Total
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{qtyLabel(grn.totals.receivedQty)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-rose-700">
                  {qtyLabel(grn.totals.rejectedQty)}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-brand-700">
                  {qtyLabel(grn.totals.acceptedQty)}
                </td>
                <td />
                <td className="py-2.5 pl-3 text-right text-base tabular-nums text-brand-700">
                  {money(grn.totals.acceptedValue, true)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </SectionCard>

      {(remarks.length > 0 || grn.notes) && (
        <SectionCard title="Remarks & notes" icon={<StickyNote size={16} />}>
          {remarks.length > 0 && (
            <ul className="mb-3 space-y-1 text-sm text-zinc-700">
              {remarks.map((i) => (
                <li key={i.poItemId}>
                  <span className="font-medium">S.No {i.label}</span> ({i.name}): {i.remarks}
                </li>
              ))}
            </ul>
          )}
          {grn.notes && <p className="whitespace-pre-line text-sm text-zinc-700">{grn.notes}</p>}
        </SectionCard>
      )}

      {/* ---------------- Attachments ---------------- */}
      <SectionCard
        title="Attachments"
        icon={<Paperclip size={16} />}
        description="Download the PDF, get it signed, then upload the signed copy here"
        action={
          <>
            <Button
              variant="secondary"
              onClick={() => uploadRef.current?.click()}
              disabled={uploading || grn.attachments.length >= MAX_ATTACHMENTS}
            >
              {uploading ? <Spinner /> : <Upload size={15} />}
              {uploading ? "Uploading…" : "Upload signed copy"}
            </Button>
            <input
              ref={uploadRef}
              type="file"
              multiple
              accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
              className="hidden"
              onChange={(e) => void onUpload(e.target.files)}
            />
          </>
        }
      >
        {grn.attachments.length ? (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {grn.attachments.map((file) => (
              <li key={file.publicId}>
                <button
                  type="button"
                  onClick={() => setPreview({ label: file.fileName || "Attachment", file })}
                  className="flex w-full items-center gap-3 rounded-lg border border-zinc-200 p-2.5 text-left hover:border-brand-300 hover:bg-brand-50/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-zinc-200 bg-white">
                    {isImage(file) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={file.url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <FileText size={18} className="text-brand-600" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-zinc-800">
                      {file.fileName || "Attachment"}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-zinc-500">
                      <CalendarDays size={11} />
                      {shortDate(file.uploadedAt)}
                      {file.bytes ? ` · ${fileSize(file.bytes)}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">
            Nothing attached yet. Attach the delivery challan and invoice, or download the PDF, get it
            signed, and upload the signed copy here.
          </p>
        )}
      </SectionCard>

      <Modal
        open={confirmDelete}
        title="Delete GRN"
        onClose={() => !deleting && setConfirmDelete(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void onDelete()} disabled={deleting}>
              {deleting ? <Spinner /> : <Trash2 size={15} />}
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-zinc-600">
          GRN <span className="font-mono font-semibold text-zinc-800">{grn.grnNumber}</span> will be
          removed with its attachments. The quantities it received go back to pending on PO{" "}
          <span className="font-mono">{grn.poNumber}</span>, and the PO&rsquo;s status is updated.
          This cannot be undone.
        </p>
      </Modal>

      <FilePreviewModal preview={preview} onClose={() => setPreview(null)} />
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className={mono ? "font-mono font-medium text-zinc-800" : "font-medium text-zinc-800"}>
        {value}
      </dd>
    </div>
  );
}
