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
  const { nextStepFor } = load("features/admin/support/support-model.ts");
  const scheduled = { ...record, status: "pickup_scheduled" };
  assert.match(nextStepFor(scheduled, true), /Rehbar/);
  assert.doesNotMatch(nextStepFor(scheduled), /window in Details/);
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

function shipmentHarness(send = async () => {}, overrides = {}) {
  const {
    hookHarness,
  } = require("../../../frontend/tests/helpers/hook-harness.cjs");
  const hooks = hookHarness(),
    calls = [];
  const record = {
    id: "case",
    orderId: "order",
    version: 3,
    reverseVersion: 1,
    status: "reverse_booked",
    items: [{ quantity: 2 }],
    history: [],
    reverse: {
      booking: {
        awb: "REV-123",
        courier: "Recorded courier",
        bookedAt: "2026-11-01T10:00:00Z",
      },
    },
    ...overrides,
  };
  const { ReverseLogisticsActions } = loadDom({
    react: hooks.react,
    "../../../components/ui": Object.fromEntries(
      ["Button", "Card", "Check", "Field", "Notice", "Select", "TextArea"].map(
        (name) => [name, name],
      ),
    ),
    "./support-api": {
      supportApi: {
        action: async (value, input) => {
          calls.push(input);
          return send(value, input);
        },
      },
    },
  })("features/admin/support/reverse-logistics.tsx");
  const render = () =>
    hooks.render(() =>
      ReverseLogisticsActions({ record, refresh: async () => {} }),
    );
  const nodes = (tree) =>
    !tree || typeof tree !== "object"
      ? []
      : [tree, ...React.Children.toArray(tree.props?.children).flatMap(nodes)];
  const node = (label) =>
    nodes(render()).find(
      (item) => item.props.label === label || item.props.children === label,
    );
  return { render, node, calls, record };
}

test("shipment updates are unified while legacy scheduling and financial decisions stay separate", () => {
  const { shipmentActionsFor, actionsFor } = loadDom()(
    "features/admin/support/action-model.ts",
  );
  const record = {
    reverseVersion: 1,
    status: "reverse_booked",
    reverse: { booking: {} },
  };
  const names = (value) => shipmentActionsFor(value).map((item) => item.value);
  assert.deepEqual(names(record), [
    "schedule",
    "picked_up",
    "pickup_failed",
    "message",
  ]);
  assert.equal(
    actionsFor({ ...record, status: "pickup_scheduled" }).some((item) =>
      ["schedule", "picked_up", "pickup_failed"].includes(item.value),
    ),
    false,
  );
  assert.equal(
    actionsFor({
      ...record,
      reverseVersion: undefined,
      status: "pickup_scheduled",
    }).some((item) => item.value === "picked_up"),
    true,
  );
  assert.deepEqual(names({ ...record, status: "in_transit" }), [
    "delivered_to_seller",
    "message",
  ]);
  assert.deepEqual(names({ ...record, addressChangeRequested: true }), [
    "schedule",
    "message",
  ]);
  assert.deepEqual(names({ ...record, status: "refund_completed" }), []);
  assert.equal(
    names(record).some((name) => /refund|inspection/.test(name)),
    false,
  );
});

test("shipment updates use default messages, single-request locking and no duplicate booking fields", async () => {
  let release;
  const h = shipmentHarness(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  assert.equal(h.node("Tracking number / AWB"), undefined);
  h.node("Shipment update").props.onChange("picked_up");
  assert.equal(
    h.node("Customer update").props.value,
    "Your return parcel has been picked up.",
  );
  const pending = h.node("Save update").props.onClick();
  assert.equal(h.node("Saving…").props.disabled, true);
  await h.node("Saving…").props.onClick();
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].action, "picked_up");
  assert.ok(h.calls[0].occurredAt);
  assert.equal(h.calls[0].pickup, undefined);
  release();
  await pending;
  assert.equal(h.node("Save update").props.disabled, true);
});

test("failed network retries preserve the request key and automatic timestamp", async () => {
  let attempts = 0;
  const h = shipmentHarness(async () => {
    if (++attempts === 1) throw Error("Temporary network failure");
  });
  h.node("Shipment update").props.onChange("picked_up");
  await h.node("Save update").props.onClick();
  assert.ok(h.node("Save update"));
  await new Promise((resolve) => setTimeout(resolve, 5));
  await h.node("Save update").props.onClick();
  assert.equal(h.calls.length, 2);
  assert.deepEqual(h.calls[0], h.calls[1]);
});

test("custom messages and seller receipt have distinct payloads and receipt confirmation", async () => {
  const custom = shipmentHarness();
  custom.node("Shipment update").props.onChange("message");
  assert.equal(custom.node("Save update").props.disabled, true);
  custom
    .node("Custom customer update")
    .props.onChange("The courier reports a weather delay.");
  await custom.node("Save update").props.onClick();
  assert.equal(custom.calls[0].action, "message");
  assert.deepEqual(custom.calls[0].photoIds, []);
  assert.equal(custom.calls[0].occurredAt, undefined);
  const received = shipmentHarness(async () => {}, { status: "in_transit" });
  assert.equal(received.node("Save update").props.disabled, true);
  received
    .node("The seller received all 2 items. Inspection is still required.")
    .props.onChange(true);
  await received.node("Save update").props.onClick();
  assert.equal(received.calls[0].action, "delivered_to_seller");
  assert.equal(received.calls[0].quantity, 2);
});

test("shipment card renders responsive controls with optional details and collapsed Admin expenses", () => {
  const { ReverseLogisticsActions } = loadDom({
    "./support-api": { supportApi: {} },
  })("features/admin/support/reverse-logistics.tsx");
  const html = renderToStaticMarkup(
    React.createElement(ReverseLogisticsActions, {
      record: shipmentHarness().record,
      refresh: async () => {},
    }),
  );
  assert.match(html, /Return shipment updates/);
  assert.match(html, /REV-123/);
  assert.match(html, /Expenses \(Admin only\)/);
  assert.match(html, /w-full sm:w-auto/);
  assert.doesNotMatch(
    html,
    /<details[^>]* open|Manual reverse logistics|Record manual reverse booking/,
  );
});
