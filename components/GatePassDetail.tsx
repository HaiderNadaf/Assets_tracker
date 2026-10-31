"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import toast from "react-hot-toast";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Boxes,
  History,
  PackageCheck,
  Pencil,
  Trash2,
  TriangleAlert,
  Truck,
} from "lucide-react";

import Modal from "./Modal";
import DateField from "./DateField";
import GatePassForm from "./GatePassForm";
import { PASS_STATUS_STYLES } from "./GatePassTable";
import { Badge, Button, Card, EmptyState, Field, Input, SectionCard, Spinner } from "./ui";
import { ENTITY_STYLES, dateInput, dateTime, relative, shortDate } from "@/lib/format";
import {
  apiError,
  deleteGatePass,
  fetchGatePass,
  recordGatePassReturn,
  updateGatePass,
  type GatePassInput,
} from "@/lib/api";
import type { GatePass, GatePassEvent } from "@/lib/types";

/** How each kind of event reads on the trail. */
const EVENT_STYLES: Record<
  GatePassEvent["kind"],
  { label: string; dot: string; icon: typeof PackageCheck }
> = {
  issued: { label: "Issued", dot: "bg-amber-500", icon: ArrowUpFromLine },
  returned: { label: "Part returned", dot: "bg-sky-500", icon: PackageCheck },
  closed: { label: "Returned in full", dot: "bg-emerald-500", icon: PackageCheck },
  edited: { label: "Edited", dot: "bg-zinc-300", icon: Pencil },
};

/** One gate pass, with the lines on it and whatever is still owed back. */
export default function GatePassDetail({ id }: { id: string }) {
  const router = useRouter();

  const [pass, setPass] = useState<GatePass | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [returning, setReturning] = useState(false);
  const [savingReturn, setSavingReturn] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  /** How much of each line the user says has come back, keyed by line id. */
  const [returnQty, setReturnQty] = useState<Record<string, string>>({});
  const [returnedOn, setReturnedOn] = useState(dateInput(new Date()));
  const [closedBy, setClosedBy] = useState("");
  const [receivedBy, setReceivedBy] = useState("");

  const load = useCallback(() => {
    fetchGatePass(id)
      .then((p) => {
        setPass(p);
        setError(null);
      })
      .catch((err) => setError(apiError(err, "Could not load this gate pass")))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(load, [load]);

  function openReturn() {
    if (!pass) return;
    // Default each line to everything still outstanding - the common case is
    // that the whole lot comes back at once.
    setReturnQty(
      Object.fromEntries(
        pass.items
          .filter((i) => i.quantity - i.returnedQuantity > 0)
          .map((i) => [i._id, String(i.quantity - i.returnedQuantity)])
      )
    );
    setReturnedOn(dateInput(new Date()));
    setClosedBy("");
    setReceivedBy("");
    setReturning(true);
  }

  async function submitReturn() {
    if (!pass) return;
    const returns = Object.entries(returnQty)
      .map(([_id, q]) => ({ _id, quantity: Number(q) || 0 }))
      .filter((r) => r.quantity > 0);

    if (!returns.length) {
      toast.error("Enter how much has come back");
      return;
    }

    setSavingReturn(true);
    try {
      const updated = await recordGatePassReturn(pass._id, {
        returns,
        returnedOn: returnedOn || null,
        closedByPassNumber: closedBy.trim(),
        receivedBy: receivedBy.trim(),
      });
      toast.success(
        updated.pendingQuantity > 0
          ? `Recorded — ${updated.pendingQuantity} still out`
          : "Everything is back — pass closed"
      );
      setReturning(false);
      setPass(updated);
    } catch (err) {
      toast.error(apiError(err, "Could not record the return"));
    } finally {
      setSavingReturn(false);
    }
  }

  async function save(payload: GatePassInput) {
    if (!pass) return;
    setSaving(true);
    try {
      setPass(await updateGatePass(pass._id, payload));
      toast.success("Gate pass updated");
      setEditing(false);
    } catch (err) {
      toast.error(apiError(err, "Could not save the pass"));
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!pass) return;
    setDeleting(true);
    try {
      await deleteGatePass(pass._id);
      toast.success(`Gate pass ${pass.passNumber} deleted`);
      router.push("/gate-passes");
      router.refresh();
    } catch (err) {
      toast.error(apiError(err, "Could not delete the pass"));
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <Card className="flex items-center justify-center gap-3 p-16 text-zinc-500">
        <Spinner className="h-5 w-5" />
        Loading gate pass…
      </Card>
    );
  }

  if (error || !pass) {
    return (
      <Card>
        <EmptyState
          icon={<TriangleAlert size={40} />}
          title="Gate pass not available"
          description={error ?? "This pass may have been deleted."}
          action={
            <Link
              href="/gate-passes"
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Back to the gate book
            </Link>
          }
        />
      </Card>
    );
  }

  const Dir = pass.direction === "outward" ? ArrowUpFromLine : ArrowDownToLine;

  const pair = (label: string, value?: string | null) => (
    <div>
      <dt className="text-xs font-medium text-zinc-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-zinc-800">{value || "—"}</dd>
    </div>
  );

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Link
              href="/gate-passes"
              aria-label="Back to the gate book"
              className="mt-0.5 rounded-lg border border-zinc-300 bg-white p-2 text-zinc-600 hover:bg-zinc-50"
            >
              <ArrowLeft size={16} />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Dir
                  size={18}
                  className={
                    pass.direction === "outward" ? "text-amber-600" : "text-emerald-600"
                  }
                />
                <h2 className="font-mono text-lg font-bold text-zinc-900">{pass.passNumber}</h2>
                <Badge className={ENTITY_STYLES[pass.entity] ?? ""}>{pass.entity}</Badge>
                <Badge className={PASS_STATUS_STYLES[pass.status]}>{pass.status}</Badge>
              </div>
              <p className="mt-0.5 text-sm text-zinc-500">
                {pass.direction === "outward" ? "Going out to" : "Coming in from"}{" "}
                <span className="font-medium text-zinc-700">{pass.partyName}</span>
                {pass.purpose && <> · {pass.purpose}</>}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {pass.returnable && pass.pendingQuantity > 0 && (
              <Button onClick={openReturn}>
                <PackageCheck size={15} />
                Record return
              </Button>
            )}
            <button
              type="button"
              onClick={() => setEditing(true)}
              title="Edit"
              className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-500 hover:bg-zinc-50"
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Delete"
              className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        {pass.overdue && (
          <p className="mt-3 flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
            <TriangleAlert size={15} />
            {pass.pendingQuantity} still outside — was due back{" "}
            {shortDate(pass.expectedReturnDate)}
          </p>
        )}
        {pass.returnable && pass.pendingQuantity > 0 && !pass.overdue && (
          <p className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <Boxes size={15} />
            {pass.pendingQuantity} still outside
            {pass.expectedReturnDate && <> · due back {shortDate(pass.expectedReturnDate)}</>}
          </p>
        )}
        {pass.fullyReturned && (
          <p className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <PackageCheck size={15} />
            Everything came back on {shortDate(pass.returnedOn)}
            {pass.closedByPassNumber && <> · closed by {pass.closedByPassNumber}</>}
          </p>
        )}
      </Card>

      <SectionCard title="Who and how" icon={<Truck size={16} />}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-4">
          {pair("Date", shortDate(pass.passDate))}
          {pair("Contact person", pass.contactPerson)}
          {pair("Phone", pass.phone)}
          {pair("Address", pass.partyAddress)}
          {pair("Vehicle", pass.vehicleNumber)}
          {pair("Driver / carried by", pass.driverName)}
          {pair("Issued by", pass.issuedBy)}
          {pair("Approved by", pass.approvedBy)}
          {pair("Security checked by", pass.securityCheckedBy)}
          {pass.returnable && pair("Expected back", shortDate(pass.expectedReturnDate))}
        </dl>
        {pass.notes && (
          <p className="mt-4 whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 text-sm text-zinc-600">
            {pass.notes}
          </p>
        )}
      </SectionCard>

      <SectionCard title="Items on this pass" icon={<Boxes size={16} />}>
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left">
                {["From", "Ref", "Description", "Qty", "Returned", "Still out", "Remarks"].map(
                  (h, i) => (
                    <th
                      key={h}
                      className={clsx(
                        "whitespace-nowrap px-3 py-2 text-xs font-semibold text-zinc-600",
                        i >= 3 && i <= 5 && "text-right"
                      )}
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {pass.items.map((i) => {
                const out = Math.max(0, i.quantity - i.returnedQuantity);
                return (
                  <tr key={i._id}>
                    <td className="px-3 py-2">
                      <Badge className="bg-zinc-100 text-zinc-700 ring-zinc-200">{i.source}</Badge>
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-zinc-600">
                      {i.source === "asset" && i.refCode ? (
                        <Link
                          href={`/assets/${encodeURIComponent(`${pass.entity}~${i.refCode}`)}`}
                          className="text-brand-700 hover:underline"
                        >
                          {i.refCode}
                        </Link>
                      ) : i.source === "store" && i.refCode ? (
                        <Link
                          href={`/store/${encodeURIComponent(`${pass.entity}~${i.refCode}`)}`}
                          className="text-brand-700 hover:underline"
                        >
                          {i.refCode}
                        </Link>
                      ) : (
                        i.refCode || "—"
                      )}
                    </td>
                    <td className="px-3 py-2 text-zinc-800">{i.name}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-zinc-700">
                      {i.quantity} {i.unit}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-emerald-700">
                      {i.returnedQuantity || "—"}
                    </td>
                    <td
                      className={clsx(
                        "px-3 py-2 text-right font-semibold tabular-nums",
                        out > 0 ? "text-amber-700" : "text-zinc-400"
                      )}
                    >
                      {pass.returnable ? out || "—" : "—"}
                    </td>
                    <td className="px-3 py-2 text-zinc-500">{i.remarks || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="History" icon={<History size={16} />}>
        {(pass.history ?? []).length === 0 ? (
          <p className="text-sm text-zinc-500">Nothing has been recorded against this pass yet.</p>
        ) : (
          <ol className="relative flex flex-col gap-5 pl-6">
            {/* The spine the dots sit on. */}
            <span
              aria-hidden
              className="absolute bottom-2 left-[5px] top-2 w-px bg-zinc-200"
            />
            {(pass.history ?? []).map((e) => {
              const style = EVENT_STYLES[e.kind];
              const Icon = style.icon;
              return (
                <li key={e._id} className="relative">
                  <span
                    aria-hidden
                    className={clsx(
                      "absolute -left-6 top-1.5 h-[11px] w-[11px] rounded-full ring-4 ring-white",
                      style.dot
                    )}
                  />
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-800">
                      <Icon size={14} className="text-zinc-400" />
                      {style.label}
                    </span>
                    <span className="text-xs text-zinc-500">{dateTime(e.at)}</span>
                    {e.at && <span className="text-xs text-zinc-400">· {relative(e.at)}</span>}
                  </div>

                  {e.note && <p className="mt-0.5 text-sm text-zinc-600">{e.note}</p>}

                  {e.by && (
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {e.kind === "issued" ? "Issued by" : "Recorded by"}{" "}
                      <span className="font-medium text-zinc-700">{e.by}</span>
                    </p>
                  )}

                  {e.lines.length > 0 && (
                    <ul className="mt-1.5 flex flex-col gap-1">
                      {e.lines.map((l, idx) => (
                        <li
                          key={`${e._id}-${idx}`}
                          className="flex flex-wrap items-baseline gap-2 rounded-md bg-zinc-50 px-2.5 py-1 text-xs text-zinc-600"
                        >
                          {l.refCode && (
                            <span className="font-mono text-[11px] text-zinc-500">{l.refCode}</span>
                          )}
                          <span className="text-zinc-700">{l.name}</span>
                          <span className="ml-auto tabular-nums font-medium text-zinc-700">
                            {l.quantity} {l.unit}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        )}

        {pass.returnable && pass.pendingQuantity > 0 && (
          <p className="mt-5 border-t border-zinc-100 pt-3 text-sm text-amber-700">
            {pass.pendingQuantity} still outside
            {pass.expectedReturnDate && <> · due back {shortDate(pass.expectedReturnDate)}</>}
          </p>
        )}
      </SectionCard>

      {/* ---------------- Record a return ---------------- */}
      <Modal
        open={returning}
        title="Record what has come back"
        onClose={() => setReturning(false)}
        width="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReturning(false)} disabled={savingReturn}>
              Cancel
            </Button>
            <Button onClick={() => void submitReturn()} disabled={savingReturn}>
              {savingReturn ? <Spinner /> : <PackageCheck size={15} />}
              {savingReturn ? "Saving…" : "Record return"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-zinc-500">
            Enter how much of each line is back. Leave a line at 0 if it is still outside.
          </p>

          {pass.items
            .filter((i) => i.quantity - i.returnedQuantity > 0)
            .map((i) => (
              <div
                key={i._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-800">{i.name}</p>
                  <p className="text-xs text-zinc-500">
                    {i.quantity - i.returnedQuantity} {i.unit} still out
                  </p>
                </div>
                <div className="w-28">
                  <Input
                    type="number"
                    step="any"
                    min={0}
                    max={i.quantity - i.returnedQuantity}
                    value={returnQty[i._id] ?? ""}
                    onChange={(e) =>
                      setReturnQty((q) => ({ ...q, [i._id]: e.target.value }))
                    }
                    className="text-right"
                  />
                </div>
              </div>
            ))}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Returned on">
              <DateField value={returnedOn} onChange={setReturnedOn} />
            </Field>
            <Field label="Received by" hint="Who took it back in">
              <Input
                value={receivedBy}
                onChange={(e) => setReceivedBy(e.target.value)}
                placeholder="Name"
              />
            </Field>
            <Field label="Inward pass number" hint="If the return was logged as its own pass">
              <Input
                value={closedBy}
                onChange={(e) => setClosedBy(e.target.value.toUpperCase())}
                className="font-mono uppercase"
                placeholder="IGP0001"
              />
            </Field>
          </div>
        </div>
      </Modal>

      <Modal
        open={editing}
        title="Edit gate pass"
        onClose={() => setEditing(false)}
        width="max-w-6xl"
      >
        <GatePassForm
          pass={pass}
          saving={saving}
          onCancel={() => setEditing(false)}
          onSave={save}
        />
      </Modal>

      <Modal
        open={confirmDelete}
        title="Delete gate pass"
        onClose={() => setConfirmDelete(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void onDelete()} disabled={deleting}>
              {deleting ? <Spinner /> : <Trash2 size={15} />}
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-zinc-600">
          This permanently removes gate pass{" "}
          <span className="font-mono font-semibold text-zinc-900">{pass.passNumber}</span> from the
          register.
        </p>
        {pass.returnable && pass.pendingQuantity > 0 && (
          <p className="mt-2 text-sm font-medium text-amber-700">
            {pass.pendingQuantity} is still recorded as outside — deleting this loses that trail.
          </p>
        )}
      </Modal>
    </div>
  );
}
