"use client";
import { useRef, useState } from "react";
import { Card, Check, Notice, TextArea } from "../../../components/ui";
import { ConfirmButton } from "../../../components/confirm-button";
import { requestKey, type ReturnCase } from "../../../lib/contracts/returns";
import { supportApi } from "./support-api";

export function ShippingCoverActions({
  record,
  refresh,
}: {
  record: ReturnCase;
  refresh: () => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef(requestKey());
  const lock = useRef(false);
  const releasable =
    record.shippingCoverage === "reserved" &&
    ["cancelled", "rejected"].includes(record.status);
  const fault =
    !record.sellerFaultVerified &&
    ["damaged", "wrong_item", "not_as_described"].includes(record.reason);
  if (!releasable && !fault) return null;
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await supportApi.action(record, {
        version: record.version,
        clientKey: key.current,
        note: note.trim(),
        ...(releasable
          ? {
              action: "release_cover" as const,
              expensesResolved: true as const,
            }
          : { action: "verify_seller_fault" as const }),
      });
      key.current = requestKey();
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not update coverage.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Card>
      <h2 className="mb-3 text-lg font-bold">Shipping coverage decision</h2>
      <TextArea
        label="Decision evidence"
        value={note}
        maxLength={1000}
        disabled={busy}
        onChange={(value) => {
          setNote(value);
          setConfirmed(false);
        }}
      />
      <Check
        checked={confirmed}
        disabled={busy}
        onChange={setConfirmed}
        label={
          releasable
            ? "I resolved the manual courier booking and expenses. No collection occurred and no customer penalty is added."
            : "I verified seller fault from the evidence. This remedy must not consume voluntary shipping coverage."
        }
      />
      {error && <Notice error>{error}</Notice>}
      <ConfirmButton
        disabled={busy || !confirmed || note.trim().length < 3}
        onConfirm={save}
        label={releasable ? "Release shipping cover" : "Verify seller fault"}
        title="Confirm coverage decision"
        message="Save this reviewed decision in the existing claim audit history?"
      />
    </Card>
  );
}
