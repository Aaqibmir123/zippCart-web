import { apiRequest } from "../../../lib/api/client";
import { StoreSummary, StoreGstDetails } from "../../../lib/contracts/store";

export type RequestFilter = "pending" | "approved" | "rejected" | "all";
export type DocumentName =
  | "storeFrontPhoto"
  | "aadhaarCard"
  | "panCard"
  | "shopLicense";
export type RequestDetail = StoreSummary &
  StoreGstDetails & {
    documents: DocumentName[];
    ownerFullName: string;
    mobileNumber: string;
    fullAddress: string;
    payout:
      | { method: "upi"; upiId: string }
      | {
          method: "bank";
          accountHolder: string;
          accountNumber: string;
          ifsc: string;
        };
    termsVersion: string;
    termsAcceptedAt: string;
    reviewedAt: string | null;
    workspaceLoginPhone?: string;
    workspacePasswordSet?: boolean;
    reviewHistory?: { action: string; at: string; note?: string }[];
  };
export const adminStoreApi = {
  list: (status: RequestFilter, cursor?: string, signal?: AbortSignal) =>
    apiRequest<{ stores: StoreSummary[]; nextCursor: string | null }>(
      `/admin/stores?status=${status}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
      { method: "GET", signal },
    ),
  counts: (signal?: AbortSignal) =>
    apiRequest<{ counts: Record<RequestFilter, number> }>(
      "/admin/stores/counts",
      { method: "GET", signal },
    ),
  detail: (id: string) =>
    apiRequest<{ store: RequestDetail }>(`/admin/stores/${id}`, {
      method: "GET",
    }),
  document: (id: string, name: DocumentName) =>
    apiRequest<{ dataUrl: string }>(`/admin/stores/${id}/documents/${name}`, {
      method: "GET",
    }),
  review: (
    id: string,
    storeStatus: "approved" | "rejected",
    expectedStatus = "pending",
    expectedRevision = 0,
    note = "",
    temporaryPassword?: string,
  ) =>
    apiRequest<{ store: StoreSummary }>(`/admin/stores/${id}/status`, {
      method: "PATCH",
      body: {
        storeStatus,
        expectedStatus,
        expectedRevision,
        note,
        ...(temporaryPassword ? { temporaryPassword } : {}),
      },
    }),
  setActive: (
    id: string,
    isActive: boolean,
    expectedRevision: number,
    note = "",
  ) =>
    apiRequest<{ store: StoreSummary }>(`/admin/stores/${id}/active`, {
      method: "PATCH",
      body: { isActive, expectedRevision, note },
    }),
};
