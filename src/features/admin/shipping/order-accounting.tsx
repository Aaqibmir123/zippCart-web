import type { AdminOrderDetail } from "./shipping-api";
import { money } from "../../../lib/format";
import { Card, Details, Notice } from "../../../components/ui";
import { PackedMeasurements } from "./packed-measurements";

export function OrderAccounting({ order }: { order: AdminOrderDetail }) {
  if (!order.accounting) return null;
  const audit = new Map(
    order.accounting.refundAudit?.map((value) => [value.key, value]),
  );
  const storeNames = new Map(
    order.sellers.map((seller) => [seller.storeId, seller.storeName]),
  );
  const productNames = new Map(
    order.sellers
      .flatMap((seller) => seller.items)
      .map((item) => [item.productId, item.name]),
  );
  return (
    <Card>
      <h2 className="mb-4 text-lg font-bold">Order accounting</h2>
      <Details
        values={{
          "Seller merchandise": money(
            order.accounting.sellerSubtotalPaise / 100,
          ),
          "ZippCart product markup": money(
            order.accounting.markupSubtotalPaise / 100,
          ),
          "Customer delivery charge": money(
            order.accounting.shippingPaise / 100,
          ),
          "Customer COD fee": money(order.accounting.codFeePaise / 100),
          "Optional shipping cover": money(
            (order.accounting.shippingCoverPaise ?? 0) / 100,
          ),
          "Collection verified": order.accounting.collection?.verified
            ? "Yes"
            : "No",
          "Actual amount collected":
            order.accounting.collection?.actualCollectedPaise == null
              ? "Not recorded as an amount"
              : money(order.accounting.collection.actualCollectedPaise / 100),
          "Collection reference":
            order.accounting.collection?.reference ?? "Not recorded",
          "Customer total": money(order.accounting.customerTotalPaise / 100),
          "Actual courier cost": order.accounting.quotedShipping
            ? "See parcel reconciliation below"
            : order.accounting.actualShippingCostPaise == null
              ? "Not recorded"
              : money(order.accounting.actualShippingCostPaise / 100),
          "Actual COD cost": order.accounting.quotedShipping
            ? "See parcel reconciliation below"
            : order.accounting.actualCodCostPaise == null
              ? "Not recorded"
              : money(order.accounting.actualCodCostPaise / 100),
        }}
      />
      <p className="mt-3 text-sm text-slate-600">
        Original order amounts. Seller balances below reflect completed refunds
        and existing settlement holds. Tax treatment is not determined here.
      </p>
      {order.accounting.reconciliationRequired && (
        <Notice error>Payment requires reconciliation.</Notice>
      )}
      {order.accounting.statement && (
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          <h3 className="font-semibold">Customer financial statement</h3>
          <Notice>
            Order statement only; no tax invoice or paid receipt is issued here.
            Legal supplier identities, GST classification and invoice format
            require approval.
          </Notice>
          <Details
            values={{
              "Actual collected":
                order.accounting.statement.collectedPaise == null
                  ? "Not verified as an amount"
                  : money(order.accounting.statement.collectedPaise / 100),
              "Customer amount due":
                order.accounting.statement.amountDuePaise == null
                  ? "Collection reconciliation required"
                  : money(order.accounting.statement.amountDuePaise / 100),
              "Recorded completed refunds": money(
                order.accounting.statement.recordedRefundedPaise / 100,
              ),
              "Historical refund details": order.accounting.statement
                .refundHistoryComplete
                ? "Recorded below"
                : "Earlier records need reconciliation",
            }}
          />
          {order.accounting.statement.parcelCollections?.map((value) => (
            <Details
              key={`${value.parcelId}:${value.reference}`}
              values={{
                Parcel: value.parcelId,
                "Actual parcel collection": money(value.amountPaise / 100),
                "Verified cover fee collected": money(
                  value.serviceCollectedPaise / 100,
                ),
                Reference: value.reference,
                Recorded: value.at,
              }}
            />
          ))}
          {order.accounting.statement.transactions.map((value) => (
            <Details
              key={value.key}
              values={{
                Transaction: value.key,
                Reason: value.reason,
                Channel: value.channel,
                Amount: money(value.amountPaise / 100),
                Status: value.state,
                Reference: value.reference ?? "Awaiting confirmation",
                Authorized: value.authorizedAt,
                Updated: value.updatedAt,
                Completed: value.completedAt ?? "Not completed",
                Attempt: value.supersededAt
                  ? "Superseded; retained for audit"
                  : "Current",
                "Authorized by":
                  audit.get(value.key)?.authorizedBy ??
                  "Existing payment workflow",
                "Refund basis":
                  audit.get(value.key)?.policyReason ?? value.reason,
                "Decision evidence":
                  audit.get(value.key)?.evidence ??
                  "Existing order / return authorization",
                "Policy reference":
                  audit.get(value.key)?.policyReference ??
                  "Not separately recorded",
              }}
            />
          ))}
        </div>
      )}
      {order.accounting.shippingCover?.parcels.map((parcel) => (
        <Details
          key={parcel.parcelId}
          values={{
            Parcel: parcel.parcelId,
            "Shipping cover": parcel.state,
            Deadline: parcel.deadline ?? "Awaiting physical delivery",
            Claim: parcel.caseId ?? "Unused",
            "Fee refund": parcel.refundEligibility,
          }}
        />
      ))}
      {!!order.accounting.claimShipping?.length && (
        <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
          <h3 className="font-semibold">Return and replacement expenses</h3>
          <p className="text-sm text-slate-600">
            Courier expenses are platform costs. They do not automatically
            reduce seller earnings or customer refunds. Missing costs remain
            unknown.
          </p>
          {order.accounting.claimShipping.map((claim) => (
            <Details
              key={claim.caseId}
              values={{
                Claim: `RET-${claim.caseId.toUpperCase()}`,
                Parcel: claim.parcelId ?? "Legacy",
                Coverage: claim.shippingCoverage,
                "Seller fault verified": claim.sellerFaultVerified
                  ? "Yes"
                  : "No",
                "Reverse courier expense":
                  claim.reverseExpensePaise == null
                    ? "Not recorded"
                    : money(claim.reverseExpensePaise / 100),
                "Replacement courier expense":
                  claim.replacementExpensePaise == null
                    ? "Not recorded"
                    : money(claim.replacementExpensePaise / 100),
                "Failed pickup expense":
                  claim.failedPickupExpensePaise == null
                    ? "Not recorded"
                    : money(claim.failedPickupExpensePaise / 100),
                "Requested merchandise refund":
                  claim.refundAmountPaise == null
                    ? "Exchange"
                    : money(claim.refundAmountPaise / 100),
                "Refund stage": claim.refundStatus,
                "Refund reference": claim.refundReference ?? "Not recorded",
                "Expense references":
                  claim.expenses
                    .map((value) => `${value.kind}: ${value.reference}`)
                    .join(", ") || "None recorded",
              }}
            />
          ))}
        </div>
      )}
      {order.accounting.sellers.map((seller) => (
        <div
          key={seller.storeId}
          className="mt-4 border-t border-slate-100 pt-4"
        >
          <h3 className="mb-3 font-semibold">
            {storeNames.get(seller.storeId) ?? seller.storeId}
          </h3>
          <Details
            values={{
              "Seller price total": money(seller.sellerSubtotalPaise / 100),
              "ZippCart markup": money(seller.markupSubtotalPaise / 100),
              "Original seller commission": money(seller.commissionPaise / 100),
              "Original seller net": money(seller.sellerPayoutPaise / 100),
              ...(seller.shipping
                ? {
                    "Customer shipping for seller parcels": money(
                      seller.shipping.customerShippingPaise / 100,
                    ),
                    "Customer COD recovery": money(
                      seller.shipping.customerCodFeePaise / 100,
                    ),
                    "Quoted courier COD deduction":
                      seller.shipping.quotedProviderCodFeePaise == null
                        ? "Not recorded"
                        : money(
                            seller.shipping.quotedProviderCodFeePaise / 100,
                          ),
                  }
                : {}),
            }}
          />
        </div>
      ))}
      {order.accounting.quotedShipping && (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <h3 className="font-semibold">Saved courier quotations</h3>
          <p className="mt-2 text-sm text-slate-600">
            Book each parcel manually. Quotes are historical; actual courier
            costs require reconciliation.
          </p>
          {order.accounting.quotedShipping.rateTerms?.shippingGstInclusive && (
            <p className="mt-2 text-sm text-slate-600">
              Quoted shipping includes GST; no GST is added again. Courier COD
              deductions are separate from customer COD recovery and seller
              earnings.
            </p>
          )}
          {order.accounting.quotedShipping.parcels.map((parcel, index) => (
            <div key={parcel.id} className="mt-4">
              <h4 className="mb-2 font-semibold">
                Parcel {index + 1} ·{" "}
                {storeNames.get(parcel.storeId) ?? parcel.storeId}
              </h4>
              {parcel.items?.map((item, line) => (
                <p
                  key={`${item.productId}:${line}`}
                  className="mb-2 text-sm text-slate-600"
                >
                  {productNames.get(item.productId) ?? item.productId} ·{" "}
                  {item.quantity} units
                  {[item.color, item.size].filter(Boolean).length
                    ? ` · ${[item.color, item.size].filter(Boolean).join(" / ")}`
                    : ""}
                </p>
              ))}
              <Details
                values={{
                  "Pickup PIN": parcel.origin ?? "Not recorded",
                  "Destination PIN": parcel.destination ?? "Not recorded",
                  Courier: parcel.courier,
                  "Rate reference": parcel.rateId,
                  "Measurement source": parcel.estimated
                    ? "Combined packing estimate"
                    : "Saved packed product",
                  "Packed weight": `${parcel.measurements.weightGrams / 1000} kg`,
                  Dimensions: `${parcel.measurements.lengthCm} × ${parcel.measurements.widthCm} × ${parcel.measurements.heightCm} cm`,
                  "Chargeable weight": `${parcel.chargeableKg} kg`,
                  [order.paymentStatus === "paid"
                    ? "Shipping collected from customer"
                    : "Customer shipping charge"]: money(
                    parcel.shippingPaise / 100,
                  ),
                  [order.paymentStatus === "paid"
                    ? "COD fee collected"
                    : "Customer COD fee"]: money(parcel.codFeePaise / 100),
                  "Quoted courier COD deduction":
                    parcel.providerCodFeePaise == null
                      ? "Not recorded"
                      : money(parcel.providerCodFeePaise / 100),
                  "Original COD allocation": money(
                    parcel.codCollectPaise / 100,
                  ),
                }}
              />
            </div>
          ))}
          <PackedMeasurements orderId={order.id} />
        </div>
      )}
      {order.accounting.refunds.map((refund, index) => (
        <div
          key={refund.caseId ?? `order-${index}`}
          className="mt-4 border-t border-slate-100 pt-4"
        >
          <h3 className="mb-3 font-semibold">
            Refund · {refund.status.replaceAll("_", " ")}
          </h3>
          <Details
            values={{
              "Seller component": money(refund.sellerRefundPaise / 100),
              "Markup component": money(refund.markupRefundPaise / 100),
              "Delivery component": money(refund.shippingRefundPaise / 100),
              ...(refund.codRefundPaise
                ? { "COD component": money(refund.codRefundPaise / 100) }
                : {}),
              "Customer refund": money(refund.customerRefundPaise / 100),
            }}
          />
        </div>
      ))}
    </Card>
  );
}
