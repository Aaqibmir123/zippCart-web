const test = require("node:test");
const assert = require("node:assert/strict");
const { loadDom } = require("./helpers/load-dom.cjs");
const elements = (tree) =>
  Array.isArray(tree)
    ? tree.flatMap(elements)
    : tree && typeof tree === "object"
      ? [tree, ...elements(tree.props?.children)]
      : [];
function harness() {
  const values = [];
  let cursor = 0;
  return {
    react: {
      useRef: (initial) => (values[cursor++] ??= { current: initial }),
      useState(initial) {
        const slot = cursor++;
        if (!(slot in values))
          values[slot] = typeof initial === "function" ? initial() : initial;
        return [
          values[slot],
          (value) => {
            values[slot] =
              typeof value === "function" ? value(values[slot]) : value;
          },
        ];
      },
    },
    render(fn) {
      cursor = 0;
      return elements(fn());
    },
  };
}
const ui = {
  Button: "Button",
  Card: "Card",
  Field: "Field",
  Notice: "Notice",
  Select: "Select",
};
const flush = () => new Promise((resolve) => setImmediate(resolve));

test("packing variance flags financial review without requesting a customer or seller adjustment", () => {
  const hooks = harness(),
    calls = [];
  const parcel = {
    id: "parcel",
    storeId: "seller",
    estimated: false,
    estimate: { weightGrams: 500, lengthCm: 10, widthCm: 10, heightCm: 10 },
    actual: null,
    variance: null,
    reconciliation: {
      reviewRequired: true,
      reviewStatus: "required",
      discrepancies: ["shipping_cost_changed"],
      cod: null,
    },
  };
  const { PackedMeasurements } = loadDom({
    react: hooks.react,
    "@tanstack/react-query": {
      useQuery: () => ({ data: { parcels: [parcel] } }),
      useQueryClient: () => ({}),
      useMutation: () => ({ isPending: false }),
    },
    "../../../lib/api/client": { apiRequest: (...args) => calls.push(args) },
    "../../auth/auth-provider": {
      useAuth: () => ({ user: { id: "admin", roles: ["admin"] } }),
    },
    "../../../components/ui": { ...ui, QueryState: "QueryState" },
  })("features/admin/shipping/packed-measurements.tsx");
  const form = elements(PackedMeasurements({ orderId: "order" })).find(
    (node) => node.type?.name === "ActualForm",
  );
  const render = () => hooks.render(() => form.type(form.props));
  const warning = render().find((node) => node.type === "Notice");
  assert.ok(
    warning.props.children.flat().join("").includes("shipping cost changed"),
  );
  assert.ok(
    warning.props.children
      .flat()
      .join("")
      .includes("Customer charges and seller earnings remain unchanged"),
  );
  parcel.reconciliation = {
    ...parcel.reconciliation,
    reviewRequired: false,
    reviewStatus: "pending",
  };
  assert.ok(
    render()
      .find((node) => node.type === "Notice")
      .props.children.includes("Reconciliation pending"),
  );
  assert.deepEqual(calls, []);
});

test("multi-parcel manifests show original per-parcel COD amounts without repeating the order total as a collection instruction", () => {
  const { labelHtml, labelPaymentText } = loadDom()(
    "features/admin/shipping/label-html.ts",
  );
  const label = {
    reference: "ZC-OFFLINE",
    orderId: "order",
    orderDate: "2026-11-25T12:00:00Z",
    payment: "COD",
    collectAmount: 1000,
    packages: 2,
    itemCount: 2,
    manifestOnly: true,
    customer: {
      name: "Customer",
      address: "Synthetic address",
      phone: "9000000000",
    },
    parcels: [
      {
        id: "parcel-one",
        storeId: "seller-one",
        courier: "Courier <one>",
        codCollectPaise: 60000,
      },
      {
        id: "parcel-two",
        storeId: "seller-two",
        courier: "Courier two",
        codCollectPaise: 40000,
      },
    ],
  };
  const html = labelHtml(label, "c3ludGhldGlj");
  assert.equal(
    labelPaymentText(label),
    "Original order COD total INR 1000.00 (reference only)",
  );
  for (const text of [
    "Order packing manifest only",
    "separate courier labels from manual booking",
    "original COD allocation INR 600.00",
    "original COD allocation INR 400.00",
    "seller-one",
    "seller-two",
    "Courier &lt;one&gt;",
  ])
    assert.ok(html.includes(text), text);
  assert.ok(!html.includes("Collect INR 1000.00"));
  assert.ok(!html.includes("Keep this label securely attached"));
  assert.equal(
    labelPaymentText({ ...label, manifestOnly: false }),
    "Collect INR 1000.00",
    "Single parcel behavior retained",
  );
  assert.equal(
    labelPaymentText({ ...label, payment: "Prepaid", collectAmount: 0 }),
    "Prepaid",
  );
});

test("shipping draft validation rejects empty, fractional weight and excessive precision", () => {
  const { parseShippingDraft } = loadDom()("lib/contracts/logistics.ts");
  const valid = {
    weightGrams: "500",
    lengthCm: "20.25",
    widthCm: "10",
    heightCm: "5",
  };
  assert.deepEqual(parseShippingDraft(valid), {
    weightGrams: 500,
    lengthCm: 20.25,
    widthCm: 10,
    heightCm: 5,
  });
  for (const patch of [
    { weightGrams: "" },
    { weightGrams: "1.5" },
    { widthCm: "0" },
    { heightCm: "1.001" },
    { lengthCm: "Infinity" },
  ]) {
    assert.equal(parseShippingDraft({ ...valid, ...patch }), null);
  }
});

test("admin shipping form requires actual packaging and explicit verification, then locks duplicate saves", async () => {
  const hooks = harness(),
    calls = [];
  let resolve,
    refreshed = 0;
  const { ProductShippingForm } = loadDom({
    react: hooks.react,
    "../../../components/ui": ui,
    "./products-api": {
      productReviewApi: {
        saveShipping: async (...args) => {
          calls.push(args);
          await new Promise((done) => {
            resolve = done;
          });
        },
      },
    },
  })("features/admin/products/product-shipping.tsx");
  const props = {
    id: "product",
    shipping: { revision: 3, profile: null },
    disabled: false,
    refresh: async () => {
      refreshed++;
    },
  };
  const render = () => hooks.render(() => ProductShippingForm(props));
  render()
    .find((node) => node.type === "Button")
    .props.onClick();
  await flush();
  assert.equal(calls.length, 0);
  for (const field of render().filter((node) => node.type === "Field"))
    field.props.onChange({
      target: { value: field.props.label === "Weight (g)" ? "500" : "10" },
    });
  render()
    .find((node) => node.type === "Select")
    .props.onChange("box");
  render()
    .find((node) => node.type === "input" && node.props.type === "checkbox")
    .props.onChange({ target: { checked: true } });
  const weight = () => render().find(node => node.type === 'Field' && node.props.label === 'Weight (g)');
  weight().props.onChange({ target: { value: '501' } });
  assert.equal(render().find(node => node.type === 'input' && node.props.type === 'checkbox').props.checked, false,
    'A measurement edit requires a fresh verification confirmation');
  weight().props.onChange({ target: { value: '500' } });
  render().find(node => node.type === 'input' && node.props.type === 'checkbox')
    .props.onChange({ target: { checked: true } });
  const button = render().find((node) => node.type === "Button");
  button.props.onClick();
  button.props.onClick();
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], [
    "product",
    {
      weightGrams: 500,
      lengthCm: 10,
      widthCm: 10,
      heightCm: 10,
      expectedRevision: 3,
      packaging: { type: "box", description: "" },
      verify: true,
    },
  ]);
  assert.equal(
    render().find((node) => node.type === "Button").props.disabled,
    true,
  );
  resolve();
  await flush();
  assert.equal(refreshed, 1);
});

test("seller preparation uses existing accept/pack/ready APIs and never selects or books a courier", async () => {
  const calls = [];
  const { PreparationActions } = loadDom({
    "../../../components/confirm-button": { ConfirmButton: "Confirm" },
    "./orders-api": {
      sellerOrderApi: {
        setPreparationStatus: async (...args) => calls.push(args),
        readyForDispatch: async (id) => calls.push([id, "ready"]),
      },
    },
  })("features/seller/orders/preparation-actions.tsx");
  for (const [status, label] of [
    ["placed", "Accept Order"],
    ["preparing", "Mark Packed"],
    ["packed", "Ready for Pickup"],
  ]) {
    const button = PreparationActions({
      order: { id: "own-order", status },
      disabled: false,
      refresh: async () => {},
    });
    assert.equal(button.props.label, label);
    await button.props.onConfirm();
  }
  assert.deepEqual(calls, [
    ["own-order", "preparing"],
    ["own-order", "packed"],
    ["own-order", "ready"],
  ]);
  assert.equal(PreparationActions({ order: { status: "dispatched" } }), null);
  assert.equal(
    PreparationActions({ order: { status: "ready_for_dispatch" } }).type,
    "div",
  );
});

test("seller confirms individual parcel handover, preserves pending parcels and blocks reviewers", async () => {
  const calls = [];
  const { PreparationActions } = loadDom({
    "../../../components/confirm-button": { ConfirmButton: "Confirm" },
    "./orders-api": {
      sellerOrderApi: { dispatch: async (...args) => calls.push(args) },
    },
  })("features/seller/orders/preparation-actions.tsx");
  const props = {
    order: {
      id: "own-order",
      status: "ready_for_dispatch",
      parcels: [
        { id: "own-parcel-one", dispatchedAt: "2026-11-26T06:00:00Z" },
        { id: "own-parcel-two", dispatchedAt: null },
      ],
    },
    disabled: false,
    refresh: async () => {
      throw Error("Refresh offline");
    },
  };
  const tree = PreparationActions(props);
  const button = elements(tree).find((node) => node.type === "Confirm");
  assert.equal(
    elements(tree).filter((node) => node.type === "Confirm").length,
    1,
  );
  assert.match(button.props.label, /Parcel 2/);
  assert.match(button.props.message, /handed to the courier/);
  assert.equal(calls.length, 0);
  await button.props.onConfirm();
  assert.deepEqual(calls, [["own-order", "own-parcel-two"]]);
  for (const patch of [
    { stockIssue: { open: true } },
    { expectedDispatchDate: "2099-01-01T06:00:00Z" },
  ]) {
    assert.equal(
      elements(
        PreparationActions({ ...props, order: { ...props.order, ...patch } }),
      ).find((node) => node.type === "Confirm").props.disabled,
      true,
    );
  }
  assert.equal(
    elements(PreparationActions({ ...props, disabled: true })).find(
      (node) => node.type === "Confirm",
    ).props.disabled,
    true,
  );
  assert.equal(
    PreparationActions({
      ...props,
      order: { ...props.order, reviewerOrder: true },
    }).type,
    "p",
  );
});
