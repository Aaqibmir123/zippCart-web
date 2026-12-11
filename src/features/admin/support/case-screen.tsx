"use client";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../auth/auth-provider";
import { useScreenActive } from "../../../lib/hooks/use-page-active";
import { useUrlState } from "../../../lib/hooks/use-url-state";
import { supportApi } from "./support-api";
import { CaseActions } from "./case-actions";
import { actionsFor } from "./action-model";
import { CaseDetails } from "./case-details";
import { RefundRecovery } from "./refund-recovery";
import { ReverseLogisticsActions } from "./reverse-logistics";
import { Conversation } from "./conversation";
import { EvidencePhotos } from "./evidence-photos";
import { dateTime } from "../../../lib/format";
import { eventLabels, nextStepFor } from "./support-model";
import {
  statusLabels,
  type ReturnStatus,
} from "../../../lib/contracts/returns";
import { Badge, Button, Card, QueryState } from "../../../components/ui";

const phases: { label: string; statuses: ReturnStatus[] }[] = [
  {
    label: "Review",
    statuses: ["under_review", "information_needed", "rejected", "cancelled"],
  },
  {
    label: "Return shipment",
    statuses: [
      "pickup_pending",
      "reverse_booked",
      "pickup_scheduled",
      "pickup_failed",
      "picked_up",
      "in_transit",
    ],
  },
  {
    label: "Inspection",
    statuses: ["delivered_to_seller", "inspection", "inspection_disputed"],
  },
  {
    label: "Resolution",
    statuses: [
      "refund_pending",
      "refund_completed",
      "exchange_pending",
      "replacement_dispatched",
      "exchange_completed",
    ],
  },
];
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
  const phaseStatus = record?.resumeStatus ?? record?.status ?? "under_review";
  const phaseIndex = phases.findIndex((phase) =>
    phase.statuses.includes(phaseStatus),
  );
  const decisions = record ? actionsFor(record) : [];
  const decisionFirst =
    !record?.reverseVersion ||
    decisions.some((item) => item.value !== "ask_information");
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
  const decisionPanel =
    record && (!record.reverseVersion || decisions.length > 0) ? (
      <CaseActions
        key={`${record.id}:${record.inspection?.at ?? "none"}`}
        record={record}
        refresh={refresh}
      />
    ) : null;
  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-5">
      <Link
        prefetch={false}
        href="/admin/support"
        className="inline-flex min-h-11 items-center text-sm font-semibold text-purple-800 hover:text-purple-950 focus-visible:outline-2 focus-visible:outline-purple-500"
      >
        ← Returns & Refunds
      </Link>
      <header className="overflow-hidden rounded-2xl border border-slate-200 bg-white sm:rounded-3xl">
        <div className="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-7">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-purple-700">
              Returns &amp; support
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              Review Request
            </h1>
            {record && (
              <p className="mt-2 break-all text-sm text-slate-500">
                {record.requestId}
              </p>
            )}
          </div>
          {record && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600">
                {record.preference === "exchange" ? "Exchange" : "Refund"}
              </span>
              <Badge>{statusLabels[record.status]}</Badge>
            </div>
          )}
        </div>
        {record && (
          <>
            <ol
              aria-label="Request stages"
              className="grid grid-cols-2 gap-2 border-t border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-4 sm:px-7"
            >
              {phases.map((phase, index) => (
                <li
                  key={phase.label}
                  aria-current={index === phaseIndex ? "step" : undefined}
                  className={`flex min-w-0 items-center gap-2 rounded-xl px-2 py-2 text-xs font-medium sm:text-sm ${index === phaseIndex ? "bg-purple-100 text-purple-950" : "text-slate-500"}`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${index === phaseIndex ? "bg-purple-700 text-white" : "border border-slate-200 bg-white text-slate-500"}`}
                  >
                    {index + 1}
                  </span>
                  {phase.label}
                </li>
              ))}
            </ol>
            <div className="border-t border-slate-100 px-5 py-4 sm:px-7">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Next step
              </p>
              <p className="mt-1 text-sm leading-6 text-slate-800">
                {nextStepFor(record, true)}
              </p>
            </div>
          </>
        )}
      </header>
      <QueryState
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
        empty={!record && query.isSuccess}
      />
      {record && (
        <>
          <nav
            aria-label="Request views"
            className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-white p-1.5"
          >
            {[
              ["details", "Overview"],
              ["messages", record.unread ? "Messages · New" : "Messages"],
              ["history", "Activity"],
            ].map(([value, label]) => (
              <Button
                key={value}
                variant={tab === value ? "primary" : "secondary"}
                className="min-w-0 px-2 sm:px-4"
                aria-pressed={tab === value}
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
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.85fr)]">
              <section
                aria-label="Request actions"
                className="min-w-0 space-y-5"
              >
                {!query.isError && (
                  <>
                    {decisionFirst && decisionPanel}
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
                    {!decisionFirst && decisionPanel && (
                      <details className="rounded-2xl border border-slate-200 bg-white p-4">
                        <summary className="cursor-pointer text-sm font-semibold text-slate-700">
                          More support actions
                        </summary>
                        <div className="mt-4">{decisionPanel}</div>
                      </details>
                    )}
                  </>
                )}
              </section>
              <aside aria-label="Request summary" className="min-w-0">
                <CaseDetails record={record} refresh={refresh} />
              </aside>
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
    </div>
  );
}
