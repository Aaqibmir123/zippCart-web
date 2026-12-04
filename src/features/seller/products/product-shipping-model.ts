import type {
  SellerProduct,
  SellerProductInput,
} from "../../../lib/contracts/product";
import {
  parseShippingDraft,
  shippingFields,
  type ShippingMeasurements,
  parsePackaging,
  type packagingSuggestion,
  type ProductShipping,
} from "../../../lib/contracts/logistics";

export type SellerShippingDraft = Record<keyof ShippingMeasurements, string> & {
  codAvailable: boolean;
  packagingType: string;
  packagingDescription: string;
  measurementSource: "actual" | "suggested";
};
export const sellerShippingLimits = {
  weightGrams: 100000,
  lengthCm: 300,
  widthCm: 300,
  heightCm: 300,
};

export function shippingFieldError(
  name: keyof typeof sellerShippingLimits,
  raw: string,
) {
  if (!raw.trim()) return "";
  const number = Number(raw);
  const valid = (name === "weightGrams" ? /^\d+$/ : /^\d+(\.\d{1,2})?$/).test(
    raw.trim(),
  );
  if (
    !valid ||
    !Number.isFinite(number) ||
    number <= 0 ||
    number > sellerShippingLimits[name]
  ) {
    return name === "weightGrams"
      ? "Use 1–100,000 g, in whole grams."
      : "Use over 0–300 cm, up to 2 decimals.";
  }
  return "";
}

export function shippingDraftReady(
  value: SellerShippingDraft,
  shipping?: ProductShipping,
) {
  return (
    !!shipping?.usable &&
    !!shipping.profile &&
    value.measurementSource === "actual" &&
    shippingFields.every(
      (field) =>
        value[field.name].trim() !== "" &&
        !shippingFieldError(field.name, value[field.name]) &&
        Number(value[field.name]) === shipping.profile![field.name],
    ) &&
    value.packagingType === shipping.packaging?.type &&
    value.packagingDescription === shipping.packaging?.description
  );
}

export function initialShipping(product?: SellerProduct): SellerShippingDraft {
  return {
    weightGrams: String(product?.shipping?.profile?.weightGrams ?? ""),
    lengthCm: String(product?.shipping?.profile?.lengthCm ?? ""),
    widthCm: String(product?.shipping?.profile?.widthCm ?? ""),
    heightCm: String(product?.shipping?.profile?.heightCm ?? ""),
    codAvailable: product?.codAvailable ?? true,
    packagingType: product?.shipping?.packaging?.type ?? "",
    packagingDescription: product?.shipping?.packaging?.description ?? "",
    measurementSource:
      product?.shipping?.source === "suggested" ? "suggested" : "actual",
  };
}

export function buildShipping(
  draft: SellerShippingDraft | undefined,
  product?: SellerProduct,
  suggestion?: ReturnType<typeof packagingSuggestion>,
): Pick<
  SellerProductInput,
  | "shippingMeasurements"
  | "codAvailable"
  | "expectedShippingRevision"
  | "packaging"
  | "measurementSource"
> {
  const initial = initialShipping(product);
  if (
    product &&
    (!draft ||
      (draft.codAvailable === initial.codAvailable &&
        (draft.packagingType ?? "") === initial.packagingType &&
        (draft.packagingDescription ?? "") === initial.packagingDescription &&
        (draft.measurementSource ?? "actual") === initial.measurementSource &&
        shippingFields.every(
          (field) => draft[field.name] === initial[field.name],
        )))
  )
    return {};
  if (
    !draft ||
    typeof draft.codAvailable !== "boolean" ||
    shippingFields.some((field) => !draft[field.name].trim())
  )
    throw new Error(
      "Enter packed weight and all three package dimensions using positive numbers.",
    );
  const invalid = shippingFields
    .map((field) => shippingFieldError(field.name, draft[field.name]))
    .find(Boolean);
  if (invalid) throw new Error(invalid);
  const measurements = parseShippingDraft(draft);
  if (!measurements) throw new Error("Enter valid packed measurements.");
  const packaging = parsePackaging(
    draft.packagingType || suggestion?.type || "",
    draft.packagingDescription,
  );
  if (!packaging)
    throw new Error(
      "Select the actual packaging type and describe Other / custom packaging.",
    );
  if (
    draft.measurementSource !== "actual" &&
    draft.measurementSource !== "suggested"
  )
    throw new Error("Choose whether the measurements are actual or suggested.");
  return {
    shippingMeasurements: measurements,
    packaging,
    measurementSource: draft.measurementSource,
    codAvailable: draft.codAvailable,
    ...(product
      ? { expectedShippingRevision: product.shipping?.revision ?? 0 }
      : {}),
  };
}
