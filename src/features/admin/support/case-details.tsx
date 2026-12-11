"use client";
import { useState } from "react";
import type { ReturnCase, RefundPayout } from "../../../lib/contracts/returns";
import { reasonLabels } from "../../../lib/contracts/returns";
import { supportApi } from "./support-api";
import { EvidencePhotos } from "./evidence-photos";
import { Button, Card, Details, Notice } from "../../../components/ui";
import { money, dateTime } from "../../../lib/format";
import { ReturnShipment } from "../../../components/return-shipment";
import { ShippingCoverActions } from "./shipping-cover-actions";
const address = (value: ReturnCase["pickupAddress"]) =>
  [
    value.name,
    value.phone,
    value.line1,
    value.locality,
    value.landmark,
    value.district,
    value.city,
    value.state,
    value.pincode,
  ]
    .filter(Boolean)
    .join(", ");
function RefundDetails({ record }: { record: ReturnCase }) {
  const [payout, setPayout] = useState<RefundPayout | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (record.preference !== "refund") return null;
  if (record.refundMethod === "original")
    return (
      <Notice>
        Approved refunds return to the original payment method. Completion
        appears after provider verification.
      </Notice>
    );
  return (
    <Card>
      <h2 className="mb-4 text-lg font-bold">Refund details</h2>
      <p className="mb-4 text-sm">
        {record.payoutSummary || "Payout details needed"}
      </p>
      {payout ? (
        <>
          <Details
            omitEmpty
            values={
              payout.method === "bank"
                ? {
                    Holder: payout.accountHolder,
                    Account: payout.accountNumber,
                    IFSC: payout.ifsc,
                  }
                : payout.method === "upi"
                  ? { "UPI ID": payout.upiId }
                  : { Method: "Cash" }
            }
          />
          <Button
            className="mt-4"
            variant="secondary"
            onClick={() => setPayout(null)}
          >
            Hide details
          </Button>
        </>
      ) : (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const response = await supportApi.payout(record);
              setPayout(response.payout);
              if (!response.payout)
                setError("The customer has not added payout details yet.");
            } catch (cause) {
              setError(
                cause instanceof Error
                  ? cause.message
                  : "Could not load payout.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          View payout details
        </Button>
      )}
      {error && <Notice error>{error}</Notice>}
    </Card>
  );
}
export function CaseDetails({
  record,
  refresh,
}: {
  record: ReturnCase;
  refresh: () => Promise<void>;
}) {
  return (
    <div className="space-y-5">
      <ShippingCoverActions
        key={`${record.id}:${record.version}`}
        record={record}
        refresh={refresh}
      />
      {record.inspection && (
        <Card>
          <h2 className="mb-3 text-lg font-bold">Seller inspection report</h2>
          <Details
            values={{
              Outcome: record.inspection.outcome,
              Received: record.inspection.receivedQuantity,
              Note: record.inspection.note,
              Submitted: dateTime(record.inspection.at),
            }}
          />
          {record.inspection.items.map((item) => (
            <p key={item.index} className="mt-2 text-sm">
              {record.items.find((line) => line.index === item.index)?.name}:{" "}
              {item.quantity} sellable
            </p>
          ))}
          <p className="mt-3 text-sm text-slate-600">
            Admin confirms the final outcome and stock quantities.
          </p>
        </Card>
      )}
      <Card className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-950">Request summary</h2>
          <span className="text-lg font-semibold text-slate-950">
            {money(record.amount)}
          </span>
        </div>
        <div className="my-5 space-y-3">
          {record.items.map((item) => (
            <div
              key={item.index}
              className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm"
            >
              <p className="break-words font-semibold text-slate-900">
                {item.name}
              </p>
              <p className="mt-1 text-slate-600">
                {[item.color, item.size].filter(Boolean).join(" / ")}
                {" · "}Qty {item.quantity}
              </p>
              {record.preference === "exchange" && (
                <p className="mt-1 text-slate-600">
                  Replacement:{" "}
                  {[item.exchangeColor, item.exchangeSize]
                    .filter(Boolean)
                    .join(" / ") || "Same product"}
                </p>
              )}
            </div>
          ))}
        </div>
        <Details
          values={{
            Customer: record.pickupAddress.name,
            Reason: reasonLabels[record.reason],
          }}
        />
        {record.description && (
          <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">
            {record.description}
          </p>
        )}
        {!!record.photoIds.length && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">
              Customer photos
            </h3>
            <EvidencePhotos orderId={record.orderId} ids={record.photoIds} />
          </div>
        )}
        <details className="mt-5 border-t border-slate-100 pt-4">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">
            Customer &amp; pickup address
          </summary>
          <p className="mt-3 break-words text-sm leading-6 text-slate-600">
            {address(record.pickupAddress)}
          </p>
        </details>
        <details className="mt-4 border-t border-slate-100 pt-4">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">
            Request details
          </summary>
          <div className="mt-4">
            <Details
              omitEmpty
              values={{
                Request: record.requestId,
                Order: record.orderId,
                "Shipping coverage":
                  record.shippingCoverage ?? "No purchased coverage applied",
                "Seller fault verified": record.sellerFaultVerified
                  ? "Yes"
                  : "No",
                "Refund method": record.refundMethod,
                Reference: record.reference,
                "Reply requested by": record.proofDueAt,
                Submitted: dateTime(record.createdAt),
                Updated: dateTime(record.updatedAt),
              }}
            />
          </div>
        </details>
      </Card>
      {(record.pickup ||
        record.replacement ||
        record.proposedAddress ||
        record.reverse) && (
        <Card>
          <details
            open={!!record.proposedAddress || !!record.addressChangeRequested}
          >
            <summary className="cursor-pointer font-semibold">
              Shipment details
            </summary>
            <div className="mt-4 space-y-4">
              <ReturnShipment shipment={record.reverse} admin />
              <Details
                omitEmpty
                values={{
                  Address: address(record.pickupAddress),
                  "Requested address":
                    record.proposedAddress && address(record.proposedAddress),
                  "Address change": record.addressChangeRequested
                    ? "Awaiting confirmation"
                    : "None",
                  "Collection method": record.pickup?.mode,
                  "Window start": record.pickup?.start,
                  "Window end": record.pickup?.end,
                  Contact: record.pickup?.contact,
                  Reference: record.pickup?.reference,
                  Instructions: record.pickup?.instructions,
                  Carrier: record.replacement?.carrier,
                  "Replacement reference": record.replacement?.reference,
                  Dispatched: record.replacement?.dispatchedAt,
                }}
              />
            </div>
          </details>
        </Card>
      )}
      {record.inventory && (
        <details className="rounded-xl border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-semibold">
            Inventory details
          </summary>
          <Card className="mt-3">
            <h2 className="mb-4 text-lg font-bold">Inventory</h2>
            <p className="text-sm">
              Replacement stock:{" "}
              {record.inventory.replacement ?? "Not reserved"}
            </p>
            {record.inventory.inspectedAt &&
              record.items.map((item) => (
                <p key={item.index} className="mt-3 text-sm">
                  {item.name} ·{" "}
                  {record.inventory?.restockItems.find(
                    (entry) => entry.index === item.index,
                  )?.quantity ?? 0}{" "}
                  of {item.quantity} returned to sellable stock
                </p>
              ))}
          </Card>
        </details>
      )}
      <RefundDetails key={`${record.id}:${record.version}`} record={record} />
    </div>
  );
}
