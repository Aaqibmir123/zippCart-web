"use client";
import { useRef } from "react";
import { ReturnCase, requestKey } from "../../../lib/contracts/returns";
import { ConfirmButton } from "../../../components/confirm-button";
import { Card } from "../../../components/ui";
import { supportApi } from "./support-api";

export function RefundRecovery({
  record,
  refresh,
}: {
  record: ReturnCase;
  refresh: () => Promise<void>;
}) {
  const key = useRef(requestKey());
  if (record.status !== "refund_pending" || record.refundMethod !== "original")
    return null;
  const failed = record.refundRecovery?.state === "failed";
  return (
    <Card>
      <h2 className="mb-2 text-lg font-bold">Original payment refund</h2>
      <p className="mb-4 text-sm text-slate-600">
        {failed
          ? "Provider reports a failed attempt. Reconcile before authorizing recovery."
          : "Completion requires provider verification. Confirmed customer totals remain unchanged."}
      </p>
      <div className="flex flex-wrap gap-3">
        <ConfirmButton
          label="Reconcile refund"
          title="Check existing refund"
          message="Read the known provider refund and reconcile its status. This does not create another refund."
          onConfirm={async () => {
            await supportApi.recoverRefund(
              record,
              "reconcile_refund",
              key.current,
            );
            await refresh();
          }}
        />
        {failed && (
          <ConfirmButton
            label="Authorize verified retry"
            title="Recover failed refund"
            message="A new attempt is queued only if the provider still confirms the previous attempt failed. Processing or completed refunds are never retried."
            onConfirm={async () => {
              await supportApi.recoverRefund(
                record,
                "retry_refund",
                `${key.current}-retry`,
              );
              await refresh();
            }}
          />
        )}
      </div>
    </Card>
  );
}
