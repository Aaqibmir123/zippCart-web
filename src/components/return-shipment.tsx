import type { ReverseShipment } from "../lib/contracts/returns";
import { Details, Notice } from "./ui";
import { money } from "../lib/format";

export function ReturnShipment({
  shipment,
  admin = false,
}: {
  shipment?: ReverseShipment;
  admin?: boolean;
}) {
  if (!shipment) return null;
  return (
    <section className="space-y-3 border-t border-slate-100 pt-4">
      <h3 className="font-semibold">Reverse shipment</h3>
      <p className="text-sm text-slate-500">
        Customer to seller · Manually recorded updates
      </p>
      {admin && shipment.bookingOverdue && (
        <Notice error>
          Manual booking pending beyond the proposed 24-hour approval-to-booking
          target. Review this case; it is not automatically rejected.
        </Notice>
      )}
      {admin && shipment.booking && (
        <Notice>
          If the return is cancelled or its pickup address changes, reconcile or
          cancel the booking manually in Rehbar. ZippCart does not update the
          provider.
        </Notice>
      )}
      <Details
        values={{
          Courier: shipment.booking?.courier,
          "Reverse AWB": shipment.booking?.awb,
          "Booked at": shipment.booking?.bookedAt,
          "Picked up": shipment.pickedUpAt,
          "In transit": shipment.inTransitAt,
          "Delivered to seller": shipment.deliveredAt,
        }}
      />
      {admin && shipment.booking?.recordedBy && (
        <p className="break-all text-xs text-slate-500">
          Recorded by {shipment.booking.recordedBy} ·{" "}
          {shipment.booking.recordedAt}
        </p>
      )}
      {admin && !!shipment.expenses?.length && (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">Internal reverse expenses</h4>
          <p className="text-xs text-slate-500">
            Expense evidence only. Customer refunds and seller earnings are
            unchanged.
          </p>
          {shipment.expenses.map((expense, index) => (
            <p key={index} className="break-words text-sm">
              {expense.kind === "failed_pickup"
                ? "Failed pickup"
                : "Reverse shipping"}{" "}
              · {money(expense.amountPaise / 100)} · {expense.reference}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
