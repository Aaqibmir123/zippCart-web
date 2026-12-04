"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { EarningsStatement } from "../../../components/earnings-statement";
import type { PaymentTarget } from "./record-payment";
import { QueryState } from "../../../components/ui";
const RecordPayment = dynamic(
  () => import("./record-payment").then((module) => module.RecordPayment),
  {
    loading: () => <QueryState pending />,
  },
);
export function AdminEarningsScreen() {
  const [target, setTarget] = useState<PaymentTarget | null>(null);
  return (
    <>
      <EarningsStatement
        admin
        onPay={(store) => setTarget({ store })}
        onCollect={(orderId) => setTarget({ orderId })}
      />
      {target && (
        <RecordPayment target={target} close={() => setTarget(null)} />
      )}
    </>
  );
}
