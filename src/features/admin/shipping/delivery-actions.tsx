"use client";
import { useRef, useState } from "react";
import { ConfirmButton } from "../../../components/confirm-button";
import { Notice, Field } from "../../../components/ui";
import { adminShippingApi, type AdminOrderDetail } from "./shipping-api";

export function ParcelDeliveryActions({
  id,
  seller,
  disabled,
  refresh,
}: {
  id: string;
  seller: AdminOrderDetail["sellers"][number];
  disabled: boolean;
  refresh: () => Promise<unknown>;
}) {
  return seller.returnParcels?.map((parcel) => (
    <div
      key={parcel.id}
      className="mt-4 rounded-xl border border-slate-200 p-3"
    >
      <p className="text-sm font-semibold">
        Parcel {parcel.id} · {parcel.status.replaceAll("_", " ")}
      </p>
      {parcel.items.map((line) => (
        <p key={line.index} className="mt-1 text-xs text-slate-500">
          {seller.items.find((item) => item.index === line.index)?.name ??
            "Item"}
          :{" "}
          {line.deadline
            ? `Return by ${new Date(line.deadline).toLocaleString("en-IN")}`
            : "Awaiting confirmed delivery"}
        </p>
      ))}
      <DeliveryActions
        key={`${parcel.id}:${parcel.status}`}
        id={id}
        storeId={seller.storeId}
        storeName={seller.storeName}
        status={parcel.status}
        parcelId={parcel.id}
        disabled={disabled}
        refresh={refresh}
      />
    </div>
  ));
}

export function DeliveryActions({
  id,
  storeId,
  storeName,
  status,
  disabled,
  refresh,
  parcelId,
}: {
  id: string;
  storeId: string;
  storeName: string;
  status: string;
  disabled: boolean;
  refresh: () => Promise<unknown>;
  parcelId?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [physicalAt, setPhysicalAt] = useState("");
  const lock = useRef(false);
  async function update(next: "out_for_delivery" | "delivered") {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await adminShippingApi.advance(
        id,
        storeId,
        next,
        ...(parcelId
          ? ([
              parcelId,
              next === "delivered"
                ? new Date(physicalAt).toISOString()
                : undefined,
            ] as [string, string | undefined])
          : []),
      );
      setSaved(true);
      // A failed refresh must not report an already persisted delivery as failed.
      await refresh().catch(() => undefined);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!["dispatched", "out_for_delivery"].includes(status)) return null;
  return (
    <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
      <p className="text-sm text-slate-500">
        Manual delivery updates · {storeName}
        {parcelId ? ` · Parcel ${parcelId}` : ""}
      </p>
      {parcelId && (
        <Field
          label="Confirmed physical delivery date & time"
          type="datetime-local"
          value={physicalAt}
          onChange={(event) => setPhysicalAt(event.target.value)}
          disabled={disabled || busy || saved}
        />
      )}
      {saved && (
        <Notice>
          Shipment updated. Refresh the order to see the latest status.
        </Notice>
      )}
      <div className="flex flex-wrap gap-3">
        {status === "dispatched" && (
          <ConfirmButton
            label="Out for delivery"
            title="Update this shipment?"
            message={`Confirm that ${storeName}'s shipment is out for delivery. This does not confirm delivery.`}
            disabled={disabled || busy || saved}
            onConfirm={() => update("out_for_delivery")}
          />
        )}
        <ConfirmButton
          label="Mark Delivered"
          title="Confirm shipment delivered"
          message={
            parcelId
              ? `Confirm physical delivery of this parcel at the entered date and time. Its 5-day return window starts then. This does not record payment collection.`
              : `Confirm physical delivery of every item in ${storeName}'s shipment. This earlier order retains its 24-hour window after all shipments are delivered. This does not record payment collection.`
          }
          disabled={
            disabled ||
            busy ||
            saved ||
            (!!parcelId &&
              (!physicalAt ||
                !Number.isFinite(+new Date(physicalAt)) ||
                +new Date(physicalAt) > Date.now()))
          }
          onConfirm={() => update("delivered")}
        />
      </div>
    </div>
  );
}
