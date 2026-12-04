const test = require("node:test");
const assert = require("node:assert/strict");
const { loadDom } = require("./helpers/load-dom.cjs");

test("Seller Home and Orders use the same authorized, cancellable, bounded-freshness query", async () => {
  let user = { id: "seller-a" },
    active = true;
  const calls = [];
  const load = loadDom({
    "@tanstack/react-query": { useInfiniteQuery: (options) => options },
    "../../auth/auth-provider": { useAuth: () => ({ user }) },
    "../../../lib/hooks/use-page-active": { useScreenActive: () => active },
    "./orders-api": {
      sellerOrderApi: {
        list: async (...args) => {
          calls.push(args);
          return {};
        },
      },
    },
  });
  const { useSellerOrders } = load(
    "features/seller/orders/use-seller-orders.ts",
  );
  const query = useSellerOrders();
  assert.deepEqual(query.queryKey, ["seller-orders", "seller-a", "all"]);
  assert.equal(query.staleTime, 30000);
  assert.equal(query.refetchInterval, 30000);
  const signal = new AbortController().signal;
  await query.queryFn({ pageParam: 2, signal });
  assert.deepEqual(calls, [[2, "all", signal]]);
  assert.equal(query.getNextPageParam({ nextPage: null }), undefined);
  active = false;
  assert.equal(useSellerOrders().enabled, false);
  assert.equal(useSellerOrders().refetchInterval, false);
  active = true;
  user = undefined;
  assert.equal(useSellerOrders().enabled, false);
  user = { id: "seller-b" };
  assert.deepEqual(useSellerOrders("returns").queryKey, [
    "seller-orders",
    "seller-b",
    "returns",
  ]);
});

test("Seller list next steps preserve the existing preparation sequence and terminal states", () => {
  const { preparationStep } = loadDom()(
    "features/seller/orders/preparation-step.ts",
  );
  assert.deepEqual(preparationStep("placed"), {
    label: "Accept Order",
    status: "preparing",
  });
  assert.deepEqual(preparationStep("preparing"), {
    label: "Mark Packed",
    status: "packed",
  });
  assert.deepEqual(preparationStep("packed"), {
    label: "Ready for Pickup",
    status: null,
  });
  for (const status of [
    "ready_for_dispatch",
    "dispatched",
    "delivered",
    "cancelled",
    "return_requested",
    "return_completed",
  ])
    assert.equal(preparationStep(status), null);
});
