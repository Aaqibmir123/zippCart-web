"use client";
import { useRef, useState } from "react";
import { sellerOrderApi, type SellerOrder } from "./orders-api";
import { requestKey } from "../../../lib/contracts/returns";
import { ConfirmButton } from "../../../components/confirm-button";
import { Field, Select, TextArea } from "../../../components/ui";

export function ReturnInspection({
  orderId,
  record,
  refresh,
}: {
  orderId: string;
  record: NonNullable<SellerOrder["returnCases"]>[number];
  refresh: () => Promise<void>;
}) {
  const total = record.items.reduce((sum, item) => sum + item.quantity, 0);
  const [outcome, setOutcome] = useState<string>(
    record.inspection?.outcome ?? "accepted",
  );
  const [received, setReceived] = useState(
    String(record.inspection?.receivedQuantity ?? total),
  );
  const [quantities, setQuantities] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      record.items.map((item) => [
        item.index,
        String(
          record.inspection?.items.find((value) => value.index === item.index)
            ?.quantity ?? 0,
        ),
      ]),
    ),
  );
  const [note, setNote] = useState(record.inspection?.note ?? "");
  const key = useRef(requestKey());
  if (
    !["delivered_to_seller", "inspection", "inspection_disputed"].includes(
      record.status,
    ) ||
    record.inventory?.inspectedAt
  )
    return null;
  return (
    <div className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 [overflow-wrap:anywhere]">
      <h4 className="font-semibold">Inspect returned items</h4>
      {record.inspection && (
        <p className="text-sm text-slate-600">
          Report submitted. Admin makes the final decision.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Finding"
          value={outcome}
          onChange={setOutcome}
          options={[
            { value: "accepted", label: "Items received" },
            { value: "issue", label: "Report an issue" },
          ]}
        />
        <Field
          label="Received quantity"
          type="number"
          min={0}
          max={total}
          value={received}
          onChange={(event) => setReceived(event.target.value)}
        />
        {record.items.map((item) => (
          <Field
            key={item.index}
            label={`Sellable: ${item.name}`}
            type="number"
            min={0}
            max={item.quantity}
            value={quantities[item.index]}
            onChange={(event) =>
              setQuantities((previous) => ({
                ...previous,
                [item.index]: event.target.value,
              }))
            }
          />
        ))}
      </div>
      <TextArea
        label="Inspection note"
        value={note}
        onChange={setNote}
        maxLength={1000}
      />
      <ConfirmButton
        label="Send inspection to Admin"
        title="Submit physical inspection"
        message="Confirm the received and sellable quantities. Admin will review before stock or refunds change."
        disabled={note.trim().length < 3}
        onConfirm={async () => {
          const items = record.items.map((item) => ({
            index: item.index,
            quantity: Number(quantities[item.index]),
          }));
          if (
            !/^\d+$/.test(received) ||
            Number(received) > total ||
            items.some(
              (item) =>
                !/^\d+$/.test(quantities[item.index]) ||
                item.quantity >
                  record.items.find((line) => line.index === item.index)!
                    .quantity,
            )
          )
            throw new Error("Enter valid received and sellable quantities.");
          await sellerOrderApi.inspectReturn(orderId, record.id, {
            action: "seller_inspection",
            version: record.version,
            clientKey: key.current,
            outcome: outcome as "accepted" | "issue",
            receivedQuantity: Number(received),
            items,
            note: note.trim(),
          });
          await refresh();
        }}
      />
    </div>
  );
}
