"use client";
import { useState } from "react";
import type { ReturnCase, RefundPayout } from "../../../lib/contracts/returns";
import { reasonLabels } from "../../../lib/contracts/returns";
import { currentStatus } from "./progress-model";
import { nextStepFor } from "./support-model";
import { supportApi } from "./support-api";
import { EvidencePhotos } from "./evidence-photos";
import { Badge, Button, Card, Details, Notice } from "../../../components/ui";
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
      <Card>
        <h2 className="mb-3 text-lg font-bold">Request information</h2>
        <Badge>{currentStatus(record)}</Badge>
        <p className="my-3 text-sm text-slate-600">
          {nextStepFor(record, true)}
        </p>
        <Details
          omitEmpty
          values={{
            Request: record.requestId,
            Customer: record.pickupAddress.name,
            Quantity: record.items.reduce(
              (sum, item) => sum + item.quantity,
              0,
            ),
            "Pickup address": address(record.pickupAddress),
            Order: record.orderId,
            Type:
              record.preference === "exchange"
                ? "Exchange request"
                : "Refund request",
            "Requested amount": money(record.amount),
            "Shipping coverage":
              record.shippingCoverage ?? "No purchased coverage applied",
            "Seller fault verified": record.sellerFaultVerified ? "Yes" : "No",
            Reason: reasonLabels[record.reason],
            Description: record.description,
            "Refund method": record.refundMethod,
            Reference: record.reference,
            "Reply requested by": record.proofDueAt,
            Submitted: dateTime(record.createdAt),
            Updated: dateTime(record.updatedAt),
          }}
        />
        <div className="my-5 space-y-3">
          {record.items.map((item) => (
            <p key={item.index} className="text-sm">
              {item.name} ·{" "}
              {[item.color, item.size].filter(Boolean).join(" / ")} ×{" "}
              {item.quantity}
              {record.preference === "exchange" &&
                ` · Replacement: ${[item.exchangeColor, item.exchangeSize].filter(Boolean).join(" / ") || "Same product"}`}
            </p>
          ))}
        </div>
        <h3 className="mb-3 font-semibold">Customer evidence</h3>
        {record.photoIds.length ? (
          <EvidencePhotos orderId={record.orderId} ids={record.photoIds} />
        ) : (
          <p className="text-sm text-slate-500">No photos attached.</p>
        )}
      </Card>
      {(record.pickup ||
        record.replacement ||
        record.proposedAddress ||
        record.reverse) && (
        <Card>
          <h2 className="mb-4 text-lg font-bold">Reverse shipment</h2>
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
