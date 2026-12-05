"use client";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "../../auth/auth-provider";
import type { SellerProduct } from "../../../lib/contracts/product";
import { ProductVariants } from "./product-variants";
import {
  Button,
  Card,
  Field,
  Notice,
  Select,
  TextArea,
  Check,
} from "../../../components/ui";
import { ProductPreview } from "../../../components/product-preview";
import { ProductPhotos } from "./product-photos";
import { ProductShippingFields } from "./product-shipping-fields";
import { PlacementFields } from "./placement-fields";
import { useProductEditor } from "./use-product-editor";
import styles from "./product-form.module.css";
import { productCategories } from "./product-model";

export function ProductForm({ product }: { product?: SellerProduct }) {
  const { user } = useAuth();
  const state = useProductEditor(user?.id, product);
  const [showApproved, setShowApproved] = useState(false);
  const hasVariants = !!(state.colors.length || state.sizes.length);
  const placeholders: Partial<Record<keyof typeof state.fields, string>> = {
    name: "e.g. Cotton crew-neck shirt",
    brand: "Brand name",
    sku: "Your product code",
    price: "e.g. 500",
    mrp: "e.g. 699",
    stock: "Available units",
    customCategory: "e.g. Books",
  };
  function field(
    key: keyof Omit<typeof state.fields, "productTypeRequest">,
    label: string,
    maxLength = 100,
  ) {
    return (
      <Field
        label={label}
        value={state.fields[key]}
        onChange={(event) =>
          state.setFields((previous) => ({
            ...previous,
            [key]: event.target.value,
          }))
        }
        id={`product-${key}`}
        error={state.fieldErrors[key]}
        required={["name", "price", "mrp", "stock"].includes(key)}
        minLength={key === "name" ? 2 : undefined}
        maxLength={maxLength}
        placeholder={placeholders[key]}
        inputMode={
          ["price", "mrp", "stock"].includes(key) ? "decimal" : undefined
        }
        disabled={state.busy}
      />
    );
  }
  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void state.save();
      }}
    >
      <Link
        prefetch={false}
        className={styles.backLink}
        href="/seller/products"
      >
        ← Products
      </Link>
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>PRODUCT CATALOGUE</p>
          <h1>{product ? "Edit product" : "Add a product"}</h1>
        </div>
      </div>
      {product && (
        <Card className={styles.moderation}>
          <p className="text-sm font-semibold capitalize">
            {product.moderationStatus ?? "legacy"}
          </p>
          {product.rejectionReason && (
            <Notice error>{product.rejectionReason}</Notice>
          )}
          <p className="text-sm text-slate-500">
            Content changes need approval. Stock updates immediately when sizes
            and colors are unchanged.
          </p>
          {product.publicVersion && (
            <Button
              variant="secondary"
              onClick={() => setShowApproved(!showApproved)}
            >
              {showApproved ? "Hide approved version" : "View approved version"}
            </Button>
          )}
        </Card>
      )}
      {showApproved && product?.publicVersion && (
        <ProductPreview
          title="Approved public version"
          product={product.publicVersion}
        />
      )}
      <div className="space-y-4">
        {state.error && <Notice error>{state.error}</Notice>}

        <Card>
          <h2 className={styles.sectionTitle}>Basic information</h2>
          <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
            {field("name", "Product name")}
            <Select
              label="Category"
              id="product-category"
              required
              error={state.fieldErrors.category}
              value={state.fields.category}
              onChange={(value) =>
                state.setFields((previous) => ({
                  ...previous,
                  category: value,
                  productTypeRequest: null,
                  categoryId:
                    value === previous.category ? previous.categoryId : "",
                  customCategory:
                    value === "Other" ? previous.customCategory : "",
                }))
              }
              options={[
                { value: "", label: "Choose category" },
                ...productCategories.map((value) => ({
                  value,
                  label:
                    value === "Fashion" ? "Fashion (clothing & shoes)" : value,
                })),
              ]}
              disabled={state.busy}
            />
            {state.fields.category === "Other" &&
              !state.fields.categoryId &&
              !state.fields.productTypeRequest &&
              field("customCategory", "Custom category name (Other only)", 60)}
            <div
              className="sm:col-span-2"
              id="product-categoryId"
              tabIndex={-1}
            >
              {state.fieldErrors.categoryId && (
                <Notice error>{state.fieldErrors.categoryId}</Notice>
              )}
              <PlacementFields
                category={state.fields.category}
                value={state.fields.categoryId}
                request={state.fields.productTypeRequest}
                status={
                  state.fields.categoryPlacement ?? "needs-classification"
                }
                onChange={(categoryId, categoryPlacement, productTypeRequest) =>
                  state.setFields((previous) => ({
                    ...previous,
                    categoryId,
                    categoryPlacement,
                    productTypeRequest: productTypeRequest ?? null,
                  }))
                }
                disabled={state.busy}
                compact
              />
            </div>
            {field("brand", "Brand (optional)", 80)}
            {field("sku", "SKU / Product code (optional)", 60)}
            <div className="sm:col-span-2">
              <TextArea
                label="Description"
                id="product-description"
                error={state.fieldErrors.description}
                value={state.fields.description}
                onChange={(value) =>
                  state.setFields((previous) => ({
                    ...previous,
                    description: value,
                  }))
                }
                maxLength={1000}
                disabled={state.busy}
                required
              />
            </div>
          </div>
        </Card>

        <ProductPhotos state={state} />
        <Card>
          <h2 className={styles.sectionTitle}>Pricing & inventory</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {field("price", "Selling price (₹)", 10)}
            {field("mrp", "MRP (₹)", 10)}
            {!hasVariants && field("stock", "Stock quantity", 7)}
          </div>
          {!!product?.exchangeReserved && (
            <p className="mt-4 text-sm text-orange-800">
              {product.exchangeReserved} units reserved for exchanges. Keep
              sizes/colors unchanged until reservations clear.
            </p>
          )}
          <p className="mt-3 text-sm text-slate-600">
            {discountLabel(state.fields.price, state.fields.mrp)}
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Check
              label="Cash on delivery available"
              checked={state.shipping.codAvailable}
              onChange={(codAvailable) =>
                state.setShipping({ ...state.shipping, codAvailable })
              }
              disabled={state.busy}
            />
            <Check
              label="Active listing (visible after approval)"
              checked={state.active}
              onChange={state.setActive}
              disabled={state.busy}
            />
          </div>
        </Card>
        <ProductVariants state={state} />
        <ProductShippingFields
          value={state.shipping}
          onChange={state.setShipping}
          disabled={state.busy}
          legacy={!!product && !product.shipping?.profile}
          suggestion={state.suggestedPackaging}
          shipping={product?.shipping}
        />
        <div className={styles.footer}>
          <p className="text-xs text-slate-500">
            {state.placementPreview} Content changes are submitted for approval.
          </p>
          <Button type="submit" disabled={state.busy}>
            {state.busy
              ? "Saving..."
              : product
                ? "Update Product"
                : "Save Product"}
          </Button>
        </div>
      </div>
    </form>
  );
}
function discountLabel(price: string, mrp: string) {
  const selling = Math.round(Number(price) * 100),
    retail = Math.round(Number(mrp) * 100);
  return selling > 0 && retail >= selling
    ? `${Math.round(((retail - selling) * 100) / retail)}% discount`
    : "Discount is calculated from MRP and selling price.";
}
