import { categoryPath, type CatalogCategory } from "./category-taxonomy";

export const productCategories = [
  "Fashion",
  "Watches",
  "Beauty",
  "Home",
  "Accessories",
  "Electronics",
  "Other",
];

export type CategoryPlacement = "confirmed" | "needs-classification";
export type ProductTypeRequest = { parentId: string; name: string };
export const normalizeProductTypeName = (value: string) =>
  value.normalize("NFKC").replace(/\s+/gu, " ").trim();
export const productTypeKey = (value: string) =>
  normalizeProductTypeName(value).toLowerCase();
export function existingProductType(
  nodes: CatalogCategory[],
  request: ProductTypeRequest,
) {
  return nodes.find(
    (node) =>
      node.parentId === request.parentId &&
      productTypeKey(node.name) === productTypeKey(request.name),
  );
}
export type ReviewPlacementInput = {
  category: string;
  categoryId: string | null;
  categoryPlacement: CategoryPlacement;
  customCategory: string;
  productTypeRequest?: ProductTypeRequest | null;
  confirmed: true;
};
export function placementError(
  nodes: CatalogCategory[],
  category: string,
  id: string | null,
  status: CategoryPlacement,
  request?: ProductTypeRequest | null,
) {
  if (request) {
    const name = normalizeProductTypeName(request.name),
      path = categoryPath(nodes, request.parentId),
      parent = path.at(-1);
    if (!parent || parent.legacyCategory !== category)
      return "Choose a valid parent category for the product type.";
    if (path.length >= 8) return "Maximum category depth exceeded.";
    if (
      parent.parentId &&
      !Number.isInteger(parent.customerPosition) &&
      !nodes.some((node) => node.parentId === parent.id)
    )
      return "Choose a category group for the new product type.";
    if (
      category === "Fashion" &&
      nodes.some(
        (node) =>
          node.legacyCategory === category &&
          Number.isInteger(node.customerPosition),
      ) &&
      !path.some((node) => Number.isInteger(node.customerPosition))
    )
      return "Choose a confirmed customer audience for the product type.";
    if (
      name.length < 2 ||
      name.length > 80 ||
      productTypeKey(name).length > 80 ||
      !/\p{L}/u.test(name) ||
      !/^[\p{L}\p{M}\p{N} &'’().,\/-]+$/u.test(name)
    )
      return "Enter a product type from 2 to 80 characters using letters, numbers and ordinary punctuation.";
    if (existingProductType(nodes, request))
      return "This product type already exists. Select the existing option.";
    return id ? "Choose an existing product type or request a new one." : null;
  }
  if (status === "needs-classification")
    return id
      ? "Clear the nested category when audience needs classification."
      : null;
  if (!id)
    return "Choose a final product category, or select Needs classification.";
  const path = categoryPath(nodes, id);
  if (!path.length || path[0].legacyCategory !== category)
    return "Load and choose a valid product category.";
  if (nodes.some((node) => node.parentId === id))
    return "Choose a final leaf category, not a category group.";
  if (
    category === "Fashion" &&
    nodes.some(
      (node) =>
        node.legacyCategory === category &&
        Number.isInteger(node.customerPosition),
    ) &&
    !path.some((node) => Number.isInteger(node.customerPosition))
  )
    return "Choose a confirmed customer audience, or select Needs classification.";
  return null;
}
export function placementSummary(
  nodes: CatalogCategory[],
  id: string | null,
  status: CategoryPlacement,
  request?: ProductTypeRequest | null,
) {
  if (request)
    return `Requested type: ${categoryPath(nodes, request.parentId)
      .map((node) => node.name)
      .join(
        " → ",
      )} → ${normalizeProductTypeName(request.name) || "Enter a name"}. Requires Admin approval.`;
  if (status === "needs-classification")
    return "Needs classification: available through Shop All after approval.";
  const path = categoryPath(nodes, id),
    audience = path.findIndex((node) =>
      Number.isInteger(node.customerPosition),
    );
  const start =
    audience >= 0
      ? audience
      : path.length > 1 && path[0].legacyCategory === "Fashion"
        ? 1
        : 0;
  return `Customer placement: ${
    path
      .slice(start)
      .map((node) => node.name)
      .join(" → ") || "Choose a final category"
  }`;
}
