"use client";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Field, Select } from "./ui";
import { useAuth } from "../features/auth/auth-provider";
import type {
  SellerDeliveryEstimate,
  DeliveryAvailability,
} from "../lib/contracts/logistics";

type DeliveryEstimateApi = {
  shippingAvailability: (signal?: AbortSignal) => Promise<DeliveryAvailability>;
  deliveryEstimate: (
    id: string,
    body: {
      destinationPin: string;
      paymentMode: "prepaid" | "cod";
      expectedShippingRevision: number;
    },
    signal?: AbortSignal,
  ) => Promise<SellerDeliveryEstimate>;
};

export function validDeliveryEstimate(
  value: SellerDeliveryEstimate,
  mode: string,
  revision: number,
  admin = false,
) {
  return (
    value?.currency === "INR" &&
    value.amountUnit === "paise" &&
    value.paymentMode === mode &&
    value.shippingRevision === revision &&
    Date.parse(value.expiresAt) > Date.now() &&
    (!admin ||
      (!!value.requestBasis &&
        Number.isFinite(value.requestBasis.orderValueRupees) &&
        value.requestBasis.orderValueRupees >= 0 &&
        typeof value.requestBasis.orderValueContractVerified === "boolean")) &&
    Array.isArray(value.rates) &&
    value.rates.length > 0 &&
    value.rates.every(
      (rate) =>
        rate &&
        typeof rate.id === "string" &&
        typeof rate.courier === "string" &&
        typeof rate.shippingMode === "string" &&
        [rate.shippingPaise, rate.codFeePaise, rate.deliveryPaise].every(
          (amount) => Number.isSafeInteger(amount) && amount >= 0,
        ) &&
        rate.deliveryPaise === rate.shippingPaise + rate.codFeePaise &&
        (mode === "cod" || rate.codFeePaise === 0) &&
        (!admin ||
          (Number.isSafeInteger(rate.providerCodFeePaise) &&
            rate.providerCodFeePaise! >= 0 &&
            (mode === "cod" || rate.providerCodFeePaise === 0))),
    )
  );
}
const currencyFormat = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
const money = (paise: number) => currencyFormat.format(paise / 100);
const previewBlockerMessages: Record<string, string> = {
  admin_preview_disabled: "Admin preview has a separate release lock.",
  reviewer_restricted: "Rate previews are unavailable for reviewer accounts.",
  credentials_missing: "Rehbar server credentials are missing or invalid.",
  origin_invalid: "The Rehbar server API origin needs correction.",
  currency_unverified: "Shipping currency configuration needs correction.",
  amount_unit_unverified:
    "Shipping amount-unit configuration needs correction.",
  order_value_unverified:
    "Shipping orderValue configuration must use merchandise-only INR rupees.",
  rate_call_safety_unverified:
    "The confirmed read-only Rates contract is not configured correctly.",
  quote_validity_unverified:
    "The ZippCart shipping price-hold configuration needs correction.",
  billing_weight_unverified:
    "Shipping weight configuration must use exact chargeable kg and divisor 5000.",
  pricing_policy_unverified: "Shipping pricing configuration needs correction.",
};
const previewNoticeMessages: Record<string, string> = {
  merchandise_comparison_input:
    "Rates use the saved merchandise value, excluding shipping and COD.",
  limited_side_effect_evidence:
    "Rate checks are free and read-only: no wallet deductions, shipment creation or pickup scheduling.",
};

export function ProductDeliveryChecker({
  productId,
  revision,
  canCheck,
  disabled,
  api,
  audience = "seller",
}: {
  productId?: string;
  revision: number;
  canCheck: boolean;
  disabled: boolean;
  api: DeliveryEstimateApi;
  audience?: "seller" | "admin";
}) {
  const { user } = useAuth();
  const [pin, setPin] = useState("");
  const [mode, setMode] = useState<"prepaid" | "cod">("prepaid");
  const [touched, setTouched] = useState(false);
  const [expired, setExpired] = useState(false);
  const pinValid = /^[1-9]\d{5}$/.test(pin);
  const availability = useQuery({
    queryKey: [`${audience}-shipping-availability`, user?.id],
    enabled: !!user?.id,
    queryFn: ({ signal }) => api.shippingAvailability(signal),
    retry: false,
    staleTime: 60000,
  });
  const ready =
    availability.data?.enabled === true && availability.data.reason === "ready";
  const blockers =
    audience === "admin" && !ready ? availability.data?.blockers : undefined;
  const estimates = useQuery({
    queryKey: [
      `${audience}-delivery-estimate`,
      user?.id,
      productId,
      revision,
      pin,
      mode,
      canCheck,
      ready,
    ],
    enabled: false,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      if (!ready || !canCheck || !productId || !pinValid)
        throw new Error(
          "Save and verify the product before checking delivery.",
        );
      const response = await api.deliveryEstimate(
        productId,
        {
          destinationPin: pin,
          paymentMode: mode,
          expectedShippingRevision: revision,
        },
        signal,
      );
      if (
        !validDeliveryEstimate(response, mode, revision, audience === "admin")
      )
        throw new Error(
          "A confirmed delivery estimate is unavailable. Check again later.",
        );
      return response;
    },
  });
  useEffect(() => {
    setExpired(false);
    if (!estimates.data) return;
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(estimates.data.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [estimates.data]);
  const fresh =
    !expired &&
    estimates.data &&
    Date.parse(estimates.data.expiresAt) > Date.now();
  return (
    <section
      aria-label="Delivery price checker"
      className="border-t border-slate-200 pt-6"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">
          Shipping Rate Preview
        </h3>
        {!ready && !availability.isPending && (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            Not enabled
          </span>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Destination PIN"
          id="product-delivery-pin"
          placeholder="6-digit PIN"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          value={pin}
          disabled={disabled}
          onBlur={() => setTouched(true)}
          error={
            touched && !pinValid ? "Enter a valid 6-digit PIN." : undefined
          }
          onChange={(event) => {
            setPin(event.target.value.trim());
            setTouched(false);
          }}
        />
        <Select
          label="Payment type"
          value={mode}
          disabled={disabled}
          options={[
            { value: "prepaid", label: "Prepaid" },
            { value: "cod", label: "Cash on delivery" },
          ]}
          onChange={(value) => setMode(value as typeof mode)}
        />
      </div>
      <Button
        variant="secondary"
        className="mt-4 w-full border-slate-300 text-slate-800"
        disabled={disabled || !ready || !canCheck || estimates.isFetching}
        onClick={() => {
          setTouched(true);
          if (pinValid) void estimates.refetch({ cancelRefetch: false });
        }}
      >
        {estimates.isFetching ? "Checking…" : "Check delivery charges"}
      </Button>
      <div
        role="status"
        aria-live="polite"
        className="mt-3 text-xs leading-5 text-slate-500"
      >
        {availability.isPending
          ? "Checking availability…"
          : availability.isError
            ? "Delivery checker is temporarily unavailable."
            : !ready
              ? blockers?.length
                ? "Rate preview is blocked by the following configuration requirements:"
                : "Shipping rates are not enabled yet."
              : !canCheck
                ? "Save actual packed measurements before checking rates."
                : "For one unit, using the saved product price. GST included. Point-in-time preview; checkout calculates actual parcels."}
        {!availability.isError && blockers && (
          <ul className="mt-2 list-disc space-y-1 pl-4">
            {blockers.map((blocker) => (
              <li key={blocker}>
                {previewBlockerMessages[blocker] ??
                  "Shipping configuration needs verification."}
              </li>
            ))}
          </ul>
        )}
        {audience === "admin" &&
          ready &&
          availability.data?.notices?.map(
            (notice) =>
              previewNoticeMessages[notice] && (
                <p className="mt-2" key={notice}>
                  {previewNoticeMessages[notice]}
                </p>
              ),
          )}
        {expired && " Estimate expired. Check again."}
      </div>
      {availability.isError && (
        <Button
          className="mt-2"
          variant="secondary"
          disabled={disabled || availability.isFetching}
          onClick={() => void availability.refetch()}
        >
          Retry availability
        </Button>
      )}
      {estimates.isError && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {estimates.error.message}
        </p>
      )}
      {ready &&
        canCheck &&
        fresh &&
        !estimates.isFetching &&
        !estimates.isError && (
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            {audience === "admin" && estimates.data?.requestBasis && (
              <p className="px-3 py-2 text-xs text-slate-600">
                orderValue sent:{" "}
                {currencyFormat.format(
                  estimates.data.requestBasis.orderValueRupees,
                )}{" "}
                (merchandise only)
              </p>
            )}
            {estimates.data?.parcels?.map((parcel) => (
              <p key={parcel.id} className="px-3 py-2 text-xs text-slate-600">
                Chargeable weight: {parcel.chargeableKg} kg
              </p>
            ))}
            {estimates.data?.deliveryEstimate && (
              <p className="px-3 py-2 text-sm">
                Estimated delivery in {estimates.data.deliveryEstimate.minDays}–
                {estimates.data.deliveryEstimate.maxDays} days
              </p>
            )}
            <table className="w-full text-left text-xs">
              <caption className="sr-only">
                Courier estimates for{" "}
                {mode === "cod" ? "cash on delivery" : "prepaid"} payment, GST
                included
              </caption>
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  {[
                    "Courier",
                    "Shipping",
                    "Customer COD",
                    ...(audience === "admin" ? ["Rehbar COD cost"] : []),
                    "Delivery total",
                  ].map((label) => (
                    <th
                      key={label}
                      scope="col"
                      className="px-2.5 py-3 font-medium"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {estimates.data!.rates.map((rate) => (
                  <tr key={rate.id}>
                    <th
                      scope="row"
                      className="px-2.5 py-3 font-medium text-slate-800"
                    >
                      {rate.courier}
                      <span className="block font-normal text-slate-500">
                        {rate.shippingMode}
                      </span>
                    </th>
                    {[
                      rate.shippingPaise,
                      rate.codFeePaise,
                      ...(audience === "admin"
                        ? [rate.providerCodFeePaise!]
                        : []),
                      rate.deliveryPaise,
                    ].map((amount, index) => (
                      <td
                        key={index}
                        className="whitespace-nowrap px-2.5 py-3 tabular-nums"
                      >
                        {money(amount)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </section>
  );
}
