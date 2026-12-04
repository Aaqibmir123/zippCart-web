import { apiRequest } from "../../../lib/api/client";
import type {
  AdminAction,
  RefundPayout,
  ReturnCase,
  ReturnSummary,
} from "../../../lib/contracts/returns";
export const supportApi = {
  recoverRefund: (
    record: ReturnCase,
    action: "reconcile_refund" | "retry_refund",
    clientKey: string,
  ) =>
    apiRequest(
      `/returns/admin/orders/${record.orderId}/${record.id}/refund-recovery`,
      {
        body: { action, version: record.version, clientKey },
      },
    ),
  list: (
    status: string,
    page: number,
    preference = "all",
    q = "",
    signal?: AbortSignal,
  ) =>
    apiRequest<{
      cases: ReturnSummary[];
      nextPage: number | null;
      total: number;
    }>(
      `/returns/admin?${new URLSearchParams({ status, page: String(page), preference, q })}`,
      { method: "GET", signal },
    ),
  cases: (orderId: string, signal?: AbortSignal) =>
    apiRequest<{ cases: ReturnCase[] }>(`/returns/admin/orders/${orderId}`, {
      method: "GET",
      signal,
    }),
  read: (record: ReturnCase) =>
    apiRequest(`/returns/admin/orders/${record.orderId}/${record.id}/read`, {
      body: { version: record.version },
    }),
  action: (record: ReturnCase, body: AdminAction) =>
    apiRequest<{ case: ReturnCase }>(
      `/returns/admin/orders/${record.orderId}/${record.id}/actions`,
      { body },
    ),
  payout: (record: ReturnCase) =>
    apiRequest<{ payout: RefundPayout | null }>(
      `/returns/orders/${record.orderId}/${record.id}/payout`,
      { method: "GET" },
    ),
  upload: (orderId: string, data: string) =>
    apiRequest<{ id: string }>(`/returns/orders/${orderId}/photos`, {
      body: { data },
      timeoutMs: 30000,
    }),
  uploadBinary: (orderId: string, imageBody: Blob) =>
    apiRequest<{ id: string }>(`/returns/orders/${orderId}/photos/binary`, {
      imageBody,
      timeoutMs: 35000,
    }),
  photo: (orderId: string, id: string) =>
    apiRequest<{ data: string }>(`/returns/orders/${orderId}/photos/${id}`, {
      method: "GET",
    }),
};
