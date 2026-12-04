"use client";
import { useRef, useState } from "react";
import type {
  ReturnCase,
  ReverseAdminAction,
} from "../../../lib/contracts/returns";
import { requestKey } from "../../../lib/contracts/returns";
import {
  Card,
  Check,
  Field,
  Notice,
  Select,
  TextArea,
} from "../../../components/ui";
import { ConfirmButton } from "../../../components/confirm-button";
import { supportApi } from "./support-api";
import { isoDate } from "./action-model";

export function ReverseLogisticsActions({
  record,
  refresh,
}: {
  record: ReturnCase;
  refresh: () => Promise<void>;
}) {
  const [selected, setSelected] = useState("book_reverse");
  const [fields, setFields] = useState({
    awb: "",
    courier: "",
    at: "",
    quantity: "",
    amount: "",
    reference: "",
    note: "",
    internalNote: "",
  });
  const [kind, setKind] = useState<
    "reverse_shipping" | "failed_pickup" | "replacement_shipping"
  >("reverse_shipping");
  const [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false);
  const lock = useRef(false),
    key = useRef(requestKey()),
    attempted = useRef("");
  const options: { value: ReverseAdminAction["action"]; label: string }[] = [];
  if (["pickup_pending", "pickup_failed"].includes(record.status))
    options.push({
      value: "book_reverse",
      label: "Record manual reverse booking",
    });
  if (record.reverseVersion && record.status === "picked_up")
    options.push({
      value: "in_transit",
      label: "Confirm in transit to seller",
    });
  if (record.reverseVersion && record.status === "in_transit")
    options.push({
      value: "delivered_to_seller",
      label: "Confirm delivered to seller",
    });
  if (record.reverse?.booking)
    options.push({
      value: "reverse_expense",
      label: "Record actual reverse expense",
    });
  const action =
    options.find((option) => option.value === selected)?.value ??
    options[0]?.value;
  if (!action) return null;
  const field = (name: keyof typeof fields, label: string, type = "text") => (
    <Field
      label={label}
      type={type}
      step={type === "datetime-local" ? "1" : undefined}
      value={fields[name]}
      disabled={busy}
      maxLength={
        name === "awb" || name === "courier" || name === "reference"
          ? 100
          : undefined
      }
      onChange={(event) => {
        setFields((previous) => ({ ...previous, [name]: event.target.value }));
        setConfirmed(false);
      }}
    />
  );
  async function save() {
    if (lock.current || !action || !confirmed) return;
    const common = {
      version: record.version,
      note:
        action === "reverse_expense"
          ? "Internal reverse expense recorded."
          : fields.note.trim(),
      internalNote: fields.internalNote.trim(),
    };
    let input: ReverseAdminAction;
    if (action === "book_reverse") {
      if (
        !/^[a-zA-Z0-9_-]{3,100}$/.test(fields.awb.trim()) ||
        fields.courier.trim().length < 2
      )
        throw Error(
          "Enter the reverse AWB and courier from the manual booking.",
        );
      input = {
        action,
        manuallyBooked: true,
        awb: fields.awb.trim(),
        courier: fields.courier.trim(),
        bookedAt: actualTime(fields.at),
      };
    } else if (action === "reverse_expense") {
      if (
        !/^\d+(\.\d{1,2})?$/.test(fields.amount) ||
        fields.reference.trim().length < 3
      )
        throw Error(
          "Enter the actual expense in rupees and its receipt reference.",
        );
      const amountPaise = Math.round(Number(fields.amount) * 100);
      if (!Number.isSafeInteger(amountPaise) || amountPaise > 100000000)
        throw Error("Enter a valid actual expense.");
      input = { action, kind, amountPaise, reference: fields.reference.trim() };
    } else if (action === "delivered_to_seller") {
      if (
        !/^\d+$/.test(fields.quantity) ||
        Number(fields.quantity) !==
          record.items.reduce((sum, item) => sum + item.quantity, 0)
      )
        throw Error(
          "Confirm the complete case quantity received by the seller.",
        );
      input = {
        action,
        occurredAt: actualTime(fields.at),
        quantity: Number(fields.quantity),
      };
    } else input = { action, occurredAt: actualTime(fields.at) };
    const fingerprint = JSON.stringify([common, input]);
    if (attempted.current && attempted.current !== fingerprint)
      key.current = requestKey();
    attempted.current = fingerprint;
    lock.current = true;
    setBusy(true);
    try {
      await supportApi.action(record, {
        ...common,
        ...input,
        clientKey: key.current,
      });
      key.current = requestKey();
      attempted.current = "";
      setConfirmed(false);
      setFields({
        awb: "",
        courier: "",
        at: "",
        quantity: "",
        amount: "",
        reference: "",
        note: "",
        internalNote: "",
      });
      await refresh().catch(() => undefined);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const content = (
    <Card>
      <h2 className="mb-3 text-lg font-bold">Manual reverse logistics</h2>
      <Notice>
        Book in Rehbar first. This form records evidence only; it does not book,
        track or charge customers.
      </Notice>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Select
          label="Action"
          value={action}
          options={options}
          disabled={busy}
          onChange={(value) => {
            setSelected(value);
            setConfirmed(false);
          }}
        />
        {action === "book_reverse" && (
          <>
            {field("awb", "Reverse AWB")}
            {field("courier", "Courier name")}
          </>
        )}
        {action !== "reverse_expense" &&
          field(
            "at",
            action === "book_reverse"
              ? "Actual booking time"
              : "Actual event time",
            "datetime-local",
          )}
        {action === "delivered_to_seller" &&
          field("quantity", "Delivered case quantity", "number")}
        {action === "reverse_expense" && (
          <>
            <Select
              label="Expense type"
              value={kind}
              disabled={busy}
              options={[
                { value: "reverse_shipping", label: "Reverse shipping" },
                { value: "failed_pickup", label: "Failed pickup" },
                {
                  value: "replacement_shipping",
                  label: "Replacement delivery",
                },
              ]}
              onChange={(value) => {
                setKind(value as typeof kind);
                setConfirmed(false);
              }}
            />
            {field("amount", "Actual expense (₹)")}
            {field("reference", "Receipt / expense reference")}
          </>
        )}
        {action !== "reverse_expense" && field("note", "Customer update")}
        <TextArea
          label="Internal note (Admin only)"
          value={fields.internalNote}
          maxLength={1000}
          disabled={busy}
          onChange={(value) => {
            setFields((previous) => ({ ...previous, internalNote: value }));
            setConfirmed(false);
          }}
        />
      </div>
      <div className="mt-4 space-y-3">
        {action === "reverse_expense" && (
          <Notice>
            Record verified costs only. Failed-pickup fees have no confirmed
            default; no amount is inferred or deducted.
          </Notice>
        )}
        <Check
          label="I verified this event or expense in the Rehbar application / receipt."
          checked={confirmed}
          disabled={busy}
          onChange={setConfirmed}
        />
        <ConfirmButton
          label="Record update"
          title="Record manual reverse evidence?"
          message="This saves an operational record. It does not make a courier booking or alter refunds, payments or seller earnings."
          disabled={
            busy ||
            !confirmed ||
            (action !== "reverse_expense" && fields.note.trim().length < 3)
          }
          onConfirm={save}
        />
      </div>
    </Card>
  );
  return options.every((option) => option.value === "reverse_expense") ? (
    <details className="rounded-xl border border-slate-200 bg-white p-4">
      <summary className="cursor-pointer text-sm font-semibold">
        Record reverse expense
      </summary>
      <div className="mt-3">{content}</div>
    </details>
  ) : (
    content
  );
}

function actualTime(value: string) {
  const iso = isoDate(value.replace("T", " "));
  if (+new Date(iso) > Date.now())
    throw Error("Enter the actual date and time, not a future time.");
  return iso;
}
