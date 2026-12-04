import Link from "next/link";
import { ArrowUpRight, Package } from "lucide-react";
import type { SellerOrder } from "./orders-api";
import { preparationStep } from "./preparation-step";
import { operationsTone } from "../../../lib/contracts/operations";
import { statusLabels } from "../../../lib/contracts/returns";
import { dateTime, money } from "../../../lib/format";
import styles from "../layout/seller-screens.module.css";

export function SellerOrderList({ orders }: { orders: SellerOrder[] }) {
  return (
    <div className={styles.panel}>
      <div
        className={`${styles.listHeader} ${styles.orderColumns}`}
        aria-hidden="true"
      >
        <span>Order / customer</span>
        <span>Amount</span>
        <span>Status</span>
        <span className={styles.action}>Next step</span>
      </div>
      {orders.map((order) => {
        const tone = operationsTone(order.operations);
        const next =
          !order.operations.support.length && preparationStep(order.status);
        const item = order.items[0];
        return (
          <article
            key={order.id}
            className={`${styles.orderRow} ${styles.orderColumns}`}
          >
            <div className={styles.identity}>
              <span className={styles.thumbnail}>
                {item?.coverImage ? (
                  <img
                    src={item.coverImage}
                    alt=""
                    width={52}
                    height={62}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <Package size={22} aria-hidden="true" />
                )}
              </span>
              <div className={styles.name}>
                <h2>#{order.id.slice(-8).toUpperCase()}</h2>
                <p className={styles.productName}>{order.customer}</p>
                <p>
                  {order.items
                    .map((line) => `${line.quantity} × ${line.name}`)
                    .join(", ")}
                </p>
                <p>{dateTime(order.createdAt)}</p>
              </div>
            </div>
            <div className={styles.amountCell}>
              <p className={styles.amount}>
                {order.reviewerRedacted
                  ? "Amount hidden"
                  : money(order.subtotal)}
              </p>
              <p className={styles.muted}>
                {order.reviewerRedacted
                  ? "Financial details hidden"
                  : order.paymentMethod.toUpperCase()}
              </p>
            </div>
            <div>
              <span
                className={styles.status}
                style={{ color: tone.color, background: tone.bg }}
              >
                {tone.label}
              </span>
              {order.returnCases?.map((record) => (
                <p key={record.id} className={styles.returns}>
                  {record.preference}: {statusLabels[record.status]}
                </p>
              ))}
              {order.returnRequestId && (
                <p className={styles.muted}>
                  Return ID: {order.returnRequestId}
                </p>
              )}
            </div>
            <div className={styles.action}>
              <Link
                href={`/seller/orders/${order.id}`}
                prefetch={false}
                aria-label={`View order ${order.id.slice(-8)}`}
                className={next ? styles.primaryLink : styles.outlineLink}
              >
                View order <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
              {next && (
                <p className={styles.muted}>
                  {order.stockIssue?.open ? "Resolve stock issue" : next.label}
                </p>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
