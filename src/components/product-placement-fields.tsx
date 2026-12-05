"use client";
import { Notice } from "./ui";
import type {
  CategoryPlacement,
  ProductTypeRequest,
} from "../lib/products/category-placement";
import { CategoryPicker } from "./category-picker";

export function PlacementFields({
  category,
  value,
  status,
  onChange,
  disabled,
  compact = false,
  request,
}: {
  category: string;
  value: string;
  status: CategoryPlacement;
  onChange: (
    id: string,
    status: CategoryPlacement,
    request?: ProductTypeRequest | null,
  ) => void;
  disabled?: boolean;
  compact?: boolean;
  request?: ProductTypeRequest | null;
}) {
  return (
    <div className="space-y-4">
      <fieldset
        disabled={disabled}
        className={compact ? "grid gap-2 sm:grid-cols-2" : "space-y-3"}
      >
        <legend className="mb-3 font-semibold">
          Where should customers find this product?
        </legend>
        {(["confirmed", "needs-classification"] as const).map((item) => (
          <label
            key={item}
            className={
              compact
                ? `flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2.5 text-sm ${status === item ? "border-purple-200 bg-purple-50/50 text-purple-900" : "border-slate-200 bg-white text-slate-600"}`
                : "flex items-center gap-3 rounded-xl bg-purple-50 p-3"
            }
          >
            <input
              type="radio"
              checked={status === item}
              onChange={() =>
                onChange(
                  item === "needs-classification" ? "" : value,
                  item,
                  null,
                )
              }
            />
            {item === "confirmed"
              ? "I know the correct customer category"
              : "Ask admin to confirm the category"}
          </label>
        ))}
      </fieldset>
      {category === "Other" && !compact && (
        <Notice>
          Selling clothing or shoes? Choose Fashion in Category above. Other has
          its own product types, such as books. Use Other – Add product type in
          the appropriate branch to request a missing type for Admin approval.
        </Notice>
      )}
      {category === "Fashion" && status === "confirmed" && !compact && (
        <p className="text-sm text-slate-600">
          Choose who the product is for, then its type. For example: Men → Shoes
          or Women → Clothing → Jackets. Use the product information you can
          confirm.
        </p>
      )}
      {status === "confirmed" ? (
        <CategoryPicker
          category={category}
          value={value}
          request={request}
          onChange={(id, request) => onChange(id, "confirmed", request)}
          disabled={disabled}
        />
      ) : compact ? (
        <p className="text-xs leading-5 text-slate-500">
          Admin will confirm placement. Approved products remain available in
          Shop All.
        </p>
      ) : (
        <Notice>
          You can submit this product for review without choosing a subcategory.
          After approval, customers can find it in Shop All. It will not appear
          in a specific customer category until its placement is confirmed. Do
          not guess who it is for from names, photos or sizes.
        </Notice>
      )}
    </div>
  );
}
