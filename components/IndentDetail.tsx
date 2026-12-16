"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  FileText,
  Image as ImageIcon,
  Package,
  Paperclip,
  Pencil,
  StickyNote,
  Trash2,
  TriangleAlert,
  Upload,
} from "lucide-react";

import Modal from "./Modal";
import FilePreviewModal, { isImage, type Preview } from "./FilePreview";
import { Badge, Button, Card, EmptyState, SectionCard, Select, Spinner } from "./ui";
import {
  apiError,
  deleteIndent,
  downloadFile,
  fetchIndent,
  indentPdfUrl,
  setIndentStatus,
  updateIndent,
} from "@/lib/api";
import {
  ENTITY_STYLES,
  INDENT_STATUS_STYLES,
  dateInput,
  dateTime,
  fileSize,
  indentTitle,
  money,
  shortDate,
} from "@/lib/format";
import { INDENT_STATUSES, type Indent, type StoredFile } from "@/lib/types";

const MAX_ATTACHMENTS = 10;
const MAX_BYTES = 10 * 1024 * 1024;

const qtyLabel = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toLocaleString("en-IN", { maximumFractionDigits: 3 });

export default function IndentDetail({ id }: { id: string }) {
  const router = useRouter();

  const [indent, setIndent] = useState<Indent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [preview, setPreview] = useState<Preview | null>(null);
  const [printing, setPrinting] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchIndent(id)
      .then((data) => {
        if (!cancelled) setIndent(data);
      })
      .catch((err) => {
        if (!cancelled) setError(apiError(err, "Could not load this indent"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function onDownloadPdf() {
    if (!indent || printing) return;
    setPrinting(true);
    const toastId = toast.loading("Building PDF…");
    try {
      await downloadFile(indentPdfUrl(indent._id), `Indent-${indent.indentNumber}.pdf`);
      toast.success("PDF downloaded", { id: toastId });
    } catch (err) {
      toast.error((err as Error).message, { id: toastId });
    } finally {
      setPrinting(false);
    }
  }

  async function onStatusChange(status: string) {
    if (!indent || status === indent.status) return;
    setSavingStatus(true);
    try {
      setIndent(await setIndentStatus(indent._id, status));
      toast.success(`Marked ${status}`);
    } catch (err) {
      toast.error(apiError(err, "Could not change the status"));
    } finally {
      setSavingStatus(false);
    }
  }

  /**
   * Adds files to the attachments without opening the edit form - the usual
   * step after printing the PDF, getting it signed and scanning it back. Sends
   * the indent as it stands, with the existing attachments kept.
   */
  async function onUpload(picked: FileList | null) {
    if (!indent || !picked?.length) return;
    const files = Array.from(picked);
    if (uploadRef.current) uploadRef.current.value = "";

    const tooBig = files.filter((f) => f.size > MAX_BYTES);
    if (tooBig.length) {
      toast.error(`${tooBig.map((f) => f.name).join(", ")}: over 10 MB`);
      return;
    }
    if (indent.attachments.length + files.length > MAX_ATTACHMENTS) {
      toast.error(`At most ${MAX_ATTACHMENTS} attachments per indent`);
      return;
    }

    const fd = new FormData();
    fd.append("entity", indent.entity);
    fd.append("date", dateInput(indent.date));
    fd.append("status", indent.status);
    fd.append("department", indent.department);
    fd.append("requestedBy", indent.requestedBy);
    fd.append("approvedBy", indent.approvedBy);
    fd.append(
      "items",
      JSON.stringify(
        indent.items.map((i) => ({ name: i.name, quantity: i.quantity, unitPrice: i.unitPrice }))
      )
    );
    fd.append("notes", indent.notes);
    fd.append("attachmentIds", JSON.stringify(indent.attachments.map((f) => f.publicId)));
    files.forEach((f) => fd.append("attachment", f));

    setUploading(true);
    const toastId = toast.loading(files.length > 1 ? `Uploading ${files.length} files…` : "Uploading…");
    try {
      setIndent(await updateIndent(indent._id, fd));
      toast.success(files.length > 1 ? `${files.length} files attached` : "File attached", { id: toastId });
    } catch (err) {
      toast.error(apiError(err, "Upload failed"), { id: toastId });
    } finally {
      setUploading(false);
    }
  }

  async function onDelete() {
    if (!indent) return;
    setDeleting(true);
    try {
      await deleteIndent(indent._id);
      toast.success(`Indent ${indent.indentNumber} deleted`);
      router.push("/indents");
      router.refresh();
    } catch (err) {
      toast.error(apiError(err, "Could not delete the indent"));
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <Card className="flex items-center justify-center gap-3 p-16 text-zinc-500">
        <Spinner className="h-5 w-5" />
        Loading indent...
      </Card>
    );
  }

  if (error || !indent) {
    return (
      <Card>
        <EmptyState
          icon={<TriangleAlert size={40} />}
          title="Indent not available"
          description={error ?? "This record may have been deleted."}
          action={
            <Link
              href="/indents"
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Back to indents
            </Link>
          }
        />
      </Card>
    );
  }

  const openFile = (label: string, file: StoredFile) => setPreview({ label, file });

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      {/* ---------------- Header ---------------- */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/indents"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <ArrowLeft size={15} />
            Back
          </Link>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-lg font-semibold text-brand-800">
                {indent.indentNumber || "—"}
              </h2>
              <Badge className={ENTITY_STYLES[indent.entity]}>{indent.entity}</Badge>
              <Badge className={INDENT_STATUS_STYLES[indent.status]}>{indent.status}</Badge>
            </div>
            <p className="truncate text-sm text-zinc-600">
              {indentTitle(indent)} · {money(indent.amount, true)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <Select
                value={indent.status}
                disabled={savingStatus}
                onChange={(e) => void onStatusChange(e.target.value)}
                aria-label="Status"
                className="w-auto py-1.5"
              >
                {INDENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
              {savingStatus && <Spinner />}
            </div>

            <Button variant="secondary" onClick={() => void onDownloadPdf()} disabled={printing}>
              {printing ? <Spinner /> : <FileText size={15} />}
              {printing ? "Building…" : "Download PDF"}
            </Button>

            <Link
              href={`/indents/${encodeURIComponent(indent._id)}/edit`}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              <Pencil size={15} />
              Edit
            </Link>

            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Delete"
              aria-label="Delete indent"
              className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      </Card>

      {/* ---------------- Details + item ---------------- */}
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-4">
          <SectionCard title="Indent details" icon={<ClipboardList size={16} />}>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Row label="Indent No." value={indent.indentNumber || "—"} mono />
              <Row label="Date" value={shortDate(indent.date)} />
              <Row label="Department" value={indent.department || "—"} />
              <Row label="Requested by" value={indent.requestedBy || "—"} />
              <Row label="Approved by" value={indent.approvedBy || "—"} />
              <Row label="Created" value={dateTime(indent.createdAt)} />
              <Row label="Last updated" value={dateTime(indent.updatedAt)} />
            </dl>
          </SectionCard>

          <SectionCard
            title={`Items (${indent.items.length})`}
            icon={<Package size={16} />}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                    <th className="w-10 py-2 pr-2 text-center font-medium">#</th>
                    <th className="px-3 py-2 font-medium">Item</th>
                    <th className="px-3 py-2 text-right font-medium">Qty</th>
                    <th className="px-3 py-2 text-right font-medium">Price / unit</th>
                    <th className="py-2 pl-3 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {indent.items.map((item, i) => (
                    <tr key={i}>
                      <td className="py-2.5 pr-2 text-center text-xs text-zinc-500">{i + 1}</td>
                      <td className="px-3 py-2.5 font-medium text-zinc-800">{item.name}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{qtyLabel(item.quantity)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {money(item.unitPrice, true)}
                      </td>
                      <td className="py-2.5 pl-3 text-right tabular-nums text-zinc-800">
                        {money(item.amount, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-zinc-200">
                    <td colSpan={4} className="py-2.5 pr-3 text-right font-semibold text-zinc-700">
                      Total
                    </td>
                    <td className="py-2.5 pl-3 text-right text-base font-bold tabular-nums text-brand-700">
                      {money(indent.amount, true)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </SectionCard>

          {indent.notes && (
            <SectionCard title="Notes" icon={<StickyNote size={16} />}>
              <p className="whitespace-pre-line text-sm text-zinc-700">{indent.notes}</p>
            </SectionCard>
          )}
        </div>

        {/* ---------------- Photo ---------------- */}
        <SectionCard title="Photo" icon={<ImageIcon size={16} />}>
          {indent.photo && isImage(indent.photo) ? (
            <button
              type="button"
              onClick={() => openFile(indentTitle(indent), indent.photo!)}
              className="block w-full overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={indent.photo.url} alt={indentTitle(indent)} className="max-h-72 w-full object-contain" />
            </button>
          ) : indent.photo ? (
            <button
              type="button"
              onClick={() => openFile(indentTitle(indent), indent.photo!)}
              className="text-sm font-medium text-brand-700 hover:underline"
            >
              {indent.photo.fileName || "View file"}
            </button>
          ) : (
            <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-zinc-400">
              <ImageIcon size={28} />
              No photo
              <Link
                href={`/indents/${encodeURIComponent(indent._id)}/edit`}
                className="text-xs font-medium text-brand-700 hover:underline"
              >
                Add one
              </Link>
            </div>
          )}
        </SectionCard>
      </div>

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
              disabled={uploading || indent.attachments.length >= MAX_ATTACHMENTS}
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
        {indent.attachments.length ? (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {indent.attachments.map((file) => (
              <li key={file.publicId}>
                <button
                  type="button"
                  onClick={() => openFile(file.fileName || "Attachment", file)}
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
            Nothing attached yet. Use <span className="font-medium">Download PDF</span> above, get it
            signed, and upload the signed copy here.
          </p>
        )}
      </SectionCard>

      <Modal
        open={confirmDelete}
        title="Delete indent"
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
          Indent <span className="font-mono font-semibold text-zinc-800">{indent.indentNumber}</span>{" "}
          ({indentTitle(indent)}) will be removed, along with its photo and attachments. This cannot be
          undone.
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
