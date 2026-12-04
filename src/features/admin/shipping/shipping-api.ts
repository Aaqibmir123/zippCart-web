import { apiRequest } from "../../../lib/api/client";
import { RtoAdminAction, RtoRecord, rtoApi } from "../../../lib/api/rto-api";

export type ReadyOrder =
  import("../../../lib/contracts/fulfillment").FulfillmentProgress & {
    reviewerOrder?: boolean;
    rto?: RtoRecord | null;
    publicReference: string;
    refundStatus?: string | null;
    returnRequestedAt?: string | null;
    returnRequestId?: string | null;
    returnPreference?: string | null;
    returnReason?: string | null;
    returnDescription?: string | null;
    returnReviewNote?: string | null;
    returnReviewedAt?: string | null;
    returnCompletedAt?: string | null;
    returnReference?: string | null;
    returnCases?: {
      id: string;
      status: string;
      preference: string;
      reason?: string;
      amount?: number;
      refundMethod?: string;
      reference?: string;
      createdAt?: string;
      updatedAt?: string;
      history: {
        action?: string;
        actor?: string;
        at?: string;
        status?: string;
      }[];
    }[];
    cancellation?:
      | import("../../../lib/contracts/order").OrderCancellation
      | null;
    operations: import("../../../lib/contracts/operations").Operations;
    settlements: (import("../../../lib/earnings/settlement-model").Settlement & {
      storeId: string;
    })[];
    receivedAt: string | null;
    id: string;
    status: string;
    createdAt: string;
    itemCount: number;
    total: number;
    paymentMethod: string;
    label: ShippingLabel | null;
    customerName?: string;
    storeNames?: string[];
    shipments?: { storeId: string; status: string }[];
  };
export type ShippingItem = {
  index?: number;
  name: string;
  color?: string;
  size?: string;
  quantity: number;
  price: number;
  productId: string;
};
export type ShippingAddress = {
  name: string;
  phone: string;
  line1: string;
  locality: string;
  district?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
};
export type AdminOrderDetail = ReadyOrder & {
  returnEligibility?: import("../../../lib/contracts/returns").ReturnEligibility;
  accounting?: {
    financialRevision?: number;
    refundAudit?: {
      key: string;
      authorizedBy: string | null;
      policyReason: string | null;
      policyReference: string | null;
      evidence: string | null;
      lastAction: string | null;
      lastActorId: string | null;
    }[];
    statement?: {
      kind: "order_statement";
      taxInvoice: false;
      paidReceipt: false;
      parcelCollections?: {
        parcelId: string;
        amountPaise: number;
        serviceCollectedPaise: number;
        reference: string;
        at: string;
      }[];
      collectedPaise: number | null;
      amountDuePaise: number | null;
      recordedRefundedPaise: number;
      refundHistoryComplete: boolean;
      transactions: {
        key: string;
        reason: string;
        channel: string;
        amountPaise: number;
        state: string;
        reference: string | null;
        authorizedAt: string;
        updatedAt: string;
        completedAt: string | null;
        supersededAt: string | null;
      }[];
    };
    shippingCoverPaise?: number;
    shippingCover?: {
      totalPaise: number;
      parcels: {
        parcelId: string;
        feePaise: number;
        state: string;
        deadline: string | null;
        caseId: string | null;
        refundEligibility: string;
        refundStatus?: string;
        refundReference?: string | null;
      }[];
    };
    collection?: {
      verified: boolean;
      actualCollectedPaise: number | null;
      reference: string | null;
      at: string | null;
    };
    claimShipping?: {
      caseId: string;
      parcelId: string | null;
      storeId: string;
      shippingCoverage: string;
      sellerFaultVerified: boolean;
      reverseExpensePaise: number | null;
      replacementExpensePaise: number | null;
      failedPickupExpensePaise: number | null;
      refundAmountPaise: number | null;
      refundStatus: string;
      refundReference: string | null;
      expenses: {
        kind: string;
        amountPaise: number;
        reference: string;
        at: string;
      }[];
    }[];
    sellerSubtotalPaise: number;
    markupSubtotalPaise: number;
    shippingPaise: number;
    codFeePaise: number;
    customerTotalPaise: number;
    actualShippingCostPaise: number | null;
    actualCodCostPaise: number | null;
    reconciliationRequired: boolean;
    quotedShipping?: {
      policyRevision: string;
      expiresAt: string;
      rateTerms?: { shippingGstInclusive: true };
      parcels: {
        id: string;
        storeId: string;
        courier: string;
        rateId: string;
        estimated?: boolean;
        origin?: string | null;
        destination?: string | null;
        items?: {
          productId: string;
          quantity: number;
          color: string;
          size: string;
        }[];
        measurements: {
          weightGrams: number;
          lengthCm: number;
          widthCm: number;
          heightCm: number;
        };
        chargeableKg: number;
        merchandisePaise: number;
        shippingPaise: number;
        codFeePaise: number;
        codCollectPaise: number;
        providerCodFeePaise?: number | null;
      }[];
    };
    sellers: {
      storeId: string;
      sellerSubtotalPaise: number;
      markupSubtotalPaise: number;
      commissionPaise: number;
      sellerPayoutPaise: number;
      shipping?: {
        customerShippingPaise: number;
        customerCodFeePaise: number;
        quotedProviderCodFeePaise: number | null;
        originalCodCollectPaise: number;
      };
    }[];
    refunds: {
      caseId: string | null;
      storeId: string | null;
      status: string;
      sellerRefundPaise: number;
      markupRefundPaise: number;
      shippingRefundPaise: number;
      codRefundPaise?: number;
      customerRefundPaise: number;
    }[];
  } | null;
  shippingAddress: ShippingAddress;
  billingAddress?: ShippingAddress;
  subtotal: number;
  delivery: number;
  paymentStatus: string;
  location?: import("../../../lib/contracts/location").OrderLocation;
  expectedDispatchDate?: string;
  deliveryEta?: string;
  dispatchDelayReason?: string;
  sellers: {
    operations: import("../../../lib/contracts/operations").Operations;
    storeId: string;
    storeName: string;
    ownerName: string | null;
    phone: string | null;
    address: string | null;
    status: string;
    stockIssueOpen?: boolean;
    returnParcels?: {
      id: string;
      status: string;
      deliveredAt: string | null;
      items: import("../../../lib/contracts/returns").ReturnEligibility["items"];
    }[];
    items: ShippingItem[];
  }[];
};
export type ShippingLabel = {
  manifestOnly?: boolean;
  parcels?: {
    id: string;
    storeId: string;
    courier: string;
    codCollectPaise: number;
  }[];
  reference: string;
  generatedAt: string;
  orderId: string;
  orderDate: string;
  customer: { name: string; phone: string; address: string };
  itemCount: number;
  packages: number;
  payment: string;
  collectAmount: number;
  qrValue: string;
  items?: Pick<ShippingItem, "name" | "color" | "size" | "quantity">[];
};

export type AdminOrdersPage = {
  orders: ReadyOrder[];
  total?: number;
  nextPage: number | null;
  ambiguous?: boolean;
  customer?: { name: string; phoneMasked: string } | null;
};

export const adminShippingApi = {
  coverRefund: (id: string, body: Record<string, unknown>) =>
    apiRequest(`/admin/shipping/${id}/cover-refund`, { body }),
  rto: rtoApi.adminList,
  rtoAction: (id: string, action: RtoAdminAction) =>
    rtoApi.adminAction(id, action),
  all: (
    page = 1,
    queue: import("../overview/analytics-api").OrderQueue = "all",
    dates: { from?: string; to?: string; signal?: AbortSignal } = {},
  ) => {
    const params = new URLSearchParams({ page: String(page), queue });
    if (dates.from) params.set("from", dates.from);
    if (dates.to) params.set("to", dates.to);
    return apiRequest<AdminOrdersPage>(`/admin/shipping/orders?${params}`, {
      method: "GET",
      signal: dates.signal,
    });
  },
  search: (input: {
    mode: "reference" | "phone";
    query: string;
    page: number;
    queue: string;
    from?: string;
    to?: string;
    signal?: AbortSignal;
  }) => {
    const params = new URLSearchParams({
      mode: input.mode,
      query: input.query,
      page: String(input.page),
      queue: input.queue,
    });
    if (input.from) params.set("from", input.from);
    if (input.to) params.set("to", input.to);
    return apiRequest<AdminOrdersPage>(
      `/admin/shipping/orders/search?${params}`,
      { method: "GET", signal: input.signal },
    );
  },
  detail: (id: string, signal?: AbortSignal) =>
    apiRequest<{ order: AdminOrderDetail }>(`/admin/shipping/${id}`, {
      method: "GET",
      signal,
    }),
  transit: (page = 1, signal?: AbortSignal) =>
    apiRequest<{ orders: ReadyOrder[]; nextPage: number | null }>(
      `/admin/shipping/in-transit?page=${page}`,
      { method: "GET", signal },
    ),
  attention: (page = 1, signal?: AbortSignal) =>
    apiRequest<{ orders: AttentionOrder[]; nextPage: number | null }>(
      `/admin/shipping/attention?page=${page}`,
      { method: "GET", signal },
    ),
  resolve: (id: string, storeId: string, note: string) =>
    apiRequest(`/admin/shipping/${id}/resolve-issue`, {
      body: { storeId, note },
    }),
  settings: () =>
    apiRequest<{ settings: DispatchSettings }>("/admin/settings/dispatch", {
      method: "GET",
    }),
  updateSettings: (settings: DispatchSettings) =>
    apiRequest("/admin/settings/dispatch", { method: "PATCH", body: settings }),
  ready: (page = 1) =>
    apiRequest<{
      orders: ReadyOrder[];
      total: number;
      nextPage: number | null;
    }>(`/admin/shipping/ready?page=${page}`, { method: "GET" }),
  generateLabel: (id: string) =>
    apiRequest<{ label: ShippingLabel }>(`/admin/shipping/${id}/label`, {
      method: "POST",
    }),
  getLabel: (id: string) =>
    apiRequest<{ label: ShippingLabel }>(`/admin/shipping/${id}/label`, {
      method: "GET",
    }),
  advance: (
    id: string,
    storeId: string,
    status: "out_for_delivery" | "delivered",
    parcelId?: string,
    deliveredAt?: string,
  ) =>
    apiRequest<{ order: ReadyOrder }>(`/admin/shipping/${id}/status`, {
      method: "PATCH",
      body: {
        storeId,
        status,
        ...(parcelId ? { parcelId } : {}),
        ...(deliveredAt ? { deliveredAt } : {}),
      },
    }),
  dispatch: (id: string) =>
    apiRequest<{ order: ReadyOrder }>(`/admin/shipping/${id}/dispatch`, {
      method: "POST",
    }),
};
export type AttentionOrder = ReadyOrder & {
  reasons: string[];
  issues: { storeId: string; note: string }[];
};
export type DispatchSettings = {
  cutoffMinutes: number;
  weeklyOffDays: number[];
  holidays: string[];
  sameDayEnabled: boolean;
  defaultEtaDays: number;
  lowStockThreshold: number;
};
