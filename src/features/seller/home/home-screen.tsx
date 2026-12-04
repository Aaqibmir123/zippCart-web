"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../auth/auth-provider";
import { useSellerSession } from "../session/seller-access";
import { useSellerOrders } from "../orders/use-seller-orders";
import { SellerOrderList } from "../orders/order-list";
import {
  ArrowUpRight,
  Package,
  ShoppingBag,
  Store,
  Wallet,
  CheckCheck,
} from "lucide-react";
import styles from "../layout/seller-screens.module.css";
import overview from "./overview.module.css";
import { useSellerProducts } from "../products/use-products";
import { storeApi } from "../store/store-api";
import { operationsOptions } from "../../../lib/contracts/operations";
import { SellerPayoutOverview } from "../earnings/payout-overview";
import { money } from "../../../lib/format";
import { StockAlerts } from "../../../components/stock-alerts";
import { Button, Heading, Notice, QueryState } from "../../../components/ui";
export function SellerHomeScreen() {
  const { user } = useAuth();
  const session = useSellerSession();
  const client = useQueryClient();
  const orders = useSellerOrders();
  const products = useSellerProducts(user?.id);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const store = session.data?.store;
  const first = orders.data?.pages[0];
  const readOnly = user?.reviewer && !user.reviewerFullAccess;
  const hiddenAmounts =
    readOnly || first?.orders.some((order) => order.reviewerRedacted);
  const stats = [
    {
      label: "Active orders",
      value: first?.queues.active,
      href: "/seller/orders?queue=active",
      icon: ShoppingBag,
      note: "Orders to fulfil",
    },
    {
      label: "Order value",
      value: hiddenAmounts
        ? "Hidden"
        : first
          ? money(first.summary.orderValue)
          : undefined,
      href: "/seller/orders?queue=all",
      icon: Wallet,
      note: "Across all your orders",
    },
    {
      label: "Delivered",
      value: first?.queues.delivered,
      href: "/seller/orders?queue=delivered",
      icon: CheckCheck,
      note: "Delivered orders",
    },
    {
      label: "Products",
      value: products.data?.pages[0]?.total,
      href: "/seller/products",
      icon: Package,
      note: products.isError ? "Catalogue unavailable" : "Your catalogue",
    },
  ];
  return (
    <>
      <Heading
        title="Store overview"
        description="Your business, at a glance."
        actions={
          !readOnly && (
            <Link
              href="/seller/products/new"
              prefetch={false}
              className={styles.primaryLink}
            >
              <Package size={15} aria-hidden="true" />
              Add product
            </Link>
          )
        }
      />
      {store && (
        <div className={overview.availability}>
          <span className={overview.availabilityIcon}>
            <Store size={18} aria-hidden="true" />
          </span>
          <div className={overview.availabilityText}>
            <h2 className="font-bold">
              {store.isOpen ? "Store is open" : "Store is closed"}
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              {store.isOpen ? "Accepting new orders" : "New orders are paused"}
            </p>
          </div>
          <Button
            role="switch"
            aria-label="Store availability"
            aria-checked={store.isOpen}
            disabled={busy}
            onClick={async () => {
              if (lock.current) return;
              lock.current = true;
              setBusy(true);
              setError("");
              try {
                const result = await storeApi.setAvailability(!store.isOpen);
                client.setQueryData(["seller-session", user?.id], result);
              } catch (cause) {
                setError(
                  cause instanceof Error
                    ? cause.message
                    : "Could not update availability.",
                );
              } finally {
                lock.current = false;
                setBusy(false);
              }
            }}
          >
            {busy
              ? "Updating…"
              : store.isOpen
                ? "Pause new orders"
                : "Open store"}
          </Button>
          {error && <Notice error>{error}</Notice>}
        </div>
      )}
      <QueryState
        pending={orders.isPending}
        error={orders.error}
        retry={() => void orders.refetch()}
      />
      <div className={overview.stats}>
        {stats.map(({ label, value, href, icon: Icon, note }) => (
          <Link
            key={label}
            href={href}
            prefetch={false}
            className={overview.stat}
          >
            <span className={overview.statLabel}>{label}</span>
            <Icon size={18} className={overview.statIcon} aria-hidden="true" />
            <strong className={overview.statValue}>{value ?? "—"}</strong>
            <span className={overview.statFoot}>{note}</span>
          </Link>
        ))}
      </div>
      <nav aria-label="Order status shortcuts" className={overview.queueLinks}>
        {operationsOptions.map((option) => (
          <Link
            key={option.key}
            href={`/seller/orders?queue=${option.key}`}
            prefetch={false}
            className={overview.queueLink}
          >
            {option.label}
            <b>{first?.queues[option.key] ?? "—"}</b>
          </Link>
        ))}
      </nav>
      <div className={styles.section}>
        <SellerPayoutOverview />
      </div>
      <div className={styles.split}>
        <section>
          <div className={styles.panelHeading}>
            <div>
              <h2>Recent orders</h2>
              <p>The latest orders from your store</p>
            </div>
            <Link
              prefetch={false}
              href="/seller/orders"
              className={styles.link}
            >
              All orders <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
          {!!first?.orders.length && (
            <SellerOrderList orders={first.orders.slice(0, 3)} />
          )}
          {orders.isSuccess && !first?.orders.length && (
            <div className={`${styles.panel} ${styles.empty}`}>
              <ShoppingBag size={30} aria-hidden="true" />
              <h2>Your first order starts here</h2>
              <p>Customer orders will appear here.</p>
            </div>
          )}
        </section>
        <StockAlerts />
      </div>
    </>
  );
}
