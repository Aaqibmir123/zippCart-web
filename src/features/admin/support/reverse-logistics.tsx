"use client";
import { useRef, useState } from "react";
import type {
  AdminAction,
  ReturnCase,
  ReverseAdminAction,
} from "../../../lib/contracts/returns";
import { requestKey, statusLabels } from "../../../lib/contracts/returns";
import {
  Button,
  Card,
  Check,
  Field,
  Notice,
  Select,
  TextArea,
} from "../../../components/ui";
import { supportApi } from "./support-api";
import {
  isoDate,
  shipmentActionsFor,
  type ShipmentActionName,
} from "./action-model";

export function ReverseLogisticsActions({
  record,
  refresh,
}: {
  record: ReturnCase;
  refresh: () => Promise<void>;
}) {
  const options = shipmentActionsFor(record);
  const [selected, setSelected] = useState<ShipmentActionName | "">("");
  const option = options.find((item) => item.value === selected) ?? options[0];
  const action = option?.value;
  const [fields, setFields] = useState({
    awb: record.reverse?.booking?.awb ?? "",
    courier: record.reverse?.booking?.courier ?? "",
    at: "",
    amount: "",
    reference: "",
    internalNote: "",
  });
  const [note, setNote] = useState<string | null>(null);
  const [kind, setKind] = useState<
    "reverse_shipping" | "failed_pickup" | "replacement_shipping"
  >("reverse_shipping");
  const [receivedAll, setReceivedAll] = useState(false);
  const [addressConfirmed, setAddressConfirmed] = useState(false);
  const [expenseVerified, setExpenseVerified] = useState(false);
  const [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false),
    key = useRef(requestKey()),
    attempted = useRef("");
  // Freeze an automatic timestamp across a network retry so its request remains identical.
  const eventTime = useRef<string | null>(null);
  const message = note ?? option?.message ?? "";
  const quantity = record.items.reduce((sum, item) => sum + item.quantity, 0);
  const booking = record.reverse?.booking;
  if (!options.length && !booking) return null;

  function change(name: keyof typeof fields, value: string) {
    setFields((previous) => ({ ...previous, [name]: value }));
    if (name === "amount" || name === "reference") setExpenseVerified(false);
    setError("");
  }
  const field = (name: keyof typeof fields, label: string, type = "text") => (
    <Field
      label={label}
      type={type}
      name={name}
      value={fields[name]}
      maxLength={type === "text" ? 100 : undefined}
      step={type === "datetime-local" ? "1" : undefined}
      disabled={busy || saved}
      onChange={(event) => change(name, event.target.value)}
    />
  );
  function occurredAt() {
    if (fields.at) {
      const at = isoDate(fields.at.replace("T", " "));
      if (+new Date(at) > Date.now())
        throw Error("Enter the actual event time, not a future time.");
      return at;
    }
    return (eventTime.current ??= new Date().toISOString());
  }
  async function save(nextAction: ShipmentActionName) {
    if (lock.current || saved) return;
    setError("");
    const expense = nextAction === "reverse_expense";
    const base = {
      version: record.version,
      note: expense ? "Internal reverse expense recorded." : message.trim(),
    };
    let update: AdminAction;
    try {
      if (base.note.length < 3 || base.note.length > 1000)
        throw Error("Enter a customer update of 3 to 1,000 characters.");
      let input:
        | ReverseAdminAction
        | { action: "schedule"; acceptAddressChange: boolean }
        | { action: "picked_up" | "pickup_failed"; occurredAt: string }
        | { action: "message"; photoIds: string[] };
      if (nextAction === "book_reverse") {
        if (
          !/^[a-zA-Z0-9_-]{3,100}$/.test(fields.awb.trim()) ||
          fields.courier.trim().length < 2
        )
          throw Error("Enter the tracking number and courier shown in Rehbar.");
        input = {
          action: nextAction,
          manuallyBooked: true,
          awb: fields.awb.trim(),
          courier: fields.courier.trim(),
          bookedAt: occurredAt(),
          internalNote: fields.internalNote.trim(),
        };
      } else if (expense) {
        if (
          !booking ||
          !expenseVerified ||
          !/^\d+(\.\d{1,2})?$/.test(fields.amount) ||
          fields.reference.trim().length < 3
        )
          throw Error(
            "Verify the actual expense and enter its receipt reference.",
          );
        const amountPaise = Math.round(Number(fields.amount) * 100);
        if (!Number.isSafeInteger(amountPaise) || amountPaise > 100000000)
          throw Error("Enter a valid actual expense.");
        input = {
          action: "reverse_expense",
          kind,
          amountPaise,
          reference: fields.reference.trim(),
          internalNote: fields.internalNote.trim(),
        };
      } else if (nextAction === "schedule") {
        if (
          (record.proposedAddress || record.addressChangeRequested) &&
          !addressConfirmed
        )
          throw Error("Confirm the requested collection change first.");
        input = { action: nextAction, acceptAddressChange: addressConfirmed };
      } else if (nextAction === "delivered_to_seller") {
        if (!receivedAll)
          throw Error(
            "Confirm that the seller received all items. Report missing items in Other update.",
          );
        input = {
          action: nextAction,
          occurredAt: occurredAt(),
          quantity,
          internalNote: fields.internalNote.trim(),
        };
      } else if (nextAction === "in_transit") {
        input = {
          action: nextAction,
          occurredAt: occurredAt(),
          internalNote: fields.internalNote.trim(),
        };
      } else if (nextAction === "message")
        input = { action: nextAction, photoIds: [] };
      else input = { action: nextAction, occurredAt: occurredAt() };
      const fingerprint = JSON.stringify([base, input]);
      if (attempted.current && attempted.current !== fingerprint)
        key.current = requestKey();
      attempted.current = fingerprint;
      update = { ...base, ...input, clientKey: key.current };
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Check the update details.",
      );
      return;
    }
    lock.current = true;
    setBusy(true);
    try {
      await supportApi.action(record, update);
      setSaved(true);
      await refresh().catch(() =>
        setError("Update saved. Refresh the request to see the latest status."),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The update failed. Please try again.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const privateNotes =
    action &&
    ["book_reverse", "in_transit", "delivered_to_seller"].includes(action);
  const eventDetails = action && !["schedule", "message"].includes(action);
  const content = (
    <Card className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-950">
            Return shipment updates
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {action === "book_reverse"
              ? "Book in Rehbar first, then save its tracking details here."
              : booking
                ? "Use the saved shipment to record the latest Rehbar status."
                : "Send information to the customer without changing the return stage."}
          </p>
        </div>
        <span className="max-w-full rounded-full bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-800">
          {statusLabels[record.status]}
        </span>
      </div>
      {booking && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
          <p className="font-medium text-slate-800 break-words">
            {booking.courier}
          </p>
          <p className="mt-1 text-slate-600 break-all">
            Tracking:{" "}
            <span className="select-text font-medium text-slate-900">
              {booking.awb}
            </span>
          </p>
        </div>
      )}
      {error && (
        <div role="alert" className="mt-4">
          <Notice error>{error}</Notice>
        </div>
      )}
      {saved && (
        <div role="status" className="mt-4">
          <Notice>Update saved.</Notice>
        </div>
      )}
      {action && (
        <div className="mt-5 space-y-4">
          <Select
            label="Shipment update"
            value={action}
            options={options}
            disabled={busy || saved}
            onChange={(value) => {
              setSelected(value as ShipmentActionName);
              setNote(null);
              setReceivedAll(false);
              setAddressConfirmed(false);
              setError("");
              eventTime.current = null;
              setFields((previous) => ({
                ...previous,
                at: "",
                internalNote: "",
              }));
            }}
          />
          {action === "book_reverse" && (
            <>
              <p className="text-sm text-slate-600">
                Use the shipment already booked in Rehbar.
              </p>
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                {field("awb", "Tracking number / AWB")}
                {field("courier", "Courier")}
              </div>
            </>
          )}
          <TextArea
            label={
              action === "message"
                ? "Custom customer update"
                : "Customer update"
            }
            value={message}
            onChange={(value) => {
              setNote(value);
              setError("");
            }}
            disabled={busy || saved}
          />
          {action === "message" && (
            <p className="text-sm text-slate-600">
              Shown to the customer. Shipment status stays unchanged.
            </p>
          )}
          {action === "schedule" &&
            (record.proposedAddress || record.addressChangeRequested) && (
              <Check
                label="I confirmed the requested address / pickup change in Rehbar."
                checked={addressConfirmed}
                onChange={setAddressConfirmed}
                disabled={busy || saved}
              />
            )}
          {action === "delivered_to_seller" && (
            <Check
              label={`The seller received all ${quantity} item${quantity === 1 ? "" : "s"}. Inspection is still required.`}
              checked={receivedAll}
              onChange={setReceivedAll}
              disabled={busy || saved}
            />
          )}
          {eventDetails && (
            <details className="rounded-xl border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-medium text-slate-700">
                Event details (optional)
              </summary>
              <div className="mt-3 space-y-3">
                <p className="text-sm text-slate-600">
                  Leave the time empty for an event happening now. Enter the
                  actual time for an earlier event.
                </p>
                {field(
                  "at",
                  action === "book_reverse"
                    ? "Actual booking time"
                    : "Actual event time",
                  "datetime-local",
                )}
                {privateNotes && (
                  <TextArea
                    label="Internal note (Admin only)"
                    value={fields.internalNote}
                    disabled={busy || saved}
                    onChange={(value) => change("internalNote", value)}
                  />
                )}
              </div>
            </details>
          )}
          <Button
            className="w-full sm:w-auto"
            disabled={
              busy ||
              saved ||
              message.trim().length < 3 ||
              (action === "delivered_to_seller" && !receivedAll) ||
              (action === "schedule" &&
                !!(record.proposedAddress || record.addressChangeRequested) &&
                !addressConfirmed)
            }
            onClick={() => save(action)}
          >
            {busy ? "Saving…" : "Save update"}
          </Button>
        </div>
      )}
      {booking && (
        <details className="mt-5 rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-medium text-slate-700">
            Expenses (Admin only)
          </summary>
          <div className="mt-4 space-y-4">
            <Select
              label="Expense type"
              value={kind}
              disabled={busy || saved}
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
                setExpenseVerified(false);
              }}
            />
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              {field("amount", "Actual expense (₹)")}
              {field("reference", "Receipt / expense reference")}
            </div>
            <Check
              label="I verified this cost against the actual receipt. It does not change the customer's refund."
              checked={expenseVerified}
              onChange={setExpenseVerified}
              disabled={busy || saved}
            />
            <Button
              variant="secondary"
              className="w-full sm:w-auto"
              disabled={busy || saved || !expenseVerified}
              onClick={() => save("reverse_expense")}
            >
              Record expense
            </Button>
          </div>
        </details>
      )}
    </Card>
  );
  return options.every((item) => item.value === "message") ? (
    <details className="rounded-2xl border border-slate-200 bg-white p-4">
      <summary className="cursor-pointer text-sm font-semibold text-slate-700">
        {options.length
          ? "Send a customer update"
          : "Shipment records & expenses"}
      </summary>
      <div className="mt-4">{content}</div>
    </details>
  ) : (
    content
  );
}
