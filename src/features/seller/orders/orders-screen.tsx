"use client";
import Link from "next/link";
import { useState } from "react";
import { RefreshCw, Search, ShoppingBag } from "lucide-react";
import { useSellerOrders } from "./use-seller-orders";
import { SellerOrderList } from "./order-list";
import {
  operationsOptions,
  groupOptions,
  type OperationsQueue,
} from "../../../lib/contracts/operations";
import { useUrlState } from "../../../lib/hooks/use-url-state";
import {
  Button,
  Field,
  Heading,
  QueryState,
  Select,
} from "../../../components/ui";
import styles from "../layout/seller-screens.module.css";

export function SellerOrdersScreen() {
  const url = useUrlState();
  const queue = url.get("queue", "all") as OperationsQueue;
  const query = useSellerOrders(queue);
  const [search, setSearch] = useState("");
  const orders = query.data?.pages.flatMap((page) => page.orders) ?? [];
  const normalized = search.trim().toLowerCase().replace(/^#/, "");
  const visible = orders.filter((order) =>
    `${order.id} ${order.customer} ${order.items.map((item) => item.name).join(" ")}`
      .toLowerCase()
      .includes(normalized),
  );
  const counts = query.data?.pages[0]?.queues;
  return (
    <>
      <Heading
        title="Customer orders"
        description="Manage orders, preparation and fulfilment."
        actions={
          <Button
            variant="secondary"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh orders
          </Button>
        }
      />
      <nav
        aria-label="Order views"
        className={`${styles.tabs} ${styles.section}`}
      >
        {groupOptions.map((option) => (
          <Link
            key={option.key}
            href={`/seller/orders?queue=${option.key}`}
            prefetch={false}
            aria-current={queue === option.key ? "page" : undefined}
            className={styles.tab}
          >
            {option.label}
            <span>{counts?.[option.key] ?? "—"}</span>
          </Link>
        ))}
      </nav>
      <div className={styles.toolbar}>
        <Field
          label="Search loaded orders"
          id="seller-order-search"
          name="orderSearch"
          placeholder="Order ID, customer or product"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select
          label="Order queue"
          id="seller-order-queue"
          value={queue}
          onChange={(value) => {
            setSearch("");
            url.set({ queue: value });
          }}
          options={[...groupOptions, ...operationsOptions].map((option) => ({
            value: option.key,
            label: `${option.label} (${counts?.[option.key] ?? "…"})`,
          }))}
        />
      </div>
      {query.data && (
        <p className={styles.filterNote}>
          {visible.length} shown · {query.data.pages[0]?.total ?? 0} orders in
          this queue{normalized ? " · Search applies to loaded orders" : ""}
        </p>
      )}
      <QueryState
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
      />
      {!!visible.length && <SellerOrderList orders={visible} />}
      {!visible.length && query.isSuccess && (
        <div className={`${styles.panel} ${styles.empty}`}>
          {normalized ? (
            <Search size={30} aria-hidden="true" />
          ) : (
            <ShoppingBag size={30} aria-hidden="true" />
          )}
          <h2>
            {normalized ? "No matching orders" : "No orders in this view"}
          </h2>
          <p>
            {normalized
              ? "Try another search or load more orders."
              : "New orders will appear here when customers place them."}
          </p>
        </div>
      )}
      {query.hasNextPage && (
        <Button
          className="mt-5"
          variant="secondary"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "Loading orders…" : "Load more orders"}
        </Button>
      )}
    </>
  );
}
