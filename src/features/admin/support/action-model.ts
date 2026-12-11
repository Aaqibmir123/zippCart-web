import {
  AdminAction,
  ReturnCase,
  ReverseAdminAction,
  closedStatuses,
} from "../../../lib/contracts/returns";

export type AdminActionName = Exclude<
  AdminAction["action"],
  | "message"
  | "verify_seller_fault"
  | "release_cover"
  | ReverseAdminAction["action"]
>;
export function actionsFor(
  record: ReturnCase,
): { value: AdminActionName; label: string }[] {
  const actions: { value: AdminActionName; label: string }[] = [];
  const add = (value: AdminActionName, label: string) =>
    actions.push({ value, label });
  if (record.status === "under_review") {
    add("approve", "Approve");
    add("reject", "Reject");
  }
  if (
    [
      ...(record.reverseVersion ? ["reverse_booked"] : ["pickup_pending"]),
      "pickup_failed",
      "pickup_scheduled",
    ].includes(record.status) &&
    !record.reverseVersion
  )
    add("schedule", "Schedule collection");
  if (record.status === "pickup_scheduled" && !record.reverseVersion) {
    add("picked_up", "Confirm collected");
    add("pickup_failed", "Pickup failed");
  }
  if (record.status === "picked_up" && !record.reverseVersion)
    add("received", "Confirm received");
  if (record.status === "delivered_to_seller")
    add("received", "Queue seller inspection");
  if (["inspection", "inspection_disputed"].includes(record.status)) {
    add("inspection_pass", "Accept inspection");
    add("inspection_dispute", "Record inspection issue");
    if (record.status === "inspection_disputed")
      add("reject", "Close with reason");
  }
  if (record.status === "exchange_pending")
    add("dispatch_exchange", "Dispatch replacement");
  if (record.status === "replacement_dispatched")
    add("complete_exchange", "Confirm replacement delivered");
  if (record.status === "refund_pending" && record.refundMethod !== "original")
    add("refund_complete", "Record completed refund");
  if (
    record.status === "information_needed" &&
    ["under_review", "inspection_disputed"].includes(record.resumeStatus!)
  )
    add("reject", "Reject");
  if (
    [
      "under_review",
      "information_needed",
      "pickup_pending",
      "inspection_disputed",
      "exchange_pending",
      "refund_pending",
    ].includes(record.status) &&
    !(record.status === "refund_pending" && record.refundMethod === "original")
  )
    add("ask_information", "Ask for information");
  return actions;
}

export type ShipmentActionName =
  | ReverseAdminAction["action"]
  | "schedule"
  | "picked_up"
  | "pickup_failed"
  | "message";
export function shipmentActionsFor(record: ReturnCase) {
  const options: {
    value: ShipmentActionName;
    label: string;
    message: string;
  }[] = [];
  if (closedStatuses.includes(record.status)) return options;
  const add = (value: ShipmentActionName, label: string, message: string) =>
    options.push({ value, label, message });
  if (
    !record.reverse?.booking &&
    ["pickup_pending", "pickup_failed"].includes(record.status)
  )
    add(
      "book_reverse",
      "Link Rehbar shipment",
      "Your return shipment is booked. We will update you when pickup is arranged.",
    );
  if (record.reverseVersion && record.reverse?.booking) {
    if (
      ["reverse_booked", "pickup_failed", "pickup_scheduled"].includes(
        record.status,
      )
    ) {
      add(
        "schedule",
        "Pickup scheduled",
        "Your return pickup is scheduled. We will update you when the parcel is collected.",
      );
      if (!record.proposedAddress && !record.addressChangeRequested)
        add("picked_up", "Picked up", "Your return parcel has been picked up.");
      if (
        record.status !== "pickup_failed" &&
        !record.proposedAddress &&
        !record.addressChangeRequested
      )
        add(
          "pickup_failed",
          "Pickup failed",
          "The return pickup was unsuccessful. We are arranging the next update.",
        );
    }
    if (record.status === "picked_up")
      add(
        "in_transit",
        "In transit to seller",
        "Your return parcel is on its way to the seller.",
      );
    if (record.status === "in_transit")
      add(
        "delivered_to_seller",
        "Delivered to seller",
        "Your return parcel has reached the seller. Inspection is next.",
      );
    if (record.status === "pickup_failed")
      add(
        "book_reverse",
        "Update Rehbar tracking",
        "Updated tracking has been recorded for your return shipment.",
      );
  }
  if (record.reverseVersion || options.length)
    add("message", "Other update / delay", "");
  return options;
}
export function localDate(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")} ${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(2, "0")}`;
}
export function isoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::[0-5]\d(?:\.\d{1,3})?)?$/.test(value))
    throw new Error("Use YYYY-MM-DD HH:mm for date and time.");
  const date = new Date(value.replace(" ", "T"));
  if (Number.isNaN(date.getTime()) || localDate(date) !== value.slice(0, 16))
    throw new Error("Enter a valid date and time.");
  return date.toISOString();
}

export function inspectionItems(
  record: ReturnCase,
  quantities: Record<number, string>,
) {
  return record.items.map((item) => {
    const value = quantities[item.index]?.trim() ?? "";
    if (!/^\d+$/.test(value) || Number(value) > item.quantity)
      throw new Error(
        `Enter a sellable quantity from 0 to ${item.quantity} for ${item.name}. Use 0 for damaged or wrong items.`,
      );
    return { index: item.index, quantity: Number(value) };
  });
}
