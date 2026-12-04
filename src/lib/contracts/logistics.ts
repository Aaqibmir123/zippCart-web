export type ShippingMeasurements = {
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
};
export type ProductShipping = {
  revision: number;
  profile: (ShippingMeasurements & { updatedAt: string }) | null;
  packaging?: Packaging | null;
  source?: "actual" | "suggested" | "legacy";
  verified?: boolean;
  usable?: boolean;
  verifiedAt?: string | null;
};
export type Packaging = {
  type: "box" | "polythene_bag" | "custom";
  description: string;
};
export const packagingOptions = [
  { value: "box", label: "Box" },
  { value: "polythene_bag", label: "Polythene / courier bag" },
  { value: "custom", label: "Other / custom" },
];
export function parsePackaging(
  type: string,
  description = "",
): Packaging | null {
  if (!packagingOptions.some((option) => option.value === type)) return null;
  const text = description.trim();
  if (text.length > 120 || (type === "custom" && !text)) return null;
  return {
    type: type as Packaging["type"],
    description: type === "custom" ? text : "",
  };
}
export function packagingSuggestion(categoryLabels: string[]) {
  const text = categoryLabels.join(" ").toLowerCase();
  if (/\b(shoes?|footwear|sandals?|slippers?|boots?|sneakers?)\b/.test(text))
    return { type: "box" as const, label: "Shoe box" };
  if (
    /\b(shirts?|jeans|pants?|tops?|bottoms?|suits?|clothing|clothes|dresses|dress|kurtas?|tshirts?|trousers?|sarees?)\b/.test(
      text,
    )
  )
    return { type: "polythene_bag" as const, label: "Polythene / courier bag" };
  return null; // No verified suggestion/default exists for other categories.
}
export const shippingFields = [
  { name: "weightGrams", label: "Weight (g)", max: 1000000, step: 1 },
  { name: "lengthCm", label: "Length (cm)", max: 1000, step: 0.01 },
  { name: "widthCm", label: "Width (cm)", max: 1000, step: 0.01 },
  { name: "heightCm", label: "Height (cm)", max: 1000, step: 0.01 },
] as const;
export function parseShippingDraft(
  draft: Record<keyof ShippingMeasurements, string>,
): ShippingMeasurements | null {
  const result = {} as ShippingMeasurements;
  for (const field of shippingFields) {
    const value = Number(draft[field.name]);
    if (
      !draft[field.name].trim() ||
      !Number.isFinite(value) ||
      value <= 0 ||
      value > field.max ||
      (field.name === "weightGrams"
        ? !Number.isInteger(value)
        : Math.abs(value * 100 - Math.round(value * 100)) > 0.000001)
    )
      return null;
    result[field.name] = value;
  }
  return result;
}

// Display-only preview; checkout always recalculates on the server. Integer
// hundredths mirror the existing server formula without courier slab rounding.
export function shippingWeightPreview(value: Partial<ShippingMeasurements>) {
  const actualKg = value.weightGrams == null ? null : value.weightGrams / 1000;
  const dimensions = [value.lengthCm, value.widthCm, value.heightCm];
  const volumetricKg = dimensions.some((cm) => cm == null)
    ? null
    : dimensions.reduce<number>(
        (volume, cm) => volume * Math.round(cm! * 100),
        1,
      ) / 5000000000;
  return {
    actualKg,
    volumetricKg,
    chargeableKg:
      actualKg == null || volumetricKg == null
        ? null
        : Math.max(actualKg, volumetricKg),
  };
}

export type DeliveryAvailability = {
  enabled: boolean;
  reason: "disabled" | "policy_unverified" | "ready";
  blockers?: string[];
  notices?: string[];
};
export type SellerDeliveryEstimate = {
  requestBasis?: {
    orderValueRupees: number;
    orderValueContractVerified: boolean;
  };
  deliveryEstimate?: { minDays: number; maxDays: number } | null;
  parcels?: {
    id: string;
    chargeableKg: number;
    measurements: ShippingMeasurements;
  }[];
  currency: "INR";
  amountUnit: "paise";
  expiresAt: string;
  paymentMode: "prepaid" | "cod";
  shippingRevision: number;
  rates: {
    id: string;
    courier: string;
    shippingMode: string;
    shippingPaise: number;
    codFeePaise: number;
    providerCodFeePaise?: number;
    deliveryPaise: number;
  }[];
};
