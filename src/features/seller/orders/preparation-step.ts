import type { SellerOrder } from "./orders-api";

// Shared by list navigation and the existing confirmation workflow.
export function preparationStep(status: SellerOrder["status"]) {
  return status === "placed"
    ? { label: "Accept Order", status: "preparing" as const }
    : status === "preparing"
      ? { label: "Mark Packed", status: "packed" as const }
      : status === "packed"
        ? { label: "Ready for Pickup", status: null }
        : null;
}
