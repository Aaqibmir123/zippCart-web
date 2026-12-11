const test = require("node:test");
const assert = require("node:assert/strict");
const { loadDom } = require("./helpers/load-dom.cjs");

test("request overview prioritizes the current action and keeps messages and reference details secondary", () => {
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const captured = [];
  const record = {
    id: "case",
    orderId: "order",
    requestId: "RET-EXISTING",
    version: 1,
    reverseVersion: 1,
    status: "under_review",
    preference: "refund",
    reason: "size_fit",
    amount: 500,
    photoIds: [],
    history: [],
    refundMethod: "upi",
    items: [
      {
        index: 0,
        name: "Returned shirt",
        color: "Blue",
        size: "M",
        quantity: 1,
      },
    ],
    pickupAddress: {
      name: "Customer",
      phone: "0000000000",
      line1: "Recorded pickup address",
    },
    createdAt: "2026-11-01T10:00:00Z",
    updatedAt: "2026-11-01T10:00:00Z",
  };
  const load = loadDom({
    "next/link": {
      default: (props) =>
        React.createElement("a", { href: props.href }, props.children),
    },
    "@tanstack/react-query": {
      useQuery: (options) => {
        captured.push(options);
        return { data: { cases: [record] }, isSuccess: true };
      },
      useQueryClient: () => ({ invalidateQueries: async () => {} }),
    },
    "../../auth/auth-provider": { useAuth: () => ({ user: { id: "admin" } }) },
    "../../../lib/hooks/use-page-active": { useScreenActive: () => true },
    "../../../lib/hooks/use-url-state": {
      useUrlState: () => ({ get: (_key, fallback) => fallback, set() {} }),
    },
    "./conversation": { Conversation: () => null },
    "./support-api": { supportApi: {} },
  });
  const { CaseScreen } = load("features/admin/support/case-screen.tsx");
  const render = () =>
    renderToStaticMarkup(
      React.createElement(CaseScreen, { orderId: "order", caseId: "case" }),
    );
  let html = render();
  assert.match(html, /aria-label="Request stages"/);
  assert.match(html, /aria-label="Request actions"/);
  assert.ok(
    html.indexOf("Review this request") <
      html.indexOf("Send a customer update"),
  );
  assert.ok(
    html.indexOf('aria-label="Request actions"') <
      html.indexOf('aria-label="Request summary"'),
  );
  assert.match(html, /Customer &amp; pickup address/);
  assert.doesNotMatch(html, /No photos attached|Request &amp; decision/);
  record.status = "pickup_pending";
  html = render();
  assert.match(html, /Link Rehbar shipment/);
  assert.match(html, /More support actions/);
  assert.match(html, /save its AWB and courier/);
  record.status = "picked_up";
  record.reverse = {
    booking: {
      awb: "REV-123",
      courier: "Recorded courier",
      bookedAt: record.createdAt,
    },
  };
  html = render();
  assert.match(html, /In transit to seller/);
  assert.doesNotMatch(html, /Review this request/);
  assert.ok(captured.every((options) => options.refetchInterval === 15000));
});

test("store approval invalidates cached seller account summaries as well as store lists", async () => {
  const invalidated = [],
    reviews = [];
  const load = loadDom({
    react: { useState: (value) => [value, () => {}] },
    "next/link": "Link",
    "@tanstack/react-query": {
      useQuery: () => ({
        data: {
          store: {
            status: "pending",
            createdAt: "2026-11-29T00:00:00Z",
            payout: { method: "upi", upiId: "isolated-fixture" },
          },
        },
      }),
      useQueryClient: () => ({
        invalidateQueries: async ({ queryKey }) => {
          invalidated.push(queryKey[0]);
        },
      }),
    },
    "../../auth/auth-provider": { useAuth: () => ({ user: { id: "admin" } }) },
    "./stores-api": {
      adminStoreApi: {
        review: async (...args) => {
          reviews.push(args);
        },
      },
    },
    "../../../components/confirm-button": { ConfirmButton: "Confirm" },
    "../../../components/dialog": { Dialog: "Dialog" },
    "../../../components/ui": Object.fromEntries(
      [
        "Badge",
        "Button",
        "Card",
        "Details",
        "Heading",
        "Notice",
        "QueryState",
        "TextArea",
      ].map((name) => [name, name]),
    ),
  });
  const tree = load("features/admin/stores/store-detail.tsx").StoreDetail({
    id: "store",
  });
  const nodes = (value) =>
    Array.isArray(value)
      ? value.flatMap(nodes)
      : value && typeof value === "object"
        ? [value, ...nodes(value.props?.children)]
        : [];
  await nodes(tree)
    .find((node) => node.props?.label === "Approve store")
    .props.onConfirm();
  assert.equal(reviews.length, 1);
  for (const key of [
    "admin-stores",
    "admin-store-counts",
    "admin-sellers",
    "admin-seller",
  ])
    assert.ok(invalidated.includes(key), key);
});

test("queue-only Admin queries stay authorized, abortable, scoped and covered by existing analytics invalidation", async () => {
  const calls = [];
  let user = { id: "admin-one", roles: ["admin"] },
    active = true;
  const load = loadDom({
    "@tanstack/react-query": { useQuery: (options) => options },
    "../../auth/auth-provider": { useAuth: () => ({ user }) },
    "../../../lib/hooks/use-page-active": {
      useScreenActive: (enabled) => enabled && active,
    },
    "../../../lib/api/client": {
      apiRequest: async (...args) => {
        calls.push(args);
        return {};
      },
    },
  });
  const { useAdminQueueCounts, useAdminAnalytics } = load(
    "features/admin/overview/analytics-api.ts",
  );
  const options = useAdminQueueCounts();
  assert.deepEqual(options.queryKey, [
    "admin-analytics",
    "admin-one",
    "queues",
  ]);
  assert.equal(options.staleTime, 30000);
  const signal = new AbortController().signal;
  await options.queryFn({ signal });
  assert.equal(calls[0][0], "/admin/analytics?view=queues");
  assert.equal(calls[0][1].signal, signal);
  assert.equal(options.enabled, true);
  active = false;
  assert.equal(useAdminQueueCounts().enabled, false);
  active = true;
  user = { id: "seller", roles: ["seller"] };
  assert.equal(useAdminQueueCounts().enabled, false);
  user = { id: "other-admin", roles: ["admin"] };
  assert.deepEqual(useAdminQueueCounts().queryKey, [
    "admin-analytics",
    "other-admin",
    "queues",
  ]);
  assert.equal(useAdminQueueCounts(false).enabled, false);
  await useAdminAnalytics(30).queryFn({ signal });
  assert.equal(calls[1][0], "/admin/analytics?days=30");
});

test("cached Indian number and date formatters preserve existing customer/seller/admin presentation exactly", () => {
  const { money, dateTime } = loadDom()("lib/format.ts");
  for (const value of [
    0,
    1,
    12.125,
    500,
    99999.99,
    1234567.89,
    -1,
    NaN,
    Infinity,
  ])
    assert.equal(
      money(value),
      `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`,
    );
  for (const value of [
    "2026-11-29T00:00:00Z",
    "2026-01-31T20:45:59Z",
    new Date("2026-06-01T03:30:00Z"),
  ]) {
    const expected = new Date(value).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    assert.equal(dateTime(value), expected);
  }
  for (const value of [null, undefined, "", "invalid"])
    assert.equal(dateTime(value), "Not recorded");
});

test("Admin list APIs forward abort signals without changing endpoint/filter contracts", async () => {
  const calls = [];
  const load = loadDom({
    "../../../lib/api/client": {
      apiRequest: async (...args) => {
        calls.push(args);
        return {};
      },
    },
  });
  const signal = new AbortController().signal;
  await load("features/admin/products/products-api.ts").productReviewApi.list(
    "pending",
    "shirt",
    "",
    1,
    signal,
  );
  await load("features/admin/stores/stores-api.ts").adminStoreApi.list(
    "approved",
    undefined,
    signal,
  );
  await load("features/admin/stores/stores-api.ts").adminStoreApi.counts(
    signal,
  );
  await load("features/admin/sellers/sellers-api.ts").sellersApi.list(
    { q: "name", account: "all", onboarding: "all", page: 1 },
    signal,
  );
  await load("features/admin/support/support-api.ts").supportApi.cases(
    "a".repeat(24),
    signal,
  );
  const reviews = load("features/admin/reviews/reviews-api.ts").adminReviewsApi;
  await reviews.list(1, "all", "", "", signal);
  await reviews.audit("review", signal);
  for (const [, options] of calls) {
    assert.equal(options.signal, signal);
    assert.equal(options.method, "GET");
  }
  assert.equal(calls.length, 7);
});

test("Admin review caching and cancellation preserve the shared Seller defaults", async () => {
  const options = [],
    calls = [];
  const load = loadDom({
    react: { useState: (value) => [value, () => {}] },
    "@tanstack/react-query": {
      useInfiniteQuery: (value) => {
        options.push(value);
        return {};
      },
    },
    "../features/auth/auth-provider": {
      useAuth: () => ({ user: { id: "user" } }),
    },
    "../lib/hooks/use-url-state": {
      useUrlState: () => ({ get: (_, fallback = "") => fallback }),
    },
    "./dialog": { Dialog: "Dialog" },
    "./ui": Object.fromEntries(
      [
        "Badge",
        "Button",
        "Card",
        "Field",
        "Heading",
        "QueryState",
        "Select",
      ].map((name) => [name, name]),
    ),
  });
  const { ReviewList } = load("components/review-list.tsx");
  const shared = {
    title: "Reviews",
    statuses: ["all"],
    actions: () => null,
    fetchPage: async (...args) => {
      calls.push(args);
      return {};
    },
  };
  ReviewList({
    ...shared,
    scope: "admin",
    staleTime: 30000,
    cancelOnUnmount: true,
  });
  ReviewList({ ...shared, scope: "seller" });
  const signal = new AbortController().signal;
  await options[0].queryFn({ pageParam: 2, signal });
  await options[1].queryFn({
    pageParam: 2,
    get signal() {
      assert.fail("Seller query cancellation must remain unchanged");
    },
  });
  assert.equal(options[0].staleTime, 30000);
  assert.equal(options[1].staleTime, 0);
  assert.deepEqual(calls[0], [2, "all", "", "", signal]);
  assert.deepEqual(calls[1], [2, "all", "", "", undefined]);
});
