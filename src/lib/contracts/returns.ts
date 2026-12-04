import { AddressInput } from "./order";
export type ReturnEligibility = {
  version: string;
  windowHours: number;
  legacy: boolean;
  items: {
    index: number;
    parcelId: string | null;
    deadline: string | null;
    deliveredAt: string | null;
    availableQuantity: number;
    eligible: boolean;
  }[];
};

export type ReturnStatus =
  | "reverse_booked"
  | "in_transit"
  | "delivered_to_seller"
  | "under_review"
  | "information_needed"
  | "pickup_pending"
  | "pickup_scheduled"
  | "pickup_failed"
  | "picked_up"
  | "inspection"
  | "inspection_disputed"
  | "refund_pending"
  | "exchange_pending"
  | "replacement_dispatched"
  | "rejected"
  | "cancelled"
  | "refund_completed"
  | "exchange_completed";
export type ReturnReason =
  | "damaged"
  | "wrong_item"
  | "not_as_described"
  | "size_fit"
  | "other";
export type RefundMethod = "upi" | "bank" | "cash";
export type RefundPayout =
  | { method: "upi"; upiId: string }
  | {
      method: "bank";
      accountHolder: string;
      accountNumber: string;
      ifsc: string;
    }
  | { method: "cash" };
export type Pickup = {
  mode: "pickup" | "dropoff";
  start: string;
  end: string;
  contact: string;
  reference: string;
  instructions: string;
};
export type ReturnItem = {
  index: number;
  productId: string;
  name: string;
  color: string;
  size: string;
  price: number;
  quantity: number;
  exchangeColor: string;
  exchangeSize: string;
};
export type ReturnEvent = {
  id: string;
  action: string;
  actor: "customer" | "admin" | "seller";
  at: string;
  note: string;
  photoIds: string[];
  status: ReturnStatus;
  address?: AddressInput;
  schedule?: Pickup;
  internalNote?: string;
  actorId?: string;
  reverseBooking?: ReverseShipment["booking"];
};
export type ReverseShipment = {
  bookingOverdue?: boolean;
  booking?: {
    awb: string;
    courier: string;
    bookedAt: string;
    recordedBy?: string;
    recordedAt?: string;
  };
  pickedUpAt?: string;
  inTransitAt?: string;
  deliveredAt?: string;
  deliveredQuantity?: number;
  expenses?: {
    kind: "reverse_shipping" | "failed_pickup" | "replacement_shipping";
    amountPaise: number;
    reference: string;
    at: string;
    actorId: string;
  }[];
};
export type ReturnCase = {
  sellerFaultVerified?: boolean;
  shippingCoverage?: "reserved" | "covered" | "released" | "seller_fault";
  inspection?: {
    outcome: "accepted" | "issue";
    receivedQuantity: number;
    note: string;
    at: string;
    items: { index: number; quantity: number }[];
  };
  refundRecovery?: {
    state: "pending" | "processing" | "failed" | "processed";
    attempt: number;
    updatedAt: string;
  };
  reverseVersion?: number;
  reverse?: ReverseShipment;
  id: string;
  orderId: string;
  requestId: string;
  status: ReturnStatus;
  preference: "refund" | "exchange";
  reason: ReturnReason;
  description: string;
  items: ReturnItem[];
  photoIds: string[];
  pickupAddress: AddressInput;
  proposedAddress?: AddressInput;
  addressChangeRequested?: boolean;
  refundMethod?: RefundMethod | "original";
  amount: number;
  reference?: string;
  pickup?: Pickup;
  replacement?: { reference: string; carrier: string; dispatchedAt: string };
  inventory?: {
    replacement?: "reserved" | "released" | "dispatched";
    inspectedAt?: string;
    restockItems: { index: number; quantity: number }[];
  };
  resumeStatus?: ReturnStatus;
  proofDueAt?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  history: ReturnEvent[];
  payoutSummary?: string;
  unread?: boolean;
};
export type ReturnSummary = Pick<
  ReturnCase,
  | "id"
  | "orderId"
  | "requestId"
  | "status"
  | "preference"
  | "createdAt"
  | "amount"
> & {
  bookingOverdue?: boolean;
  reason?: ReturnReason;
  quantity?: number;
  seller?: string;
  storeId?: string;
  customer: string;
  itemName?: string;
  itemNames?: string[];
  lastMessage?: string;
  unread?: boolean;
  updatedAt?: string;
};
export type ReturnRequest = {
  clientKey: string;
  preference: "refund" | "exchange";
  reason: ReturnReason;
  description: string;
  items: Pick<
    ReturnItem,
    "index" | "quantity" | "exchangeColor" | "exchangeSize"
  >[];
  photoIds: string[];
  pickupAddress: AddressInput;
  refundMethod?: RefundMethod | "original";
  payout?: RefundPayout;
};
type Versioned = { version: number; clientKey: string; note: string };
export type CustomerAction = Versioned &
  (
    | { action: "message"; photoIds: string[] }
    | { action: "payout"; payout: RefundPayout }
    | { action: "reply"; photoIds: string[]; pickupAddress?: AddressInput }
    | { action: "address"; pickupAddress: AddressInput }
    | { action: "reschedule"; pickupAddress?: AddressInput }
    | { action: "cancel" }
    | {
        action: "switch_refund";
        refundMethod: RefundMethod;
        payout: RefundPayout;
      }
    | { action: "switch_refund"; refundMethod: "original" }
  );
export type ReverseAdminAction =
  | {
      action: "book_reverse";
      manuallyBooked: true;
      awb: string;
      courier: string;
      bookedAt: string;
      internalNote?: string;
    }
  | { action: "in_transit"; occurredAt: string; internalNote?: string }
  | {
      action: "delivered_to_seller";
      occurredAt: string;
      quantity: number;
      internalNote?: string;
    }
  | {
      action: "reverse_expense";
      kind: "reverse_shipping" | "failed_pickup" | "replacement_shipping";
      amountPaise: number;
      reference: string;
      internalNote?: string;
    };
export type AdminAction = Versioned &
  (
    | ReverseAdminAction
    | { action: "verify_seller_fault" }
    | { action: "release_cover"; expensesResolved: true }
    | { action: "message"; photoIds: string[] }
    | { action: "ask_information"; dueAt: string }
    | {
        action:
          | "approve"
          | "reject"
          | "pickup_failed"
          | "picked_up"
          | "received"
          | "complete_exchange";
      }
    | { action: "schedule"; pickup: Pickup; acceptAddressChange: boolean }
    | {
        action: "inspection_pass";
        receivedQuantity: number;
        restockItems: { index: number; quantity: number }[];
      }
    | { action: "inspection_dispute"; photoIds: string[] }
    | {
        action: "refund_complete";
        amount: number;
        reference: string;
        method: RefundMethod;
        paymentVerified: true;
      }
    | {
        action: "dispatch_exchange";
        reference: string;
        carrier: string;
        stockConfirmed: true;
      }
  );
export const statusLabels: Record<ReturnStatus, string> = {
  reverse_booked: "Reverse booked",
  in_transit: "In transit to seller",
  delivered_to_seller: "Delivered to seller",
  under_review: "Under review",
  information_needed: "More information needed",
  pickup_pending: "Pickup pending",
  pickup_scheduled: "Collection scheduled",
  pickup_failed: "Pickup needs rescheduling",
  picked_up: "Picked up",
  inspection: "Item received · Inspection",
  inspection_disputed: "Inspection issue",
  refund_pending: "Refund pending",
  exchange_pending: "Replacement pending",
  replacement_dispatched: "Replacement dispatched",
  rejected: "Rejected",
  cancelled: "Cancelled",
  refund_completed: "Refund completed",
  exchange_completed: "Exchange completed",
};
export const reasonLabels: Record<ReturnReason, string> = {
  damaged: "Damaged or defective",
  wrong_item: "Wrong item received",
  not_as_described: "Not as described",
  size_fit: "Size or fit issue",
  other: "Other",
};
export const closedStatuses: ReturnStatus[] = [
  "rejected",
  "cancelled",
  "refund_completed",
  "exchange_completed",
];
export const editableAddressStatuses: ReturnStatus[] = [
  "under_review",
  "information_needed",
  "pickup_pending",
  "pickup_failed",
];
export const requestKey = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
