import { apiRequest } from "../../../lib/api/client";
import type { ReviewPlacementInput } from "../../../lib/products/category-placement";
import type {
  ProductShipping,
  ShippingMeasurements,
  Packaging,
  DeliveryAvailability,
  SellerDeliveryEstimate,
} from "../../../lib/contracts/logistics";
import type {
  ProductModeration,
  SellerProduct,
} from "../../../lib/contracts/product";
export type ReviewFilter =
  | "pending"
  | "approved"
  | "rejected"
  | "legacy"
  | "all";
export type ReviewSummary = ProductModeration & {
  id: string;
  name: string;
  category: string;
  customCategory: string;
  price: number;
  mrp: number;
  coverImage: string | null;
  storeId: string;
  storeName: string;
  active: boolean;
  shippingReady?: boolean;
};
export type ProductReview = ReviewSummary & {
  shipping?: ProductShipping;
  pickupPin?: string | null;
  live: SellerProduct | null;
  submitted: SellerProduct;
  inventoryChanged: boolean;
  reviewedBy: string | null;
};
export const productReviewApi = {
  shippingAvailability: (signal?: AbortSignal) =>
    apiRequest<DeliveryAvailability>("/admin/product-shipping/availability", {
      method: "GET",
      signal,
    }),
  deliveryEstimate: (
    id: string,
    input: {
      destinationPin: string;
      paymentMode: "prepaid" | "cod";
      expectedShippingRevision: number;
    },
    signal?: AbortSignal,
  ) =>
    apiRequest<SellerDeliveryEstimate>(
      `/admin/products/${id}/shipping-preview`,
      { method: "POST", body: input, signal },
    ),
  saveShipping: (
    id: string,
    input: ShippingMeasurements & {
      expectedRevision: number;
      packaging?: Packaging;
      verify?: boolean;
    },
  ) =>
    apiRequest<{ shipping: ProductShipping }>(
      `/admin/products/${id}/shipping`,
      { method: "PATCH", body: input },
    ),
  list: (
    status: ReviewFilter,
    search: string,
    storeId: string,
    page: number,
    signal?: AbortSignal,
  ) => {
    const params = new URLSearchParams({
      status,
      search,
      page: String(page),
      ...(storeId ? { storeId } : {}),
    });
    return apiRequest<{ products: ReviewSummary[]; nextPage: number | null }>(
      `/admin/products?${params}`,
      { method: "GET", signal },
    );
  },
  detail: (id: string) =>
    apiRequest<{ product: ProductReview }>(`/admin/products/${id}`, {
      method: "GET",
    }),
  review: (
    id: string,
    submissionVersion: number,
    decision: "approved" | "rejected",
    reason: string,
    placement?: ReviewPlacementInput,
  ) =>
    apiRequest(`/admin/products/${id}/review`, {
      body: {
        submissionVersion,
        decision,
        reason,
        ...(placement ? { placement } : {}),
      },
    }),
};
