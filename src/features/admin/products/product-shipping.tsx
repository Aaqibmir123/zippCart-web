"use client";
import { useRef, useState } from "react";
import { Button, Card, Field, Notice, Select } from "../../../components/ui";
import {
  parseShippingDraft,
  shippingFields,
  type ProductShipping,
  packagingOptions,
  parsePackaging,
} from "../../../lib/contracts/logistics";
import { productReviewApi } from "./products-api";

export function ProductShippingForm({
  id,
  shipping,
  disabled,
  refresh,
}: {
  id: string;
  shipping: ProductShipping;
  disabled: boolean;
  refresh: () => Promise<unknown>;
}) {
  const [draft, setDraft] = useState(() => ({
    weightGrams: String(shipping.profile?.weightGrams ?? ""),
    lengthCm: String(shipping.profile?.lengthCm ?? ""),
    widthCm: String(shipping.profile?.widthCm ?? ""),
    heightCm: String(shipping.profile?.heightCm ?? ""),
  }));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [verify, setVerify] = useState(false);
  const lock = useRef(false);
  const [packagingType, setPackagingType] = useState(
    shipping.packaging?.type ?? "",
  );
  const [description, setDescription] = useState(
    shipping.packaging?.description ?? "",
  );
  async function save() {
    if (lock.current || disabled) return;
    const measurements = parseShippingDraft(draft);
    const packaging = parsePackaging(packagingType, description);
    if (!measurements || !packaging) {
      setError("Enter actual packed measurements and packaging.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await productReviewApi.saveShipping(id, {
        ...measurements,
        expectedRevision: shipping.revision,
        packaging,
        verify,
      });
      setVerify(false);
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save shipping details.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Card>
      <h2 className="text-lg font-bold">Product shipping</h2>
      <p className="mb-4 mt-1 text-sm text-slate-600">
        {shipping.usable
          ? "Ready for shipping"
          : "Actual packed measurements needed"}{" "}
        · Seller source: {shipping.source ?? "legacy"}. Review the final packed
        product. Clothing uses actual folded-bag dimensions and thickness; no
        imaginary box or extra allowance.
      </p>
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Select
          label="Actual packaging type"
          value={packagingType}
          options={[
            { value: "", label: "Choose actual packaging" },
            ...packagingOptions,
          ]}
          disabled={disabled || busy}
          onChange={(value) => {
            setVerify(false);
            setPackagingType(value as typeof packagingType);
          }}
        />
        {packagingType === "custom" && (
          <Field
            label="Custom packaging description"
            maxLength={120}
            value={description}
            disabled={disabled || busy}
            onChange={(event) => {
              setVerify(false);
              setDescription(event.target.value);
            }}
          />
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {shippingFields.map((field) => (
          <Field
            key={field.name}
            label={field.label}
            type="number"
            min={field.step}
            max={field.max}
            step={field.step}
            value={draft[field.name]}
            disabled={disabled || busy}
            onChange={(event) => {
              setVerify(false);
              setDraft((current) => ({
                ...current,
                [field.name]: event.target.value,
              }));
            }}
          />
        ))}
      </div>
      {error && <Notice error>{error}</Notice>}
      <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={verify}
          disabled={disabled || busy}
          onChange={(event) => setVerify(event.target.checked)}
        />
        I verified these final packed measurements and packaging.
      </label>
      <div className="mt-4 flex gap-3">
        <Button disabled={disabled || busy} onClick={() => void save()}>
          {busy ? "Saving…" : "Save packed measurements"}
        </Button>
        {error && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void refresh()}
          >
            Refresh
          </Button>
        )}
      </div>
    </Card>
  );
}
