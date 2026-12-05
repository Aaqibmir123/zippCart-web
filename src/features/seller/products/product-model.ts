import type {
  ProductColor,
  SellerProduct,
  SellerProductInput,
} from "../../../lib/contracts/product";
import {
  placementError,
  type CategoryPlacement,
  type ProductTypeRequest,
  normalizeProductTypeName,
} from "../../../lib/products/category-placement";
import {
  categoryPath,
  type CatalogCategory,
} from "../../../lib/products/category-taxonomy";
import { packagingSuggestion } from "../../../lib/contracts/logistics";
import {
  buildShipping,
  type SellerShippingDraft,
} from "./product-shipping-model";

export { productCategories } from "../../../lib/products/category-placement";
export const sizeModes = [
  "none",
  "adult",
  "kids",
  "footwear-uk",
  "footwear-eu",
  "custom",
] as const;
export type SizeMode = (typeof sizeModes)[number];
export type ProductFields = {
  name: string;
  category: string;
  categoryId: string;
  categoryPlacement?: CategoryPlacement;
  productTypeRequest?: ProductTypeRequest | null;
  customCategory: string;
  description: string;
  price: string;
  mrp: string;
  stock: string;
  brand: string;
  sku: string;
};
export type ProductDraft = {
  fields: ProductFields;
  sizes: string[];
  images: string[];
  mainImage?: string;
  colors: ProductColor[];
  quantities: Record<string, string>;
  active: boolean;
  creationKey: string;
  shipping?: SellerShippingDraft;
};
export const variantKey = (color: string, size: string) =>
  JSON.stringify([color, size]);
export function variantRows(colors: ProductColor[], sizes: string[]) {
  return (
    colors.length ? colors.map((color) => color.name.trim()) : [""]
  ).flatMap((color) =>
    (sizes.length ? sizes : [""]).map((size) => ({
      color,
      size,
      key: variantKey(color, size),
    })),
  );
}
export function sizeGroups(
  mode: SizeMode,
): { label: string; values: string[] }[] {
  if (mode === "adult")
    return [
      {
        label: "Letter sizes",
        values: ["XS", "S", "M", "L", "XL", "2XL", "3XL"],
      },
      {
        label: "Numeric sizes",
        values: Array.from({ length: 9 }, (_, index) => String(28 + index * 2)),
      },
    ];
  if (mode === "kids")
    return [
      {
        label: "Age-based sizes",
        values: [
          "0-3 months",
          "3-6 months",
          "6-12 months",
          "1-2 years",
          "2-3 years",
          "3-4 years",
          "4-5 years",
          "5-6 years",
          "6-7 years",
          "7-8 years",
          "8-9 years",
          "9-10 years",
          "10-11 years",
          "11-12 years",
          "12-13 years",
          "13-14 years",
        ],
      },
      {
        label: "Numeric sizes",
        values: Array.from({ length: 15 }, (_, index) => String(index + 2)),
      },
    ];
  if (mode === "footwear-uk")
    return [
      {
        label: "UK/India footwear size",
        values: Array.from({ length: 13 }, (_, index) => String(index + 1)),
      },
    ];
  if (mode === "footwear-eu")
    return [
      {
        label: "EU footwear size",
        values: Array.from({ length: 13 }, (_, index) => String(index + 35)),
      },
    ];
  return [];
}
export function initialFields(product?: SellerProduct): ProductFields {
  return {
    name: product?.name ?? "",
    category: product?.category ?? "",
    categoryId: product?.categoryId ?? "",
    categoryPlacement:
      (product?.productTypeRequest
        ? "confirmed"
        : product?.categoryPlacement) ??
      (product && !product.categoryId ? "needs-classification" : "confirmed"),
    productTypeRequest: product?.productTypeRequest ?? null,
    customCategory: product?.customCategory ?? "",
    description: product?.description ?? "",
    price: product?.price.toString() ?? "",
    mrp: product?.mrp.toString() ?? "",
    stock: product?.stock.toString() ?? "",
    brand: product?.brand ?? "",
    sku: product?.sku ?? "",
  };
}
export class ProductValidationError extends Error {
  constructor(
    message: string,
    public fields: string[],
  ) {
    super(message);
  }
}
export function buildProduct(
  draft: ProductDraft,
  product?: SellerProduct,
  categories: CatalogCategory[] = [],
): SellerProductInput {
  const { fields, sizes, images, active } = draft;
  const categoryId =
    fields.categoryId ??
    (fields.category === product?.category ? (product?.categoryId ?? "") : "");
  if (
    fields.name.trim().length < 2 ||
    !fields.category ||
    !fields.description.trim()
  )
    throw new ProductValidationError(
      "Add a product name, category and description.",
      [
        fields.name.trim().length < 2 ? "name" : "",
        !fields.category ? "category" : "",
        !fields.description.trim() ? "description" : "",
      ].filter(Boolean),
    );
  if (
    fields.category === "Other" &&
    !categoryId &&
    !fields.productTypeRequest &&
    !fields.customCategory.trim()
  )
    throw new ProductValidationError("Enter a product category.", [
      "customCategory",
    ]);
  if (categoryId && !/^[a-fA-F0-9]{24}$/.test(categoryId))
    throw new ProductValidationError("Choose a valid product subcategory.", [
      "categoryId",
    ]);
  if (fields.categoryPlacement || fields.productTypeRequest) {
    const invalid = placementError(
      categories,
      fields.category,
      categoryId || null,
      fields.categoryPlacement ?? "confirmed",
      fields.productTypeRequest,
    );
    if (invalid) throw new ProductValidationError(invalid, ["categoryId"]);
  }
  if (fields.sku.trim() && !/^[A-Za-z0-9_-]+$/.test(fields.sku.trim()))
    throw new ProductValidationError(
      "SKU can contain letters, numbers, hyphens and underscores only.",
      ["sku"],
    );
  if (
    ![fields.price, fields.mrp].every(
      (value) =>
        /^\d+(\.\d{1,2})?$/.test(value) &&
        Number(value) > 0 &&
        Number(value) <= 1000000,
    )
  )
    throw new ProductValidationError(
      "Enter valid prices greater than zero, with up to two decimals.",
      ["price", "mrp"],
    );
  if (Number(fields.price) > Number(fields.mrp))
    throw new ProductValidationError(
      "Selling price cannot be greater than MRP.",
      ["price", "mrp"],
    );
  if (
    sizes.length > 20 ||
    sizes.some((value) => !value.trim() || value.length > 30) ||
    new Set(sizes.map((value) => value.trim().toLowerCase())).size !==
      sizes.length
  )
    throw new ProductValidationError("Add up to 20 unique sizes.", ["sizes"]);
  const colors = draft.colors.map((color) => ({
    name: color.name.trim(),
    images: color.images,
  }));
  if (colors.some((color) => !color.name || !color.images.length))
    throw new ProductValidationError(
      "Add a color name and at least one photo for each color.",
      ["colors"],
    );
  if (
    new Set(colors.map((color) => color.name.toLowerCase())).size !==
    colors.length
  )
    throw new ProductValidationError("Each color needs a unique name.", [
      "colors",
    ]);
  const photos = [...images, ...colors.flatMap((color) => color.images)];
  if (!photos.length)
    throw new ProductValidationError("Add at least one product photo.", [
      "images",
    ]);
  if (
    images.length > 5 ||
    colors.some((color) => color.images.length > 4) ||
    photos.length > 12
  )
    throw new ProductValidationError(
      "Use up to 5 general photos, 4 per color and 12 photos total.",
      ["images"],
    );
  if (photos.reduce((sum, image) => sum + image.length, 0) > 4000000)
    throw new ProductValidationError(
      "Photos are too large together. Remove some photos.",
      ["images"],
    );
  const variants = !!(colors.length || sizes.length);
  if (
    product &&
    new Set(
      product.variantStock?.map((value) => variantKey(value.color, value.size)),
    ).size !== (product.variantStock?.length ?? 0)
  )
    throw new ProductValidationError(
      "Existing variant inventory is duplicated. Refresh before editing.",
      ["variantStock"],
    );
  const rows = variantRows(colors, sizes);
  if (
    variants &&
    rows.some(
      (row) =>
        !/^\d+$/.test(draft.quantities[row.key] ?? "") ||
        Number(draft.quantities[row.key]) > 1000000,
    )
  )
    throw new ProductValidationError(
      "Enter stock for each color/size. Use 0 for unavailable variants.",
      ["variantStock"],
    );
  if (
    !variants &&
    (!/^\d+$/.test(fields.stock) || Number(fields.stock) > 1000000)
  )
    throw new ProductValidationError(
      "Enter stock as a whole number from 0 to 1,000,000.",
      ["stock"],
    );
  const variantStock = variants
    ? rows.map(({ color, size, key }) => ({
        color,
        size,
        stock: Number(draft.quantities[key]),
      }))
    : [];
  const stock = variants
    ? variantStock.reduce((sum, variant) => sum + variant.stock, 0)
    : Number(fields.stock);
  if (stock > 1000000)
    throw new ProductValidationError("Total stock cannot exceed 1,000,000.", [
      "stock",
      "variantStock",
    ]);
  return {
    ...buildShipping(
      draft.shipping,
      product,
      packagingSuggestion([
        fields.category,
        fields.customCategory,
        ...categoryPath(categories, fields.categoryId).map((node) => node.name),
      ]),
    ),
    name: fields.name.trim(),
    category: fields.category,
    ...(fields.categoryPlacement
      ? { categoryPlacement: fields.categoryPlacement }
      : {}),
    ...(fields.productTypeRequest
      ? {
          productTypeRequest: {
            ...fields.productTypeRequest,
            name: normalizeProductTypeName(fields.productTypeRequest.name),
          },
        }
      : product?.productTypeRequest
        ? { productTypeRequest: null }
        : {}),
    ...(categoryId
      ? { categoryId }
      : product?.categoryId
        ? { categoryId: null }
        : {}),
    customCategory:
      fields.category === "Other" ? fields.customCategory.trim() : "",
    description: fields.description.trim(),
    brand: fields.brand.trim(),
    sku: fields.sku.trim(),
    sizes,
    images,
    colors,
    ...(draft.mainImage && photos.includes(draft.mainImage)
      ? { mainImageIndex: photos.indexOf(draft.mainImage) }
      : {}),
    price: Number(fields.price),
    mrp: Number(fields.mrp),
    stock,
    variantStock,
    active,
    ...(product
      ? {
          expectedInventoryRevision: product.inventoryRevision ?? 0,
          expectedSubmissionVersion: product.submissionVersion ?? 0,
        }
      : { creationKey: draft.creationKey }),
  };
}
