"use client";
import { useRef, useState } from "react";
import {
  Button,
  Card,
  Check,
  Field,
  Notice,
  Select,
  TextArea,
} from "../../../components/ui";
import { ConfirmButton } from "../../../components/confirm-button";
import { requestKey } from "../../../lib/contracts/returns";
import { adminShippingApi, type AdminOrderDetail } from "./shipping-api";
import { RecordPayment } from "../earnings/record-payment";

export function CoverRefundActions({
  order,
  refresh,
}: {
  order: AdminOrderDetail;
  refresh: () => Promise<void>;
}) {
  const parcels = order.accounting?.shippingCover?.parcels ?? [];
  const [parcelId, setParcelId] = useState(parcels[0]?.parcelId ?? "");
  const [action, setAction] = useState("authorize");
  const [reason, setReason] = useState("service_unavailable");
  const [method, setMethod] = useState("bank");
  const [note, setNote] = useState("");
  const [policyReference, setPolicyReference] = useState("");
  const [reference, setReference] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [collection, setCollection] = useState(false);
  const key = useRef(requestKey());
  if (!parcels.length) return null;
  const parcel = parcels.find((value) => value.parcelId === parcelId);
  const cod = order.paymentMethod === "cod";
  const pending = ["pending", "processing"].includes(
    parcel?.refundStatus ?? "",
  );
  const failed = parcel?.refundStatus === "failed";
  const actions =
    !pending && !failed && parcel?.refundStatus !== "processed"
      ? [
          {
            value: "authorize",
            label: cod
              ? "Authorize manual service refund"
              : "Queue original-payment service refund",
          },
        ]
      : cod && pending
        ? [
            {
              value: "complete_cod",
              label: "Record completed manual transfer",
            },
            { value: "failed_cod", label: "Record confirmed failed transfer" },
          ]
        : failed
          ? [
              {
                value: "retry",
                label: "Authorize retry after confirmed failure",
              },
              ...(!cod
                ? [
                    {
                      value: "reconcile",
                      label: "Reconcile known provider refund",
                    },
                  ]
                : []),
            ]
          : !cod && pending
            ? [{ value: "reconcile", label: "Reconcile known provider refund" }]
            : [];
  const selected = actions.some((value) => value.value === action)
    ? action
    : actions[0]?.value;
  const change = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    key.current = requestKey();
    setConfirmed(false);
  };
  const needsReference = ["complete_cod", "failed_cod"].includes(
    selected ?? "",
  );
  return (
    <Card>
      <h2 className="mb-3 text-lg font-bold">Shipping cover fee refund</h2>
      <div className="space-y-4">
        <Select
          label="Purchased parcel"
          value={parcelId}
          onChange={change(setParcelId)}
          disabled={busy}
          options={parcels.map((value, index) => ({
            value: value.parcelId,
            label: `Parcel ${index + 1} · ${value.refundStatus ?? "No refund"}`,
          }))}
        />
        {cod && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => setCollection(true)}
          >
            Record parcel collection evidence
          </Button>
        )}
        {collection && (
          <RecordPayment
            target={{
              orderId: order.id,
              parcel: { parcelId, feePaise: parcel?.feePaise ?? 0 },
            }}
            close={() => setCollection(false)}
          />
        )}
        {!actions.length ? (
          <Notice>
            The service fee is already refunded. No further fee refund is
            available.
          </Notice>
        ) : (
          <>
            <Select
              label="Action"
              value={selected!}
              options={actions}
              onChange={change(setAction)}
              disabled={busy}
            />
            {selected === "authorize" && (
              <Select
                label="Verified eligibility"
                value={reason}
                onChange={change(setReason)}
                disabled={busy}
                options={[
                  {
                    value: "service_unavailable",
                    label: "ZippCart cannot provide the purchased service",
                  },
                  { value: "cancellation", label: "Canceled before delivery" },
                  {
                    value: "failed_delivery",
                    label: "Confirmed undelivered recovery",
                  },
                  {
                    value: "seller_fault",
                    label: "Verified full-parcel seller-fault refund",
                  },
                  {
                    value: "required_remedy",
                    label: "Required by approved policy or law",
                  },
                ]}
              />
            )}
            {selected === "authorize" && reason === "required_remedy" && (
              <Field
                label="Approved policy / legal basis"
                value={policyReference}
                maxLength={200}
                onChange={(event) =>
                  change(setPolicyReference)(event.target.value)
                }
                disabled={busy}
              />
            )}
            {cod && selected === "authorize" && (
              <Select
                label="Verified customer payout channel"
                value={method}
                onChange={change(setMethod)}
                disabled={busy}
                options={[
                  { value: "bank", label: "Bank transfer" },
                  { value: "upi", label: "UPI" },
                ]}
              />
            )}
            {needsReference && (
              <Field
                label="Actual transfer / failure reference"
                value={reference}
                maxLength={100}
                onChange={(event) => change(setReference)(event.target.value)}
                disabled={busy}
              />
            )}
            <TextArea
              label="Eligibility / payment evidence"
              value={note}
              onChange={change(setNote)}
              maxLength={1000}
              disabled={busy}
            />
            <Check
              checked={confirmed}
              onChange={setConfirmed}
              disabled={busy}
              label={
                cod
                  ? "I verified collection, refund eligibility and the stated transfer evidence. This action does not transfer money."
                  : "I verified the refund basis. The existing payment worker handles execution and provider verification."
              }
            />
            <ConfirmButton
              label={
                selected === "reconcile"
                  ? "Reconcile refund"
                  : "Save refund action"
              }
              title="Confirm service-fee refund action"
              message="The server checks the saved parcel fee, collected balance and existing refunds. No merchandise refund or seller deduction is added."
              disabled={
                busy ||
                !confirmed ||
                note.trim().length < 10 ||
                (needsReference && reference.trim().length < 6) ||
                (selected === "authorize" &&
                  reason === "required_remedy" &&
                  policyReference.trim().length < 3)
              }
              onConfirm={async () => {
                setBusy(true);
                try {
                  await adminShippingApi.coverRefund(order.id, {
                    action: selected,
                    parcelId,
                    version: order.accounting?.financialRevision ?? 0,
                    clientKey: key.current,
                    note: note.trim(),
                    ...(selected === "authorize"
                      ? {
                          reason,
                          eligibilityVerified: true,
                          ...(policyReference
                            ? { policyReference: policyReference.trim() }
                            : {}),
                          ...(cod ? { method } : {}),
                        }
                      : {}),
                    ...(selected === "retry" ? { failureVerified: true } : {}),
                    ...(selected === "complete_cod"
                      ? {
                          reference: reference.trim(),
                          transferConfirmed: true,
                          beneficiaryVerified: true,
                        }
                      : {}),
                    ...(selected === "failed_cod"
                      ? { reference: reference.trim(), failureVerified: true }
                      : {}),
                  });
                  await refresh();
                } finally {
                  setBusy(false);
                }
              }}
            />
          </>
        )}
      </div>
    </Card>
  );
}
