"use client";
import Link from "next/link";
import { useState } from "react";
import { Package, Plus } from "lucide-react";
import styles from "../layout/seller-screens.module.css";
import { useAuth } from "../../auth/auth-provider";
import { useSellerProducts, useSetSellerProductStatus } from "./use-products";
import { useProductLifecycle } from "./use-product-lifecycle";
import { useUrlState } from "../../../lib/hooks/use-url-state";
import { money } from "../../../lib/format";
import { moderationLabel } from "../../../lib/products/moderation";
import {
  Badge,
  Button,
  Field,
  Heading,
  Notice,
  QueryState,
  Select,
} from "../../../components/ui";
import { ConfirmButton } from "../../../components/confirm-button";

export function SellerProductsScreen() {
  const { user } = useAuth();
  const url = useUrlState();
  const archived = url.get("archived") === "true";
  const filter = url.get("filter", "all");
  const search = url.get("search");
  const sort = url.get("sort", "default");
  const query = useSellerProducts(user?.id, archived);
  const lifecycle = useProductLifecycle(user?.id);
  const status = useSetSellerProductStatus(user?.id);
  const [error, setError] = useState("");
  const products = query.data?.pages.flatMap((page) => page.products) ?? [];
  const enabled = query.data?.pages[0]?.lifecycleEnabled === true;
  const readOnly = user?.reviewer === true && !user.reviewerFullAccess;
  const visible = products
    .filter(
      (product) =>
        (archived ||
          filter === "all" ||
          (filter === "pending"
            ? product.moderationStatus === "pending" ||
              !product.moderationStatus
            : filter === "rejected"
              ? product.moderationStatus === "rejected"
              : filter === "listed"
                ? product.active && !!product.approvedVersion
                : !product.active)) &&
        `${product.name} ${product.category} ${product.customCategory ?? ""} ${product.brand ?? ""}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "price-low"
          ? a.price - b.price
          : sort === "price-high"
            ? b.price - a.price
            : 0,
    );
  return (
    <>
      {["created", "updated"].includes(url.get("saved")) && (
        <Notice>
          Product {url.get("saved") === "created" ? "saved" : "updated"}{" "}
          successfully. Changes requiring approval are submitted for review.
        </Notice>
      )}
      <Heading
        title={archived ? "Archived products" : "Your products"}
        description={`${query.data?.pages[0]?.total ?? 0} products in your catalogue`}
        actions={
          !readOnly && (
            <Link
              prefetch={false}
              href="/seller/products/new"
              className={styles.primaryLink}
            >
              <Plus size={15} aria-hidden="true" /> Add product
            </Link>
          )
        }
      />
      <div className={styles.toolbar}>
        <Field
          label="Search your products"
          placeholder="Product name, category or brand"
          value={search}
          onChange={(event) => url.set({ search: event.target.value }, true)}
        />
        <Select
          label="Listing filter"
          value={filter}
          onChange={(value) => url.set({ filter: value })}
          options={[
            { value: "all", label: "All products" },
            { value: "listed", label: "Listed" },
            { value: "hidden", label: "Hidden" },
            { value: "pending", label: "Pending review" },
            { value: "rejected", label: "Rejected" },
          ]}
        />
        {enabled && (
          <Select
            label="Catalogue view"
            value={String(archived)}
            onChange={(value) =>
              url.set({ archived: value === "true" ? "true" : null })
            }
            options={[
              { value: "false", label: "Current" },
              { value: "true", label: "Archived" },
            ]}
          />
        )}
        <Select
          label="Sort loaded products"
          value={sort}
          onChange={(value) => url.set({ sort: value })}
          options={[
            { value: "default", label: "Default order" },
            { value: "name", label: "Name: A to Z" },
            { value: "price-low", label: "Price: low to high" },
            { value: "price-high", label: "Price: high to low" },
          ]}
        />
      </div>
      {query.data && (
        <p className={styles.filterNote}>
          {visible.length} shown of {query.data.pages[0]?.total ?? 0} products.
          Search and sorting apply to loaded products.
        </p>
      )}
      {error && <Notice error>{error}</Notice>}
      <QueryState
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
      />
      <div className={styles.panel}>
        {!!visible.length && (
          <div
            className={`${styles.listHeader} ${styles.productColumns}`}
            aria-hidden="true"
          >
            <span>Product</span>
            <span>Price</span>
            <span>Stock</span>
            <span>Listing status</span>
          </div>
        )}
        {visible.map((product) => (
          <section key={product.id} className={styles.productRow}>
            <div className={`${styles.productGrid} ${styles.productColumns}`}>
              <div className={styles.identity}>
                <span className={styles.thumbnail}>
                  {product.coverImage && (
                    <img
                      src={product.coverImage}
                      alt=""
                      loading="lazy"
                      width={52}
                      height={62}
                      decoding="async"
                    />
                  )}
                  {!product.coverImage && (
                    <Package size={22} aria-hidden="true" />
                  )}
                </span>
                <div className={styles.name}>
                  <h2>{product.name}</h2>
                  <p className="my-2 text-sm">
                    {product.category}
                    {product.customCategory && ` · ${product.customCategory}`}
                  </p>
                  {product.sku && <p>SKU: {product.sku}</p>}
                </div>
              </div>
              <div>
                <p className={styles.amount}>{money(product.price)}</p>
                <p className={styles.muted}>MRP {money(product.mrp)}</p>
              </div>
              <div className={styles.stock} data-empty={product.stock === 0}>
                {product.stock} <small>available</small>
                {!!product.exchangeReserved && (
                  <p className={styles.muted}>
                    {product.exchangeReserved} reserved for exchanges
                  </p>
                )}
              </div>
              <div className={styles.productStatus}>
                <Badge>{moderationLabel(product)}</Badge>
              </div>
            </div>
            {product.rejectionReason && (
              <p className={styles.rejection}>{product.rejectionReason}</p>
            )}
            <div className={styles.productActions}>
              {!product.archivedAt && (
                <>
                  <Link
                    prefetch={false}
                    href={`/seller/products/${product.id}/edit`}
                    className={styles.outlineLink}
                  >
                    {readOnly ? "View product" : "Edit product"}
                  </Link>
                  <Link
                    prefetch={false}
                    href={`/seller/products/${product.id}/inventory`}
                    className={styles.outlineLink}
                  >
                    Manage stock
                  </Link>
                  {!readOnly && (
                    <Button
                      variant="secondary"
                      disabled={status.isPending || !!lifecycle.pendingId}
                      onClick={async () => {
                        setError("");
                        try {
                          await status.mutateAsync({
                            id: product.id,
                            active: !product.active,
                          });
                        } catch (cause) {
                          setError(
                            cause instanceof Error
                              ? cause.message
                              : "Could not update status.",
                          );
                        }
                      }}
                    >
                      {product.active ? "Make inactive" : "Make active"}
                    </Button>
                  )}
                </>
              )}
              {!readOnly && enabled && (
                <ConfirmButton
                  label={product.archivedAt ? "Restore product" : "Archive"}
                  title={
                    product.archivedAt ? "Restore product?" : "Archive product?"
                  }
                  message={
                    product.archivedAt
                      ? `Return ${product.name} to your catalogue with its previous listing status?`
                      : `Hide ${product.name} and move it to Archived? Existing orders and returns remain unchanged.`
                  }
                  disabled={!!lifecycle.pendingId || status.isPending}
                  onConfirm={async () => {
                    await lifecycle.run(
                      product.id,
                      product.archivedAt ? "restore" : "archive",
                    );
                  }}
                />
              )}
              {!readOnly && product.canDelete && (
                <ConfirmButton
                  label="Delete"
                  title="Delete product?"
                  danger
                  message={`Permanently remove ${product.name}? Products linked to orders or reservations cannot be deleted.`}
                  disabled={!!lifecycle.pendingId || status.isPending}
                  onConfirm={async () => {
                    await lifecycle.run(product.id, "delete");
                  }}
                />
              )}
            </div>
          </section>
        ))}
        {!visible.length && query.isSuccess && (
          <div className={styles.empty}>
            <Package size={30} aria-hidden="true" />
            <h2>
              {search || filter !== "all"
                ? "No matching products"
                : "Your catalogue starts here"}
            </h2>
            <p>
              {search || filter !== "all"
                ? "Try another filter or search term."
                : "Add your first product when you are ready."}
            </p>
          </div>
        )}
      </div>
      {query.hasNextPage && (
        <Button
          className="mt-6"
          variant="secondary"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          Load more products
        </Button>
      )}
    </>
  );
}
