import type {
  ProductShipping,
  ShippingMeasurements,
  Packaging,
} from "./logistics";
import type { ProductTypeRequest } from "../products/category-placement";

export type ProductModeration = {
  moderationStatus?: "pending" | "approved" | "rejected" | "legacy";
  approvedVersion?: number;
  submissionVersion?: number;
  submittedAt?: string | null;
  rejectionReason?: string;
  reviewedAt?: string | null;
  archivedAt?: string | null;
};
export type SellerProduct = ProductModeration & {
  liveInventory?: {
    stock: number;
    variantStock: { color: string; size: string; stock: number }[];
  };
  publicVersion?: SellerProduct | null;
  coverImage?: string | null;
  canDelete?: boolean;
  id: string;
  name: string;
  category: string;
  categoryId?: string | null;
  categoryPlacement?: "confirmed" | "needs-classification";
  productTypeRequest?: ProductTypeRequest | null;
  productTypeName?: string;
  customCategory: string;
  description: string;
  brand: string;
  sku: string;
  sizes: string[];
  images: string[];
  colors: ProductColor[];
  price: number;
  mrp: number;
  stock: number;
  exchangeReserved?: number;
  inventoryRevision?: number;
  variantStock?: { color: string; size: string; stock: number }[];
  active: boolean;
  shipping?: ProductShipping;
  codAvailable?: boolean;
};

export type ProductColor = { name: string; images: string[] };

export type SellerProductSummary = Pick<
  SellerProduct,
  | "id"
  | "name"
  | "category"
  | "categoryId"
  | "categoryPlacement"
  | "customCategory"
  | "brand"
  | "sku"
  | "price"
  | "mrp"
  | "stock"
  | "active"
  | "exchangeReserved"
  | "canDelete"
> &
  ProductModeration & { coverImage: string | null };

export type SellerProductInput = Omit<
  SellerProduct,
  | "id"
  | "sku"
  | "exchangeReserved"
  | "inventoryRevision"
  | "publicVersion"
  | "liveInventory"
  | "canDelete"
  | "shipping"
  | "productTypeName"
  | keyof ProductModeration
> & {
  sku: string;
  mainImageIndex?: number;
  expectedInventoryRevision?: number;
  creationKey?: string;
  expectedSubmissionVersion?: number;
  shippingMeasurements?: ShippingMeasurements;
  packaging?: Packaging;
  measurementSource?: "actual" | "suggested";
  expectedShippingRevision?: number;
};
