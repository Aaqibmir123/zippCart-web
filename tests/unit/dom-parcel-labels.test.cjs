const test = require("node:test");
const assert = require("node:assert/strict");
const { loadDom } = require("./helpers/load-dom.cjs");
const elements = (tree) =>
  Array.isArray(tree)
    ? tree.flatMap(elements)
    : tree && typeof tree === "object"
      ? [tree, ...elements(tree.props?.children)]
      : [];
const flush = () => new Promise((resolve) => setImmediate(resolve));
function fixture({ admin = false, available = false, awb = null } = {}) {
  let values = [],
    cursor = 0;
  const calls = [],
    cleanups = [];
  let transport = async () => ({});
  const react = {
    useState(initial) {
      const key = cursor++;
      if (!(key in values)) values[key] = initial;
      return [
        values[key],
        (value) => {
          values[key] = value;
        },
      ];
    },
    useRef(initial) {
      return (values[cursor++] ??= { current: initial });
    },
    useEffect(fn) {
      cleanups.push(fn());
    },
  };
  let options;
  const data = {
    officialLabelsAvailable: available,
    parcels: [
      { id: "pcl_example", awb, items: [{ name: "Shoes", quantity: 2 }] },
    ],
  };
  const { ParcelLabels } = loadDom({
    react,
    "@tanstack/react-query": {
      useQuery(value) {
        options = value;
        return { data, refetch: async () => {} };
      },
    },
    "../../lib/api/client": {
      apiRequest: (...args) => {
        calls.push(args);
        return transport(...args);
      },
    },
    "../auth/auth-provider": { useAuth: () => ({ user: { id: "actor" } }) },
    "../../lib/hooks/use-page-active": { useScreenActive: () => true },
    "../../components/ui": {
      Button: "Button",
      Card: "Card",
      Field: "Field",
      Notice: "Notice",
      QueryState: "QueryState",
    },
  })("features/shipping/parcel-labels.tsx");
  const render = (fn) => {
    cursor = 0;
    return elements(fn ? fn() : ParcelLabels({ orderId: "order", admin }));
  };
  return {
    render,
    calls,
    data,
    cleanups,
    options: () => options,
    reset: () => {
      values = [];
    },
    transport: (fn) => {
      transport = fn;
    },
  };
}

test("seller labels remain read-only, disabled official PDFs are explained, and queries are scoped and cancellable", async () => {
  const f = fixture({ awb: "MANUAL-AWB" });
  const tree = f.render();
  assert.equal(
    tree.find((node) => node.type === "Button").props.disabled,
    true,
  );
  assert.equal(
    tree.some((node) => node.type?.name === "AssignAwb"),
    false,
  );
  assert.ok(
    tree.some(
      (node) =>
        node.type === "Notice" && /not available/.test(node.props.children),
    ),
  );
  assert.deepEqual(f.options().queryKey, [
    "parcel-labels",
    "actor",
    false,
    "order",
  ]);
  const controller = new AbortController();
  await f.options().queryFn({ signal: controller.signal });
  assert.equal(f.calls[0][0], "/seller/orders/order/parcels/labels");
  assert.equal(f.calls[0][1].signal, controller.signal);
  assert.equal(f.options().retry, false);
});

test("admin must confirm manual booking and enter a strict AWB; duplicate clicks send one immutable association", async () => {
  const f = fixture({ admin: true });
  const component = f.render().find((node) => node.type?.name === "AssignAwb");
  f.reset();
  const render = () => f.render(() => component.type(component.props));
  assert.equal(
    render().find((node) => node.type === "Button").props.disabled,
    true,
  );
  render()
    .find(
      (node) =>
        node.type === "Field" && node.props.label === "Manually booked AWB",
    )
    .props.onChange({ target: { value: "../bad" } });
  render()
    .find((node) => node.type === "input")
    .props.onChange({ target: { checked: true } });
  assert.equal(
    render().find((node) => node.type === "Button").props.disabled,
    true,
  );
  render()
    .find(
      (node) =>
        node.type === "Field" && node.props.label === "Manually booked AWB",
    )
    .props.onChange({ target: { value: "VALID-AWB_1" } });
  assert.equal(
    render().find((node) => node.type === "Button").props.disabled,
    true,
  );
  render()
    .find(
      (node) =>
        node.type === "Field" &&
        node.props.label === "Actual booked courier name",
    )
    .props.onChange({ target: { value: "Booked Courier" } });
  let finish;
  f.transport(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const save = render().find((node) => node.type === "Button");
  save.props.onClick();
  save.props.onClick();
  assert.equal(f.calls.length, 1);
  assert.deepEqual(f.calls[0], [
    "/admin/shipping/order/parcels/pcl_example/awb",
    {
      body: {
        awb: "VALID-AWB_1",
        courierName: "Booked Courier",
        confirmManualBooking: true,
      },
    },
  ]);
  finish({});
  await flush();
});

test("official label opening uses authenticated PDF transport; errors close the window without a replacement document", async (t) => {
  const f = fixture({ awb: "MANUAL-AWB", available: true });
  let closed = 0;
  const popup = {
    opener: "unsafe",
    close() {
      closed++;
    },
    location: {
      replace() {
        assert.fail("No fake label");
      },
    },
  };
  const previous = global.window;
  global.window = { open: () => popup };
  t.after(() => {
    global.window = previous;
  });
  f.transport(async () => {
    throw new Error("Official label unavailable");
  });
  f.render()
    .find((node) => node.type === "Button")
    .props.onClick();
  await flush();
  assert.equal(popup.opener, null);
  assert.equal(closed, 1);
  assert.equal(
    f.calls[0][0],
    "/seller/orders/order/parcels/pcl_example/official-label",
  );
  assert.equal(f.calls[0][1].responseType, "pdf");
  assert.ok(
    f.render().some((node) => node.type === "Notice" && node.props.error),
  );
});

test("the shared PDF reader accepts only bounded official PDF bytes, not JSON, HTML or URLs", async () => {
  const { readPdf } = loadDom()("lib/api/pdf-response.ts");
  const response = (value) =>
    new Response(value, { headers: { "Content-Type": "application/pdf" } });
  assert.equal(
    await (await readPdf(response("%PDF-synthetic-offline"))).text(),
    "%PDF-synthetic-offline",
  );
  for (const value of [
    "<html>not a label</html>",
    "https://external/label",
    "",
  ])
    await assert.rejects(readPdf(response(value)));
  await assert.rejects(
    readPdf(Response.json({ url: "https://external/label" })),
  );
  await assert.rejects(readPdf(response(Buffer.alloc(5 * 1024 * 1024 + 1))));
});
