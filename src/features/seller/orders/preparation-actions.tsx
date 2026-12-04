"use client";
import { ConfirmButton } from "../../../components/confirm-button";
import { sellerOrderApi, type SellerOrder } from "./orders-api";
import { preparationStep } from "./preparation-step";

export function PreparationActions({
  order,
  disabled,
  refresh,
}: {
  order: SellerOrder;
  disabled: boolean;
  refresh: () => Promise<unknown>;
}) {
  if (order.status === "ready_for_dispatch" && !order.reviewerOrder) {
    const parcels = order.parcels ?? [
      { id: undefined, dispatchedAt: null, items: [] },
    ];
    const scheduledLater =
      !!order.expectedDispatchDate &&
      new Date(new Date(order.expectedDispatchDate).getTime() + 330 * 60000)
        .toISOString()
        .slice(0, 10) >
        new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-600">
          Confirm dispatch only after handing the packed parcel to the courier.
        </p>
        {parcels.map((parcel, index) => (
          <div key={parcel.id ?? "legacy"} className="space-y-2">
            {parcel.items?.length ? (
              <p className="text-sm text-slate-600">
                Parcel {index + 1}:{" "}
                {parcel.items
                  .map(
                    (item) =>
                      `${item.name}${item.color ? ` · ${item.color}` : ""}${item.size ? ` · ${item.size}` : ""} × ${item.quantity}`,
                  )
                  .join(", ")}
              </p>
            ) : null}
            {parcel.dispatchedAt ? (
              <p className="text-sm text-slate-600">
                Parcel {index + 1}: handed to courier
              </p>
            ) : (
              <ConfirmButton
                label={
                  parcels.length > 1
                    ? `Mark Parcel ${index + 1} as Dispatched`
                    : "Mark as Dispatched"
                }
                title="Confirm courier handover"
                message="Confirm this parcel has been handed to the courier. Other parcels remain unchanged. Admin manages delivery confirmation."
                disabled={
                  disabled || !!order.stockIssue?.open || scheduledLater
                }
                onConfirm={async () => {
                  await sellerOrderApi.dispatch(order.id, parcel.id);
                  await refresh().catch(() => undefined);
                }}
              />
            )}
          </div>
        ))}
      </div>
    );
  }
  const next = preparationStep(order.status);
  if (!next)
    return order.status === "ready_for_dispatch" ? (
      <p className="text-sm text-slate-600">
        Ready for pickup. Admin will coordinate collection.
      </p>
    ) : null;
  return (
    <ConfirmButton
      label={next.label}
      title={next.label}
      message={
        next.status === "preparing"
          ? "Accept this order and begin preparation."
          : next.status === "packed"
            ? "Confirm that all items are packed."
            : "Confirm that the packed items are ready for collection."
      }
      disabled={disabled || !!order.stockIssue?.open}
      onConfirm={async () => {
        if (next.status)
          await sellerOrderApi.setPreparationStatus(order.id, next.status);
        else await sellerOrderApi.readyForDispatch(order.id);
        await refresh();
      }}
    />
  );
}
