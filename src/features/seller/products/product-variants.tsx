"use client";
import { Button, Field, Card, Select, Notice } from "../../../components/ui";
import {
  sizeGroups,
  sizeModes,
  variantRows,
  type SizeMode,
} from "./product-model";
import type { useProductEditor } from "./use-product-editor";
import styles from "./product-form.module.css";
export function ProductVariants({
  state,
}: {
  state: ReturnType<typeof useProductEditor>;
}) {
  const rows = variantRows(state.colors, state.sizes);
  const hasVariants = !!(state.colors.length || state.sizes.length);
  return (
    <Card>
      <h2 className={styles.sectionTitle}>Product variants</h2>
      {(state.fieldErrors.colors ||
        state.fieldErrors.variantStock ||
        state.fieldErrors.sizes) && (
        <Notice error>
          {state.fieldErrors.colors ||
            state.fieldErrors.variantStock ||
            state.fieldErrors.sizes}
        </Notice>
      )}
      <p className="text-sm text-slate-500">
        Add sizes and colors only when applicable. Stock is entered once for
        each variant.
      </p>
      <div className="mt-5 border-t border-slate-100 pt-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Sizes</h3>
        <div className="max-w-sm">
          <Select
            label="Size options"
            value={state.sizeMode}
            onChange={(value) => state.setSizeMode(value as SizeMode)}
            options={sizeModes.map((value, index) => ({
              value,
              label: [
                "No size",
                "Adult clothing",
                "Kids clothing",
                "Footwear: UK/India",
                "Footwear: EU",
                "Custom sizes",
              ][index],
            }))}
            disabled={state.busy}
          />
        </div>
      </div>
      {state.sizeMode === "none" && !!state.sizes.length && (
        <p className="mt-3 text-sm text-orange-800">
          Remove selected sizes below to use no-size stock.
        </p>
      )}
      {sizeGroups(state.sizeMode).map((group) => (
        <div key={group.label} className="mt-5">
          <h3 className="mb-2 text-xs font-semibold text-slate-500">
            {group.label}
          </h3>
          <div className={styles.sizeOptions}>
            {group.values.map((value) => (
              <Button
                key={value}
                className={styles.sizeOption}
                aria-pressed={state.sizes.some(
                  (size) => size.toLowerCase() === value.toLowerCase(),
                )}
                variant={
                  state.sizes.some(
                    (size) => size.toLowerCase() === value.toLowerCase(),
                  )
                    ? "primary"
                    : "secondary"
                }
                disabled={state.busy}
                onClick={() => state.toggleSize(value)}
              >
                {value}
              </Button>
            ))}
          </div>
        </div>
      ))}
      {state.sizeMode === "custom" && (
        <div className={styles.inputAction}>
          <Field
            label="Custom size"
            value={state.customSize}
            onChange={(event) => state.setCustomSize(event.target.value)}
            maxLength={30}
            placeholder="e.g. Free size"
            disabled={state.busy}
          />
          <Button disabled={state.busy} onClick={state.addCustomSize}>
            Add size
          </Button>
        </div>
      )}
      {!!state.sizes.length && (
        <div className={styles.selectedSizes}>
          <h3 className="mb-2 text-xs font-semibold text-slate-500">
            Selected sizes · {state.sizes.length}
          </h3>
          <div className="flex flex-wrap gap-2">
            {state.sizes.map((size) => (
              <Button
                key={size}
                variant="secondary"
                className={styles.selectedSize}
                aria-label={`Remove size ${size}`}
                disabled={state.busy}
                onClick={() => state.toggleSize(size)}
              >
                {size} ×
              </Button>
            ))}
          </div>
        </div>
      )}
      {state.sizeMode.startsWith("footwear") && (
        <p className="mt-4 text-sm text-slate-600">
          UK/India and EU sizes are different. Choose the labels used on your
          product.
        </p>
      )}
      <h2 className={styles.sectionTitle}>Colors & variant stock</h2>
      {!state.colors.length && (
        <p className="mb-3 text-sm text-slate-500">
          Add colors only if this product has color options.
        </p>
      )}
      <div className={styles.colorGrid}>
        {state.colors.map((color, index) => (
          <div key={index} className={styles.colorRow}>
            <Field
              label={`Color ${index + 1} name`}
              value={color.name}
              onChange={(event) => state.renameColor(index, event.target.value)}
              error={state.fieldErrors.colors}
              maxLength={40}
              placeholder="e.g. Navy blue"
              disabled={state.busy}
            />
            <Button
              variant="secondary"
              aria-label={`Remove color ${index + 1}`}
              disabled={state.busy}
              onClick={() =>
                state.setColors((previous) =>
                  previous.filter((_, position) => position !== index),
                )
              }
            >
              Remove
            </Button>
          </div>
        ))}
      </div>
      {state.colors.length < 8 && (
        <Button
          className="mt-4"
          variant="secondary"
          disabled={
            state.busy || state.colors.some((color) => !color.name.trim())
          }
          onClick={() =>
            state.setColors((previous) => [
              ...previous,
              { name: "", images: [] },
            ])
          }
        >
          Add color
        </Button>
      )}
      {hasVariants && (
        <div
          className={styles.variantStock}
          id="product-variantStock"
          tabIndex={-1}
        >
          <div className={styles.stockHeader}>
            <h3>Stock per variant</h3>
            <span>
              {rows.length} {rows.length === 1 ? "variant" : "variants"}
            </span>
          </div>
          <div className={styles.stockRows}>
            {rows.map((row) => (
              <Field
                key={row.key}
                label={`Stock ${row.color} ${row.size}`}
                value={state.quantities[row.key] ?? ""}
                onChange={(event) =>
                  state.setQuantities((previous) => ({
                    ...previous,
                    [row.key]: event.target.value,
                  }))
                }
                type="number"
                min={0}
                max={1000000}
                step={1}
                required
                aria-invalid={!!state.fieldErrors.variantStock}
                inputMode="numeric"
                placeholder="Units"
                maxLength={7}
                disabled={state.busy}
              />
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
