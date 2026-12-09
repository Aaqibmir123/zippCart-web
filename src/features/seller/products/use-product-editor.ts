"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  ProductColor,
  SellerProduct,
} from "../../../lib/contracts/product";
import { requestKey } from "../../../lib/contracts/returns";
import { uploadProductImage } from "../../../lib/media/images";
import {
  assertUserSession,
  type SessionScope,
} from "../../../lib/auth/session-scope";
import { isApiError } from "../../../lib/api/api-error";
import { useSaveSellerProduct } from "./use-products";
import {
  useCategoryTaxonomy,
  categoryPath,
} from "../../../lib/products/category-taxonomy";
import { packagingSuggestion } from "../../../lib/contracts/logistics";
import { placementSummary } from "../../../lib/products/category-placement";
import { initialShipping } from "./product-shipping-model";
import {
  buildProduct,
  ProductValidationError,
  initialFields,
  variantKey,
  type SizeMode,
} from "./product-model";

export function useProductEditor(ownerId?: string, product?: SellerProduct) {
  const router = useRouter();
  const [original] = useState(product);
  const [creationKey] = useState(requestKey);
  const [fields, setFields] = useState(() => initialFields(product));
  const [shipping, setShipping] = useState(() => initialShipping(product));
  const taxonomy = useCategoryTaxonomy();
  const suggestedPackaging = packagingSuggestion([
    fields.category,
    fields.customCategory,
    ...categoryPath(taxonomy.data?.categories ?? [], fields.categoryId).map(
      (node) => node.name,
    ),
  ]);
  const [active, setActive] = useState(product?.active ?? true);
  const [sizes, setSizes] = useState(product?.sizes ?? []);
  const [mainImage, setMainImage] = useState<string>();
  const [images, setImages] = useState(product?.images ?? []);
  const [colors, setColors] = useState<ProductColor[]>(product?.colors ?? []);
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (product?.variantStock ?? []).map((variant) => [
        variantKey(variant.color, variant.size),
        String(variant.stock),
      ]),
    ),
  );
  const [sizeMode, setSizeMode] = useState<SizeMode>(
    product?.sizes.length ? "custom" : "none",
  );
  const [customSize, setCustomSize] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState("");
  const lock = useRef(false);
  const pickerLock = useRef(false);
  const [picking, setPicking] = useState(false);
  const saveMutation = useSaveSellerProduct(ownerId);
  const photoCount =
    images.length + colors.reduce((sum, color) => sum + color.images.length, 0);
  function toggleSize(value: string) {
    setError("");
    if (sizes.some((size) => size.toLowerCase() === value.toLowerCase()))
      setSizes(
        sizes.filter((size) => size.toLowerCase() !== value.toLowerCase()),
      );
    else if (sizes.length < 20) setSizes([...sizes, value]);
    else setError("Add up to 20 unique sizes.");
  }
  function addCustomSize() {
    const value = customSize.trim();
    if (!value || value.length > 30) {
      setError("Enter a size label from 1 to 30 characters.");
      return;
    }
    if (sizes.some((size) => size.toLowerCase() === value.toLowerCase())) {
      setError("Each size must be unique.");
      return;
    }
    toggleSize(value);
    setCustomSize("");
  }
  function renameColor(index: number, name: string) {
    if (
      colors.some(
        (color, position) =>
          position !== index &&
          color.name.trim().toLowerCase() === name.trim().toLowerCase(),
      )
    ) {
      setError("Each color needs a unique name.");
      return;
    }
    const previous = colors[index]?.name.trim() ?? "";
    // Color/size labels are the existing inventory keys. Keep entered stock
    // attached while editing a color label instead of silently losing it.
    setQuantities((current) => {
      const next = { ...current };
      for (const size of sizes.length ? sizes : [""]) {
        const from = variantKey(previous, size),
          to = variantKey(name.trim(), size);
        if (from !== to && current[from] !== undefined)
          next[to] = current[from];
      }
      return next;
    });
    setColors((current) =>
      current.map((color, position) =>
        position === index ? { ...color, name } : color,
      ),
    );
  }
  async function photos(
    files: File[],
    session: SessionScope,
    colorIndex?: number,
  ) {
    if (pickerLock.current || lock.current) return;
    setError("");
    setFieldErrors((previous) => {
      const remaining = { ...previous };
      delete remaining.images;
      return remaining;
    });
    const current =
      colorIndex === undefined
        ? images.length
        : colors[colorIndex].images.length;
    const remaining = Math.min(
      12 - photoCount,
      (colorIndex === undefined ? 5 : 4) - current,
    );
    if (files.length > remaining) {
      setFieldErrors((previous) => ({
        ...previous,
        images: `Choose up to ${remaining} photos.`,
      }));
      return;
    }
    pickerLock.current = true;
    setPicking(true);
    try {
      for (const [index, file] of files.entries()) {
        setProgress(`Preparing photo ${index + 1} of ${files.length}…`);
        const image = await uploadProductImage(file, session);
        assertUserSession(session);
        if (colorIndex === undefined)
          setImages((previous) => [...previous, image]);
        else
          setColors((previous) =>
            previous.map((color, position) =>
              position === colorIndex
                ? { ...color, images: [...color.images, image] }
                : color,
            ),
          );
      }
    } catch (cause) {
      setFieldErrors((previous) => ({
        ...previous,
        images: cause instanceof Error ? cause.message : "Could not add photo.",
      }));
    } finally {
      pickerLock.current = false;
      setPicking(false);
      setProgress("");
    }
  }
  async function save() {
    if (lock.current || pickerLock.current) return;
    lock.current = true;
    setError("");
    setFieldErrors({});
    try {
      const input = buildProduct(
        {
          fields,
          active,
          sizes,
          images,
          mainImage,
          colors,
          quantities,
          creationKey,
          shipping,
        },
        original,
        taxonomy.data?.categories ?? [],
      );
      await saveMutation.mutateAsync({ id: original?.id, input });
      router.push(`/seller/products?saved=${original ? "updated" : "created"}`);
    } catch (cause) {
      const fieldIssues =
        cause instanceof ProductValidationError
          ? Object.fromEntries(
              cause.fields.map((field) => [field, cause.message]),
            )
          : isApiError(cause) && cause.issues
            ? Object.fromEntries(
                Object.entries(cause.issues).map(([field, messages]) => [
                  field,
                  messages.join(" "),
                ]),
              )
            : {};
      setFieldErrors(fieldIssues);
      const first = Object.keys(fieldIssues)[0];
      if (first) document.getElementById(`product-${first}`)?.focus();
      const issues =
        isApiError(cause) && cause.issues
          ? Object.values(cause.issues).flat().slice(0, 3).join(" ")
          : "";
      setError(
        issues ||
          (cause instanceof Error ? cause.message : "Could not save product."),
      );
    } finally {
      lock.current = false;
    }
  }
  return {
    placementPreview: placementSummary(
      taxonomy.data?.categories ?? [],
      fields.categoryId || null,
      fields.categoryPlacement ?? "needs-classification",
      fields.productTypeRequest,
    ),
    fields,
    setFields,
    shipping,
    suggestedPackaging,
    setShipping,
    active,
    setActive,
    sizes,
    images,
    setImages,
    mainImage,
    setMainImage,
    savedCover: original?.coverImage,
    colors,
    setColors,
    renameColor,
    quantities,
    setQuantities,
    sizeMode,
    setSizeMode,
    customSize,
    setCustomSize,
    toggleSize,
    addCustomSize,
    error,
    fieldErrors,
    progress,
    photoCount,
    photos,
    save,
    busy: picking || saveMutation.isPending,
  };
}
