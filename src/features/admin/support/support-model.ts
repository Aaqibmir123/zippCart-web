import { ReturnCase, ReturnEvent } from "../../../lib/contracts/returns";

export const isChatMessage = (event: ReturnEvent) =>
  [
    "message",
    "reply",
    "submitted",
    "ask_information",
    "reject",
    "inspection_dispute",
  ].includes(event.action);

export function nextStepFor(record: ReturnCase, admin = false) {
  if (
    record.reverseVersion &&
    record.status === "pickup_scheduled" &&
    !record.pickup
  )
    return admin
      ? "Record the collection result shown in Rehbar, or send a customer update."
      : "Your return pickup is scheduled. Support will share collection details here.";
  if (record.reverseVersion && record.status === "inspection")
    return record.inspection
      ? "Review the seller report and confirm the final outcome and sellable quantities."
      : "Seller inspection is pending. Admin can review the physical evidence and record the final outcome.";
  if (record.reverseVersion && record.status === "picked_up")
    return "Collected from the customer. Awaiting the next manual courier update for delivery directly to the seller.";
  if (record.reverseVersion && record.status === "pickup_pending")
    return admin
      ? "Book the shipment in Rehbar, then use Link Rehbar shipment below to save its AWB and courier."
      : "Your return is approved. Support is arranging pickup.";
  const reverseSteps: Partial<Record<ReturnCase["status"], string>> = {
    reverse_booked: admin
      ? "Tracking is saved. Select the current pickup status shown in Rehbar and save the update."
      : "The reverse shipment is booked. Pickup scheduling is next.",
    in_transit:
      "The return is in transit directly to the seller. Admin updates its status from Rehbar.",
    delivered_to_seller:
      "Delivery to the seller is recorded. Quality inspection has not started.",
  };
  if (reverseSteps[record.status]) return reverseSteps[record.status];
  const steps = admin
    ? {
        under_review:
          "Review the request, then approve, reject, or ask for information.",
        information_needed:
          "Waiting for the customer to provide the requested information.",
        pickup_pending: record.addressChangeRequested
          ? "Confirm the requested address, then schedule collection."
          : "Schedule collection with the customer.",
        pickup_scheduled:
          "After the collection window, confirm pickup or record a failed attempt.",
        pickup_failed: "Arrange another collection window.",
        picked_up: "Confirm physical receipt before starting inspection.",
        inspection:
          "Record the actual inspection result and sellable quantities.",
        inspection_disputed:
          "Review the evidence, then resolve the issue or request more information.",
        refund_pending:
          record.refundMethod === "original"
            ? "Wait for the payment provider to confirm the original-payment refund; do not record manual completion."
            : "Verify the actual refund and receipt, then record its completion.",
        exchange_pending:
          "Confirm replacement stock and dispatch the replacement.",
        replacement_dispatched:
          "Wait for delivery confirmation, then record completion.",
        rejected: "No further action. The case is closed.",
        cancelled: "No further action. The case is closed.",
        refund_completed:
          "No further action. The refund is recorded as complete.",
        exchange_completed:
          "No further action. The exchange is recorded as complete.",
      }
    : {
        under_review:
          "Support is reviewing your request. Updates appear here and in Messages.",
        information_needed:
          "Action needed: reply to Support in Messages before the requested deadline.",
        pickup_pending: record.addressChangeRequested
          ? "Support must confirm your requested change and schedule collection."
          : "Your return is approved. Support will schedule collection.",
        pickup_scheduled:
          "Collection is scheduled. Be ready during the window in Details; Support records the collection result.",
        pickup_failed:
          "The collection attempt failed. Support needs to arrange another window.",
        picked_up:
          "Your parcel was collected. Support must confirm receipt before inspection.",
        inspection:
          "Your parcel is received for inspection. Support will record the outcome here.",
        inspection_disputed:
          "Action needed: review the issue and reply to Support in Messages.",
        refund_pending:
          record.refundMethod === "original"
            ? "Your original-payment refund is being handled by the payment provider. This case updates when the provider confirms it."
            : "Your refund is pending. Support will record it once the actual payment is completed.",
        exchange_pending:
          "Inspection is accepted. Support will confirm and dispatch your replacement.",
        replacement_dispatched:
          "Your replacement is dispatched. Check tracking in Details; Support confirms delivery after it is received.",
        rejected:
          "Your request was declined. The reason is in the conversation.",
        cancelled:
          "Your request was cancelled. You can still view this conversation.",
        refund_completed:
          "Your refund is complete. The recorded reference is in Details.",
        exchange_completed:
          "Your exchange is complete. You can still view this conversation.",
      };
  return steps[record.status as keyof typeof steps];
}

export const eventLabels: Record<string, string> = {
  book_reverse: "Reverse shipment booked",
  in_transit: "In transit to seller",
  delivered_to_seller: "Delivered to seller",
  reverse_expense: "Internal expense recorded",
  submitted: "Request submitted",
  ask_information: "More information requested",
  approve: "Return approved",
  reject: "Request declined",
  schedule: "Collection arranged",
  pickup_failed: "Collection unsuccessful",
  picked_up: "Item collected",
  received: "Item received",
  inspection_pass: "Inspection completed",
  seller_inspection: "Seller inspection submitted",
  refund_failed: "Refund needs attention",
  retry_refund: "Refund recovery authorized",
  inspection_dispute: "Inspection issue raised",
  refund_complete: "Refund completed",
  gateway_refund: "Original payment refund confirmed",
  dispatch_exchange: "Replacement dispatched",
  complete_exchange: "Exchange completed",
  payout: "Refund details updated",
  address: "Address change requested",
  reschedule: "Rescheduling requested",
  cancel: "Request cancelled",
  switch_refund: "Changed to refund",
};

export function pendingAdminAction(status: ReturnCase["status"]) {
  const actions: Partial<Record<ReturnCase["status"], string>> = {
    under_review: "Review and approve or decline",
    pickup_pending: "Arrange return collection",
    reverse_booked: "Schedule pickup",
    pickup_failed: "Reschedule pickup",
    picked_up: "Record courier update",
    delivered_to_seller: "Queue quality inspection",
    inspection_disputed: "Review inspection evidence",
    exchange_pending: "Arrange replacement",
    replacement_dispatched: "Confirm replacement delivery",
  };
  return actions[status];
}
