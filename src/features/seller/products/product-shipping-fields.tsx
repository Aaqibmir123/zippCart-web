"use client";
import { Card, Field, Select } from "../../../components/ui";
import {
  shippingFields,
  packagingOptions,
  shippingWeightPreview,
  type packagingSuggestion,
  type ProductShipping,
  type ShippingMeasurements,
} from "../../../lib/contracts/logistics";
import {
  sellerShippingLimits,
  shippingFieldError,
  shippingDraftReady,
  type SellerShippingDraft,
} from "./product-shipping-model";

const packagingLabels = {
  box: "Box",
  polythene_bag: "Bag",
  custom: "Custom",
};
const kg = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 10 });

export function ProductShippingFields({
  value,
  onChange,
  disabled,
  legacy,
  suggestion,
  shipping,
}: {
  value: SellerShippingDraft;
  onChange: (value: SellerShippingDraft) => void;
  disabled: boolean;
  legacy: boolean;
  suggestion?: ReturnType<typeof packagingSuggestion>;
  shipping?: ProductShipping;
}) {
  const packagingType = value.packagingType || suggestion?.type || "";
  const ready = shippingDraftReady(value, shipping);
  const measurements: Partial<ShippingMeasurements> = {};
  for (const field of shippingFields) {
    if (
      value[field.name].trim() &&
      !shippingFieldError(field.name, value[field.name])
    )
      measurements[field.name] = Number(value[field.name]);
  }
  const weights = shippingWeightPreview(measurements);
  const hasMeasurements = shippingFields.some((field) =>
    value[field.name].trim(),
  );
  const status = ready
    ? "Ready for shipping"
    : !hasMeasurements
      ? "Measurements needed"
      : value.measurementSource === "suggested"
        ? "Estimated"
        : "Save actual measurements";
  return (
    <Card>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold tracking-tight text-slate-950">
          Packaging details
        </h2>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${ready ? "bg-emerald-50 text-emerald-800" : value.measurementSource === "suggested" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600"}`}
        >
          {status}
        </span>
      </div>
      <div className="grid min-w-0 gap-7 lg:grid-cols-2 lg:gap-8">
        <div className="min-w-0 space-y-5">
          <fieldset disabled={disabled}>
            <legend className="mb-2 text-sm font-medium text-slate-700">
              Packaging type
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {packagingOptions.map((option) => (
                <label
                  key={option.value}
                  className={`relative flex min-h-12 cursor-pointer items-center justify-center rounded-xl border px-2 py-2.5 text-center text-sm font-medium transition focus-within:ring-2 focus-within:ring-purple-300 ${packagingType === option.value ? "border-purple-300 bg-purple-50/60 text-purple-950" : "border-slate-200 text-slate-600 hover:bg-slate-50"} ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
                >
                  <input
                    type="radio"
                    name="product-packaging"
                    aria-label={
                      packagingLabels[
                        option.value as keyof typeof packagingLabels
                      ]
                    }
                    value={option.value}
                    checked={packagingType === option.value}
                    disabled={disabled}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    onChange={() =>
                      onChange({ ...value, packagingType: option.value })
                    }
                  />
                  {
                    packagingLabels[
                      option.value as keyof typeof packagingLabels
                    ]
                  }
                </label>
              ))}
            </div>
            {suggestion && (
              <p className="mt-2 text-xs text-slate-500">
                Suggested: {packagingLabels[suggestion.type]}. Change to match
                your packaging.
              </p>
            )}
          </fieldset>
          {packagingType === "custom" && (
            <Field
              label="Packaging description"
              placeholder="e.g. Protective sleeve"
              maxLength={120}
              required
              disabled={disabled}
              value={value.packagingDescription}
              onChange={(event) =>
                onChange({ ...value, packagingDescription: event.target.value })
              }
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Measurements"
              value={value.measurementSource ?? "actual"}
              disabled={disabled}
              options={[
                { value: "actual", label: "Manually measured" },
                { value: "suggested", label: "Estimated" },
              ]}
              onChange={(measurementSource) =>
                onChange({
                  ...value,
                  measurementSource: measurementSource as
                    | "actual"
                    | "suggested",
                })
              }
            />
            <Field
              label="Packed weight (g)"
              id="product-shipping-weight"
              placeholder="Weight including packaging"
              type="number"
              inputMode="numeric"
              min={1}
              max={sellerShippingLimits.weightGrams}
              step={1}
              required={!legacy || hasMeasurements}
              value={value.weightGrams}
              disabled={disabled}
              error={shippingFieldError("weightGrams", value.weightGrams)}
              onChange={(event) =>
                onChange({ ...value, weightGrams: event.target.value })
              }
            />
          </div>
          <div>
            <p className="mb-3 text-xs text-slate-500">
              {packagingType === "polythene_bag"
                ? "Measure the folded bag, including its thickness."
                : packagingType === "box"
                  ? "Measure the outside of the packed box."
                  : "Measure the outside of the final package."}
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              {shippingFields
                .filter((field) => field.name !== "weightGrams")
                .map((field) => (
                  <Field
                    key={field.name}
                    id={`product-shipping-${field.name}`}
                    label={`${field.name[0].toUpperCase()}${field.name.slice(1).replace("Cm", "")} (cm)`}
                    placeholder={`Outer ${field.name.replace("Cm", "")}`}
                    type="number"
                    inputMode="decimal"
                    min={field.step}
                    max={sellerShippingLimits[field.name]}
                    step={field.step}
                    required={!legacy || hasMeasurements}
                    disabled={disabled}
                    value={value[field.name]}
                    error={shippingFieldError(field.name, value[field.name])}
                    onChange={(event) =>
                      onChange({ ...value, [field.name]: event.target.value })
                    }
                  />
                ))}
            </div>
          </div>
          {legacy && !hasMeasurements && (
            <p className="text-xs text-slate-500">
              Existing measurements can stay empty for unrelated edits.
            </p>
          )}
        </div>
        <div className="min-w-0 space-y-6 border-t border-slate-200 pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <section aria-label="Shipping weight summary">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Shipping weight
              </h3>
              <span
                className="text-xs text-slate-500"
                tabIndex={0}
                aria-label="Volumetric kg is length times width times height divided by 5000. Chargeable weight is the higher of packed and volumetric weight, without courier rounding."
                title="Volumetric kg = length × width × height ÷ 5000. Chargeable kg is the higher of packed and volumetric weight. No courier rounding is applied."
              >
                How it works
              </span>
            </div>
            <dl
              className="grid grid-cols-3 gap-2"
              aria-live="polite"
              aria-atomic="true"
            >
              {[
                ["Actual", weights.actualKg],
                ["Volumetric", weights.volumetricKg],
                ["Chargeable", weights.chargeableKg],
              ].map(([label, amount]) => (
                <div
                  key={String(label)}
                  className={`rounded-xl px-2.5 py-4 ${label === "Chargeable" ? "bg-purple-50/70 ring-1 ring-inset ring-purple-100" : "bg-slate-50"}`}
                >
                  <dt className="min-h-8 text-xs text-slate-500">
                    {label} weight
                  </dt>
                  <dd className="mt-2 break-words text-sm font-semibold tabular-nums text-slate-900">
                    {typeof amount === "number"
                      ? `${kg.format(amount)} kg`
                      : "—"}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-slate-500">
              {ready
                ? "Using saved actual packed measurements."
                : value.measurementSource === "suggested"
                  ? "Preview from estimated measurements."
                  : "Save your actual packed measurements to use them for shipping."}
            </p>
          </section>
        </div>
      </div>
    </Card>
  );
}
