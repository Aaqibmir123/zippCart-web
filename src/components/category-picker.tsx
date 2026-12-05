"use client";
import { Button, Field, Notice, Select } from "./ui";
import {
  placementError,
  placementSummary,
  existingProductType,
  normalizeProductTypeName,
  type ProductTypeRequest,
} from "../lib/products/category-placement";
import {
  categoryPath,
  useCategoryTaxonomy,
} from "../lib/products/category-taxonomy";

export function CategoryPicker({
  category,
  value,
  onChange,
  disabled,
  request,
}: {
  category: string;
  value: string;
  onChange: (id: string, request?: ProductTypeRequest | null) => void;
  disabled?: boolean;
  request?: ProductTypeRequest | null;
}) {
  const query = useCategoryTaxonomy(!!category);
  if (!category) return null;
  if (query.isPending) return <Notice>Loading subcategories...</Notice>;
  if (query.isError)
    return (
      <div className="space-y-3">
        <Notice error>
          Could not load subcategories. Your current assignment is unchanged.
        </Notice>
        <Button
          variant="secondary"
          disabled={disabled || query.isFetching}
          onClick={() => void query.refetch()}
        >
          Retry subcategories
        </Button>
      </div>
    );
  const nodes = (query.data?.categories ?? []).filter(
    (node) => node.legacyCategory === category,
  );
  const root = nodes.find((node) => node.parentId === null);
  const path = categoryPath(nodes, request?.parentId ?? value);
  if (value && !path.length)
    return (
      <Notice>
        The saved subcategory is currently unavailable. Its assignment will be
        preserved when you save.
      </Notice>
    );
  if (!root)
    return (
      <Notice>
        Subcategories are not available for this category. Products remain
        accessible through Shop All.
      </Notice>
    );
  const audiences = nodes
    .filter((node) => node.parentId && Number.isInteger(node.customerPosition))
    .sort((a, b) => a.customerPosition! - b.customerPosition!);
  const audience = path.findIndex((node) =>
    Number.isInteger(node.customerPosition),
  );
  const parents = audiences.length
    ? [root, ...(audience >= 0 ? path.slice(audience) : [])]
    : path.length
      ? path
      : [root];
  return (
    <div className="space-y-4">
      {parents.map((parent, index) => {
        const children = (
          parent.id === root.id && audiences.length
            ? audiences
            : nodes.filter((node) => node.parentId === parent.id)
        ).sort(
          (a, b) => a.position - b.position || a.name.localeCompare(b.name),
        );
        const audiencePicker = parent.id === root.id && audiences.length > 0;
        if (
          !children.length &&
          parent.id !== root.id &&
          !Number.isInteger(parent.customerPosition)
        )
          return null;
        const custom = request?.parentId === parent.id;
        const duplicate = custom
          ? existingProductType(nodes, request)
          : undefined;
        return (
          <div key={parent.id} className="space-y-3">
            <Select
              searchable={!audiencePicker}
              label={
                parent.id === root.id && audiences.length
                  ? "Who is this product for?"
                  : `${parent.name}: product type`
              }
              value={
                custom
                  ? "__add_product_type__"
                  : (parents[index + 1]?.id ??
                    (!children.length && value === root.id ? root.id : ""))
              }
              options={[
                {
                  value: "",
                  label:
                    parent.id === root.id && audiences.length
                      ? "Choose customer group"
                      : "Choose product type",
                },
                ...children.map((node) => ({
                  value: node.id,
                  label: node.name,
                })),
                ...(!children.length && parent.id === root.id
                  ? [{ value: root.id, label: root.name }]
                  : []),
                ...(!audiencePicker
                  ? [
                      {
                        value: "__add_product_type__",
                        label: "Other – Add product type",
                        pinned: true,
                      },
                    ]
                  : []),
              ]}
              disabled={disabled}
              onChange={(id) =>
                id === "__add_product_type__"
                  ? onChange("", { parentId: parent.id, name: "" })
                  : onChange(id, null)
              }
            />
            {custom && (
              <div className="rounded-xl border border-purple-100 bg-purple-50/40 p-4">
                <Field
                  label="New product type"
                  id="product-productTypeRequest"
                  required
                  maxLength={80}
                  placeholder="e.g. Sweatshirt or Cargo Pants"
                  value={request.name}
                  disabled={disabled}
                  onChange={(event) =>
                    onChange("", { ...request, name: event.target.value })
                  }
                  onBlur={() =>
                    onChange("", {
                      ...request,
                      name: normalizeProductTypeName(request.name),
                    })
                  }
                  error={
                    request.name
                      ? (placementError(
                          nodes,
                          category,
                          null,
                          "confirmed",
                          request,
                        ) ?? undefined)
                      : undefined
                  }
                />
                {duplicate ? (
                  <Button
                    variant="secondary"
                    disabled={disabled}
                    onClick={() => onChange(duplicate.id, null)}
                  >
                    Use existing {duplicate.name}
                  </Button>
                ) : (
                  <p className="mt-2 text-xs text-slate-600">
                    Admin will review this type under {parent.name} before it
                    becomes reusable.
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}
      <p className="text-sm text-slate-600">
        {placementSummary(nodes, value || null, "confirmed", request)}
      </p>
      {!!value && placementError(nodes, category, value, "confirmed") && (
        <Notice error>
          {placementError(nodes, category, value, "confirmed")}
        </Notice>
      )}
    </div>
  );
}
