const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { loadDom } = require("./helpers/load-dom.cjs");

function setup(advance, refresh = async () => {}) {
  const states = [];
  const load = loadDom({
    react: {
      ...React,
      useState: (value) => [value, (next) => states.push(next)],
      useRef: (value) => ({ current: value }),
    },
    "../../../components/confirm-button": { ConfirmButton: "confirm-action" },
    "../../../components/ui": { Notice: "notice" },
    "./shipping-api": { adminShippingApi: { advance } },
  });
  const { DeliveryActions } = load(
    "features/admin/shipping/delivery-actions.tsx",
  );
  return {
    states,
    render: (status = "dispatched", disabled = false) =>
      DeliveryActions({
        id: "order",
        storeId: "store",
        storeName: "Dress Shop",
        status,
        disabled,
        refresh,
      }),
  };
}
const actions = (tree) => tree.props.children.find(child => child?.props?.className === 'flex flex-wrap gap-3').props.children.filter(Boolean);

test("delivery controls wait for confirmation, target one store, and coalesce concurrent clicks", async () => {
  let finish;
  const calls = [];
  const h = setup((...args) => {
    calls.push(args);
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  const buttons = actions(h.render());
  assert.equal(calls.length, 0);
  assert.equal(buttons[1].props.title, "Confirm shipment delivered");
  assert.match(
    buttons[1].props.message,
    /earlier order retains its 24-hour window/,
  );
  const pending = buttons[1].props.onConfirm();
  await buttons[0].props.onConfirm();
  assert.deepEqual(calls, [["order", "store", "delivered"]]);
  finish();
  await pending;
  assert.ok(h.states.includes(true));
});

test("unshipped and completed parcels have no delivery controls; stale views disable actions", () => {
  const h = setup(() => assert.fail("No write"));
  for (const status of [
    "placed",
    "preparing",
    "packed",
    "ready_for_dispatch",
    "delivered",
    "cancelled",
  ])
    assert.equal(h.render(status), null);
  assert.ok(
    actions(h.render("out_for_delivery", true)).every(
      (button) => button.props.disabled,
    ),
  );
  assert.equal(actions(h.render("out_for_delivery")).length, 1);
});

test("API failures reach the dialog; refresh failures do not misreport a saved update", async () => {
  const failed = setup(async () => {
    throw Error("Shipment changed");
  });
  await assert.rejects(
    actions(failed.render())[1].props.onConfirm(),
    /Shipment changed/,
  );
  const saved = setup(
    async () => {},
    async () => {
      throw Error("Refresh failed");
    },
  );
  await actions(saved.render())[1].props.onConfirm();
});

test("shipping badges consistently distinguish delivery, transit and preparation", () => {
  const { ShippingStatus } = loadDom()(
    "features/admin/shipping/shipping-status.tsx",
  );
  for (const status of [
    "delivered",
    "out_for_delivery",
    "dispatched",
    "ready_for_dispatch",
  ])
    assert.match(
      renderToStaticMarkup(React.createElement(ShippingStatus, { status })),
      new RegExp(status.replaceAll("_", " ")),
    );
});

test('new policy requires a physical timestamp and sends the exact selected parcel', async () => {
  const { hookHarness } = require('../../../frontend/tests/helpers/hook-harness.cjs');
  const hooks = hookHarness(), calls = [];
  const { DeliveryActions } = loadDom({
    react: hooks.react,
    '../../../components/ui': { Notice: 'notice', Field: 'field' },
    '../../../components/confirm-button': { ConfirmButton: 'confirm-action' },
    './shipping-api': { adminShippingApi: { advance: async (...args) => calls.push(args) } },
  })('features/admin/shipping/delivery-actions.tsx');
  const render = () => hooks.render(() => DeliveryActions({ id: 'order', storeId: 'seller',
    storeName: 'Store', status: 'dispatched', parcelId: 'parcel-one', disabled: false, refresh: async () => {} }));
  let tree = render();
  assert.equal(actions(tree)[1].props.disabled, true);
  const physicalAt = '2026-09-20T14:30';
  tree.props.children.find(child => child?.type === 'field').props.onChange({ target: { value: physicalAt } });
  tree = render();
  assert.equal(actions(tree)[1].props.disabled, false);
  assert.match(actions(tree)[1].props.message, /5-day return window/);
  await actions(tree)[1].props.onConfirm();
  assert.deepEqual(calls, [['order', 'seller', 'delivered', 'parcel-one', new Date(physicalAt).toISOString()]]);
});
