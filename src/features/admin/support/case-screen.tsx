"use client";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../auth/auth-provider";
import { useScreenActive } from "../../../lib/hooks/use-page-active";
import { useUrlState } from "../../../lib/hooks/use-url-state";
import { supportApi } from "./support-api";
import { CaseActions } from "./case-actions";
import { CaseDetails } from "./case-details";
import { RefundRecovery } from "./refund-recovery";
import { ReverseLogisticsActions } from "./reverse-logistics";
import { Conversation } from "./conversation";
import { EvidencePhotos } from "./evidence-photos";
import { dateTime } from "../../../lib/format";
import { eventLabels } from "./support-model";
import { statusLabels } from "../../../lib/contracts/returns";
import { Button, Card, Heading, QueryState } from "../../../components/ui";
export function CaseScreen({
  orderId,
  caseId,
}: {
  orderId: string;
  caseId: string;
}) {
  const { user } = useAuth();
  const active = useScreenActive();
  const url = useUrlState();
  const client = useQueryClient();
  const requestedTab = url.get("tab", "details");
  const tab = ["details", "messages", "history"].includes(requestedTab)
    ? requestedTab
    : "details";
  const query = useQuery({
    queryKey: ["return-cases", user?.id, orderId, true],
    queryFn: ({ signal }) => supportApi.cases(orderId, signal),
    enabled: active,
    refetchInterval: active ? 15000 : false,
  });
  const record = query.data?.cases.find((item) => item.id === caseId);
  async function refresh(logisticsOnly = false) {
    const keys = logisticsOnly
      ? [
          "return-cases",
          "return-admin",
          "seller-orders",
          "seller-owned-order",
          "admin-shipping-detail",
        ]
      : [
          "return-cases",
          "return-admin",
          "admin-shipping-detail",
          "admin-analytics",
          "admin-shipping-all",
          "seller-orders",
          "seller-owned-order",
          "seller-products",
          "seller-product",
          "inventory-alerts",
          "earnings",
        ];
    await Promise.all(
      keys.map((key) => client.invalidateQueries({ queryKey: [key] })),
    );
  }
  return (
    <>
      <Link
        prefetch={false}
        href="/admin/support"
        className="mb-5 inline-block font-semibold text-purple-800"
      >
        ← Returns & Refunds
      </Link>
      <Heading
        title="Review Request"
        description={
          record
            ? `${record.requestId} · ${statusLabels[record.status]}`
            : undefined
        }
      />
      <QueryState
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
        empty={!record && query.isSuccess}
      />
      {record && (
        <>
          <nav aria-label="Request views" className="mb-5 flex flex-wrap gap-3">
            {[
              ["details", "Request & decision"],
              [
                "messages",
                record.unread ? "Conversation · New" : "Conversation",
              ],
              ["history", "Timeline"],
            ].map(([value, label]) => (
              <Button
                key={value}
                variant={tab === value ? "primary" : "secondary"}
                onClick={() => url.set({ tab: value })}
              >
                {label}
              </Button>
            ))}
          </nav>
          <div hidden={tab !== "messages"}>
            <Conversation
              record={record}
              active={tab === "messages"}
              refresh={refresh}
            />
          </div>
          {tab === "details" && (
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,0.85fr)]">
              <CaseDetails record={record} refresh={refresh} />
              <div className="min-w-0 space-y-4">
                {!query.isError && (
                  <>
                    <RefundRecovery
                      key={`refund:${record.id}:${record.version}`}
                      record={record}
                      refresh={refresh}
                    />
                    <ReverseLogisticsActions
                      key={`${record.id}:${record.version}`}
                      record={record}
                      refresh={() => refresh(true)}
                    />
                    <CaseActions
                      key={`${record.id}:${record.inspection?.at ?? "none"}`}
                      record={record}
                      refresh={refresh}
                    />
                  </>
                )}
              </div>
            </div>
          )}
          {tab === "history" && (
            <div className="space-y-4">
              {record.history.map((event) => (
                <Card key={event.id}>
                  <h2 className="font-semibold">
                    {eventLabels[event.action] ?? event.action} ·{" "}
                    {statusLabels[event.status]}
                  </h2>
                  <div className="my-3 whitespace-pre-wrap break-words text-sm">
                    {event.note}
                    {event.internalNote && (
                      <p className="mt-2 text-xs text-slate-500">
                        Internal: {event.internalNote}
                      </p>
                    )}
                    {event.actorId && (
                      <p className="mt-1 break-all text-xs text-slate-500">
                        Recorded by: {event.actorId}
                      </p>
                    )}
                  </div>
                  <p className="mb-3 text-xs">
                    {event.actor} · {dateTime(event.at)}
                  </p>
                  {event.address && (
                    <p className="mb-3 text-sm">
                      {Object.values(event.address).join(", ")}
                    </p>
                  )}
                  {event.schedule && (
                    <p className="mb-3 text-sm">
                      {event.schedule.mode} · {event.schedule.start} –{" "}
                      {event.schedule.end} · {event.schedule.contact} ·{" "}
                      {event.schedule.reference} · {event.schedule.instructions}
                    </p>
                  )}
                  {event.reverseBooking && (
                    <p className="mb-3 break-words text-sm">
                      {event.reverseBooking.courier} · AWB{" "}
                      {event.reverseBooking.awb} · Booked{" "}
                      {dateTime(event.reverseBooking.bookedAt)}
                    </p>
                  )}
                  <EvidencePhotos orderId={orderId} ids={event.photoIds} />
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
