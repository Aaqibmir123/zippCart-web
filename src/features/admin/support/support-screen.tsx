"use client";
import Link from "next/link";
import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useAuth } from "../../auth/auth-provider";
import { useUrlState } from "../../../lib/hooks/use-url-state";
import { useScreenActive } from "../../../lib/hooks/use-page-active";
import { reasonLabels, statusLabels } from "../../../lib/contracts/returns";
import { money, dateTime } from "../../../lib/format";
import { supportApi } from "./support-api";
import { LegacyScreen } from "./legacy-screen";
import { pendingAdminAction } from "./support-model";
import {
  Badge,
  Button,
  Card,
  Field,
  Heading,
  Notice,
  QueryState,
  Select,
} from "../../../components/ui";

export function SupportScreen() {
  const { user } = useAuth();
  const url = useUrlState();
  const status = url.get("status", "all");
  const preference = ["refund", "exchange"].includes(url.get("type"))
    ? url.get("type")
    : "all";
  const search = url.get("q");
  const [draft, setDraft] = useState(search);
  const active = useScreenActive();
  const archived = status === "archived";
  const query = useInfiniteQuery({
    queryKey: ["return-admin", user?.id, status, preference, search],
    initialPageParam: 1,
    staleTime: 5000,
    retry: false,
    queryFn: ({ pageParam, signal }) =>
      supportApi.list(status, pageParam, preference, search, signal),
    getNextPageParam: (last) => last.nextPage ?? undefined,
    enabled:
      active && !!user?.roles?.includes("admin") && !user.reviewer && !archived,
    refetchInterval: active && !archived ? 10000 : false,
  });
  const cases = query.data?.pages.flatMap((page) => page.cases) ?? [];
  return (
    <>
      <Heading
        title="Returns & Refunds"
        description="Review customer returns, refunds and exchanges."
        actions={
          <Link
            prefetch={false}
            href="/admin/shipping/rto"
            className="text-sm font-semibold text-purple-800"
          >
            RTO management →
          </Link>
        }
      />
      <nav
        aria-label="Return request types"
        className="mb-4 flex flex-wrap gap-2"
      >
        {[
          ["all", "All Requests"],
          ["refund", "Refund Requests"],
          ["exchange", "Exchange Requests"],
        ].map(([value, label]) => (
          <Button
            key={value}
            variant={preference === value ? "primary" : "secondary"}
            onClick={() =>
              url.set({ type: value, ...(archived ? { status: "all" } : {}) })
            }
          >
            {label}
          </Button>
        ))}
      </nav>
      <div className="mb-5 grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_15rem]">
        <form
          className="flex min-w-0 items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            url.set({ q: draft.trim() || null });
          }}
        >
          <div className="min-w-0 flex-1">
            <Field
              label="Search requests"
              placeholder="Order ID, request ID, product or customer"
              maxLength={80}
              value={draft}
              disabled={archived}
              onChange={(event) => setDraft(event.target.value)}
            />
          </div>
          <Button type="submit" disabled={archived}>
            Search
          </Button>
          {search && (
            <Button
              variant="secondary"
              onClick={() => {
                setDraft("");
                url.set({ q: null });
              }}
            >
              Clear
            </Button>
          )}
        </form>
        <Select
          label="Request status"
          value={status}
          onChange={(value) =>
            url.set({
              status: value,
              ...(value === "archived" ? { type: "all", q: null } : {}),
            })
          }
          options={[
            { value: "all", label: "All statuses" },
            { value: "open", label: "Open requests" },
            { value: "under_review", label: "Awaiting review" },
            { value: "pickup_pending", label: "Awaiting collection" },
            { value: "refund_pending", label: "Refund pending" },
            { value: "closed", label: "Completed / closed" },
            { value: "archived", label: "Archived records" },
          ]}
        />
      </div>
      {user?.reviewer ? (
        <Notice>
          Customer return records are unavailable in reviewer access.
        </Notice>
      ) : archived ? (
        <LegacyScreen embedded />
      ) : (
        <>
          <div
            className="mb-3 flex items-center justify-between text-sm text-slate-500"
            aria-live="polite"
          >
            <span>{query.data?.pages[0]?.total ?? 0} requests</span>
            <span>
              {query.isFetching && !query.isPending
                ? "Updating…"
                : "Updates automatically"}
            </span>
          </div>
          <QueryState
            pending={query.isPending}
            error={query.error}
            retry={() => void query.refetch()}
            empty={query.isSuccess && !cases.length}
          />
          <div className="space-y-3">
            {cases.map((record) => (
              <Card key={record.id} className="!p-4 sm:!p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words font-semibold text-slate-900">
                      {record.itemNames?.join(", ") ||
                        record.itemName ||
                        "Returned items"}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {record.preference === "exchange"
                        ? "Exchange request"
                        : "Refund request"}{" "}
                      · Quantity {record.quantity ?? "—"} ·{" "}
                      {money(record.amount)}
                    </p>
                  </div>
                  <Badge>{statusLabels[record.status]}</Badge>
                </div>
                <dl className="mt-4 grid gap-x-5 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  {Object.entries({
                    Customer: record.customer,
                    Seller: record.seller || "Seller unavailable",
                    Reason: record.reason
                      ? reasonLabels[record.reason]
                      : "See request",
                    Submitted: dateTime(record.createdAt),
                  }).map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-xs text-slate-500">{label}</dt>
                      <dd className="mt-1 break-words text-slate-800">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3">
                  <div className="min-w-0 text-xs text-slate-500">
                    <p className="break-all">Request {record.requestId}</p>
                    <Link
                      href={`/admin/shipping/${record.orderId}`}
                      prefetch={false}
                      className="mt-1 inline-block break-all text-purple-800"
                    >
                      Order {record.orderId}
                    </Link>
                    {pendingAdminAction(record.status) && (
                      <p className="mt-2 text-sm font-medium text-amber-800">
                        Admin action: {pendingAdminAction(record.status)}
                      </p>
                    )}
                    {record.bookingOverdue && (
                      <p className="mt-1 text-amber-800">
                        Booking overdue · Proposed 24-hour target
                      </p>
                    )}
                  </div>
                  <Link
                    prefetch={false}
                    href={`/admin/support/${record.orderId}/${record.id}?tab=details`}
                    className="shrink-0 rounded-xl bg-purple-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-800"
                  >
                    {record.unread ? "New message · " : ""}Review Request →
                  </Link>
                </div>
              </Card>
            ))}
          </div>
          {query.hasNextPage && (
            <Button
              className="mt-5"
              variant="secondary"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              Load more requests
            </Button>
          )}
        </>
      )}
    </>
  );
}
