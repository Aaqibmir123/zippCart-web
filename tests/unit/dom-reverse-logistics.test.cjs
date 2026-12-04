const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { loadDom } = require("./helpers/load-dom.cjs");

test("reverse shipment renders public evidence and isolates Admin expenses", () => {
  const { ReturnShipment } = loadDom()("components/return-shipment.tsx");
  const shipment = {
    booking: {
      awb: "REVERSE-123",
      courier: "Recorded courier",
      bookedAt: "2026-11-01T10:00:00Z",
      recordedBy: "PRIVATE-ACTOR",
    },
    expenses: [
      {
        kind: "failed_pickup",
        amountPaise: 12345,
        reference: "PRIVATE-RECEIPT",
      },
    ],
    bookingOverdue: true,
  };
  const render = (admin) =>
    renderToStaticMarkup(
      React.createElement(ReturnShipment, { shipment, admin }),
    );
  assert.match(render(false), /REVERSE-123/);
  assert.match(render(false), /Recorded courier/);
  assert.doesNotMatch(render(false), /PRIVATE|123\.45|24-hour/);
  assert.match(render(true), /PRIVATE-RECEIPT/);
  assert.match(render(true), /PRIVATE-ACTOR/);
  assert.match(render(true), /24-hour/);
  assert.match(render(true), /refunds and seller earnings are unchanged/);
});

test("manual reverse workflow preserves delivery evidence and exposes Admin inspection through final outcomes", () => {
  const load = loadDom();
  const { actionsFor } = load("features/admin/support/action-model.ts");
  const record = {
    reverseVersion: 1,
    status: "picked_up",
    preference: "refund",
    history: [],
  };
  const names = (status) =>
    actionsFor({ ...record, status }).map((a) => a.value);
  assert.equal(names("picked_up").includes("received"), false);
  assert.equal(names("delivered_to_seller").includes("received"), true);
  assert.equal(names("inspection").includes("inspection_pass"), true);
  assert.equal(names("inspection").includes("inspection_dispute"), true);
  const { milestonesFor, currentStatus } = load(
    "features/admin/support/progress-model.ts",
  );
  const milestones = milestonesFor(record);
  assert.ok(milestones.some((m) => m.label === "Delivered to seller"));
  assert.ok(milestones.some((m) => m.label === "Inspection accepted"));
  assert.equal(milestones.at(-1).label, "Refund completed");
  assert.equal(milestones.at(-1).reached(record), false);
  assert.equal(
    milestones.at(-1).reached({ ...record, status: "refund_completed" }),
    true,
  );
  assert.match(
    currentStatus({ ...record, status: "inspection" }),
    /Quality inspection pending/,
  );
  assert.equal(
    actionsFor({ ...record, reverseVersion: undefined }).some(
      (a) => a.value === "received",
    ),
    true,
  );
});

test("manual evidence timestamps preserve seconds and reject invalid dates", () => {
  const { isoDate } = loadDom()("features/admin/support/action-model.ts");
  assert.equal(new Date(isoDate("2026-11-27 10:20:35")).getSeconds(), 35);
  assert.throws(() => isoDate("2026-02-30 10:20:35"));
  assert.throws(() => isoDate("2026-11-27 10:20:99"));
});

test("Admin Returns list classifies requests, exposes review details and avoids obsolete navigation", () => {
  let options;
  const query = {
    data: {
      pages: [
        {
          total: 1,
          cases: [
            {
              id: "case",
              orderId: "order-id",
              requestId: "RET-EXISTING",
              preference: "refund",
              status: "under_review",
              amount: 500,
              quantity: 2,
              reason: "size_fit",
              customer: "Customer",
              seller: "Seller",
              itemNames: ["Sneakers"],
              createdAt: "2026-11-28T05:35:00Z",
            },
          ],
        },
      ],
    },
    isPending: false,
    isSuccess: true,
    isFetching: false,
  };
  const load = loadDom({
    "next/link": {
      default: (props) =>
        React.createElement("a", { href: props.href }, props.children),
    },
    "@tanstack/react-query": {
      useInfiniteQuery: (input) => {
        options = input;
        return query;
      },
    },
    "../../auth/auth-provider": {
      useAuth: () => ({ user: { id: "admin", roles: ["admin"] } }),
    },
    "../../../lib/hooks/use-url-state": {
      useUrlState: () => ({ get: (_key, fallback = "") => fallback, set() {} }),
    },
    "../../../lib/hooks/use-page-active": { useScreenActive: () => true },
    "./legacy-screen": { LegacyScreen: () => null },
  });
  const { SupportScreen } = load("features/admin/support/support-screen.tsx");
  const html = renderToStaticMarkup(React.createElement(SupportScreen));
  for (const text of [
    "Returns &amp; Refunds",
    "All Requests",
    "Refund Requests",
    "Exchange Requests",
    "Seller",
    "Quantity 2",
    "RET-EXISTING",
    "Review Request",
    "Admin action:",
  ])
    assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, />Active<|>History<|>Earlier requests<|>Stock</);
  assert.match(html, /case\?tab=details/);
  assert.deepEqual(options.queryKey, [
    "return-admin",
    "admin",
    "all",
    "all",
    "",
  ]);
  assert.equal(options.refetchInterval, 10000);
});

test("compact detail fields omit missing data while preserving zero amounts and default rendering", () => {
  const { Details } = loadDom()("components/ui.tsx");
  const values = {
    Missing: undefined,
    Empty: "",
    Amount: 0,
    Status: "Under review",
  };
  const compact = renderToStaticMarkup(
    React.createElement(Details, { values, omitEmpty: true }),
  );
  assert.doesNotMatch(compact, />Missing<|>Empty</);
  assert.match(compact, />0</);
  assert.match(compact, /Under review/);
  assert.match(
    renderToStaticMarkup(React.createElement(Details, { values })),
    />Missing</,
  );
});

test("conversation preserves Admin questions and decision reasons while operational events remain in timeline", () => {
  const { isChatMessage } = loadDom()(
    "features/admin/support/support-model.ts",
  );
  for (const action of [
    "submitted",
    "message",
    "reply",
    "ask_information",
    "reject",
    "inspection_dispute",
  ])
    assert.equal(isChatMessage({ action }), true);
  for (const action of ["schedule", "book_reverse", "reverse_expense"])
    assert.equal(isChatMessage({ action }), false);
});

test("Seller inspection keeps Admin authority, restores saved findings and only appears at physical receipt stages", () => {
  const load = loadDom({
    "./orders-api": { sellerOrderApi: {} },
    "../../../components/confirm-button": {
      ConfirmButton: (props) =>
        React.createElement(
          "button",
          { disabled: props.disabled },
          props.label,
        ),
    },
  });
  const { ReturnInspection } = load(
    "features/seller/orders/return-inspection.tsx",
  );
  const record = {
    id: "case",
    version: 4,
    status: "inspection",
    items: [{ index: 0, name: "Returned shirt", quantity: 2 }],
    inspection: {
      outcome: "issue",
      receivedQuantity: 1,
      note: "One item missing",
      items: [{ index: 0, quantity: 0 }],
    },
  };
  const render = (value) =>
    renderToStaticMarkup(
      React.createElement(ReturnInspection, {
        orderId: "order",
        record: value,
        refresh: async () => {},
      }),
    );
  const html = render(record);
  assert.match(html, /Admin makes the final decision/);
  assert.match(html, /One item missing/);
  assert.match(html, /value="issue" selected/);
  assert.match(html, /Received quantity/);
  assert.match(html, /Sellable: Returned shirt/);
  assert.match(html, /Send inspection to Admin/);
  assert.doesNotMatch(
    html,
    /Authorize refund|Dispatch replacement|Accept inspection/,
  );
  for (const status of [
    "under_review",
    "picked_up",
    "refund_pending",
    "replacement_dispatched",
    "exchange_completed",
  ])
    assert.equal(render({ ...record, status }), "");
  assert.equal(
    render({ ...record, inventory: { inspectedAt: "2026-12-02" } }),
    "",
  );
});

test("Admin recovery offers reconciliation and reserves new attempts for failed original-payment refunds", () => {
  const load = loadDom({
    "./support-api": { supportApi: {} },
    "../../../components/confirm-button": {
      ConfirmButton: (props) =>
        React.createElement("button", null, props.label),
    },
  });
  const { RefundRecovery } = load("features/admin/support/refund-recovery.tsx");
  const record = {
    id: "case",
    orderId: "order",
    status: "refund_pending",
    refundMethod: "original",
  };
  const render = (value) =>
    renderToStaticMarkup(
      React.createElement(RefundRecovery, {
        record: value,
        refresh: async () => {},
      }),
    );
  assert.match(render(record), /Reconcile refund/);
  assert.doesNotMatch(render(record), /Authorize verified retry/);
  assert.match(
    render({ ...record, refundRecovery: { state: "failed" } }),
    /Authorize verified retry/,
  );
  assert.doesNotMatch(
    render({ ...record, refundRecovery: { state: "processing" } }),
    /Authorize verified retry/,
  );
  assert.equal(render({ ...record, refundMethod: "upi" }), "");
  assert.equal(render({ ...record, status: "refund_completed" }), "");
});
