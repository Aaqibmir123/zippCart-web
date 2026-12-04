const test = require("node:test");
const assert = require("node:assert/strict");
const { renderToStaticMarkup } = require("react-dom/server");
const React = require("react");
const { loadDom } = require("./helpers/load-dom.cjs");

function fixture({
  reviewer = false,
  roles = ["admin"],
  isFetching = false,
  revision = 2,
} = {}) {
  const writes = [],
    mutations = [],
    invalidations = [];
  let queryOptions, mutationOptions;
  const result = {
    isPending: false,
    isSuccess: false,
    error: null,
    reset() {},
    mutate: (value) => mutations.push(value),
  };
  const load = loadDom({
    react: { useState: (value) => [value, () => {}] },
    "../../auth/auth-provider": {
      useAuth: () => ({ user: { id: "admin-a", roles, reviewer } }),
    },
    "../../../lib/api/client": {
      apiRequest: async (path, options) => {
        writes.push({ path, ...options });
        return {};
      },
    },
    "@tanstack/react-query": {
      useQuery: (options) => {
        queryOptions = options;
        return {
          data: {
            settings: {
              markupPaise: 2000,
              revision,
              customerMarkupEnabled: false,
            },
          },
          isPending: false,
          error: null,
          isError: false,
          isFetching,
          refetch() {},
        };
      },
      useMutation: (options) => {
        mutationOptions = options;
        return result;
      },
      useQueryClient: () => ({
        setQueryData() {},
        invalidateQueries: async (options) => invalidations.push(options),
      }),
    },
  });
  const Component = load(
    "features/admin/pricing/pricing-settings.tsx",
  ).PricingSettings;
  return {
    tree: Component(),
    writes,
    mutations,
    invalidations,
    query: () => queryOptions,
    mutation: () => mutationOptions,
    result,
  };
}

function nodes(node) {
  if (Array.isArray(node)) return node.flatMap(nodes);
  return node && typeof node === "object"
    ? [node, ...nodes(node.props?.children)]
    : [];
}

test("admin pricing offers ₹20/₹30 and clearly keeps customer activation disabled", async () => {
  const f = fixture();
  const html = renderToStaticMarkup(f.tree);
  assert.match(html, /₹20/);
  assert.match(html, /₹30/);
  assert.match(html, /Customer markup is disabled/);
  assert.equal(nodes(f.tree).filter((node) => node.type === "input").length, 2);
  const form = nodes(f.tree).find((node) => node.type === "form");
  form.props.onSubmit({ preventDefault() {} });
  assert.deepEqual(f.mutations, [{ markupPaise: 2000, expectedRevision: 2 }]);
  await f.mutation().mutationFn(f.mutations[0]);
  assert.deepEqual(f.writes, [
    {
      path: "/admin/settings/pricing",
      method: "PATCH",
      body: { markupPaise: 2000, expectedRevision: 2 },
    },
  ]);
  assert.equal("enabled" in f.writes[0].body, false);
  await f
    .mutation()
    .onSuccess({ settings: { markupPaise: 3000, revision: 3 } });
  assert.deepEqual(f.invalidations, [{ queryKey: ["pricing-settings"] }]);
});

test("seller/reviewer sessions cannot load or show pricing controls; pending or stale settings cannot submit", () => {
  for (const options of [{ roles: ["seller"] }, { reviewer: true }]) {
    const f = fixture(options);
    assert.equal(f.tree, null);
    assert.equal(f.query().enabled, false);
    assert.deepEqual(f.mutations, []);
  }
  const stale = fixture({ isFetching: true });
  nodes(stale.tree)
    .find((node) => node.type === "form")
    .props.onSubmit({ preventDefault() {} });
  assert.deepEqual(stale.mutations, []);
  const pending = fixture();
  pending.result.isPending = true;
  nodes(pending.tree)
    .find((node) => node.type === "form")
    .props.onSubmit({ preventDefault() {} });
  assert.deepEqual(pending.mutations, []);
});

test("admin order accounting distinguishes markup, seller net, customer shipping and refund components", () => {
  const { OrderAccounting } = loadDom({
    "./packed-measurements": { PackedMeasurements: () => null },
  })("features/admin/shipping/order-accounting.tsx");
  const accounting = {
    sellerSubtotalPaise: 50000,
    markupSubtotalPaise: 2000,
    shippingPaise: 10555,
    codFeePaise: 4000,
    customerTotalPaise: 66555,
    actualShippingCostPaise: null,
    actualCodCostPaise: null,
    reconciliationRequired: true,
    quotedShipping: {
      policyRevision: "offline-only",
      expiresAt: "2026-11-25T12:00:00Z",
      rateTerms: { shippingGstInclusive: true },
      parcels: [
        {
          id: "parcel-a",
          storeId: "seller-a",
          courier: "Synthetic Courier",
          rateId: "synthetic-rate",
          measurements: {
            weightGrams: 1000,
            lengthCm: 30,
            widthCm: 20,
            heightCm: 15,
          },
          chargeableKg: 1.8,
          shippingPaise: 10555,
          codFeePaise: 4000,
          providerCodFeePaise: 4000,
          codCollectPaise: 66555,
        },
      ],
    },
    sellers: [
      {
        storeId: "seller-a",
        sellerSubtotalPaise: 50000,
        markupSubtotalPaise: 2000,
        commissionPaise: 6000,
        sellerPayoutPaise: 44000,
        shipping: {
          customerShippingPaise: 10555,
          customerCodFeePaise: 4000,
          quotedProviderCodFeePaise: 4000,
          originalCodCollectPaise: 66555,
        },
      },
    ],
    refunds: [
      {
        caseId: "case-a",
        status: "refund_completed",
        sellerRefundPaise: 50000,
        markupRefundPaise: 2000,
        shippingRefundPaise: 0,
        customerRefundPaise: 52000,
      },
    ],
  };
  const html = renderToStaticMarkup(
    React.createElement(OrderAccounting, {
      order: {
        accounting,
        sellers: [
          {
            storeId: "seller-a",
            storeName: "Seller A",
            items: [{ productId: "product-a", name: "Saved product" }],
          },
        ],
      },
    }),
  );
  for (const label of [
    "Seller A",
    "ZippCart product markup",
    "Customer delivery charge",
    "Not recorded",
    "Original 12% commission",
    "Original seller net",
    "Markup component",
    "Payment requires reconciliation",
    "Book each parcel manually",
    "Synthetic Courier",
    "Chargeable weight",
    "Original COD allocation",
    "Quoted courier COD deduction",
    "Quoted shipping includes GST; no GST is added again",
    "Customer COD recovery",
  ])
    assert.ok(html.includes(label), label);
  const { money } = loadDom()("lib/format.ts");
  for (const paise of [66555, 10555, 4000, 6000, 44000, 52000])
    assert.ok(
      html.includes(money(paise / 100)),
      `Missing saved accounting amount ${paise}`,
    );
  assert.equal(OrderAccounting({ order: { accounting: null } }), null);
});

test("packing Admin controls start unconfigured, submit a revision and never expose activation", async () => {
  let options;
  const mutations = [],
    calls = [];
  const mocks = {
    react: { useState: (value) => [value, () => {}] },
    "../../auth/auth-provider": {
      useAuth: () => ({ user: { id: "admin", roles: ["admin"] } }),
    },
    "../../../lib/api/client": {
      apiRequest: async (...args) => {
        calls.push(args);
        return {};
      },
    },
    "@tanstack/react-query": {
      useQuery: () => ({
        data: { packing: { revision: 0, settings: null } },
        isPending: false,
      }),
      useQueryClient: () => ({ setQueryData() {} }),
      useMutation: (value) => {
        options = value;
        return { mutate: (input) => mutations.push(input), reset() {} };
      },
    },
  };
  const { PackingSettings } = loadDom(mocks)(
    "features/admin/shipping/packing-settings.tsx",
  );
  const element = PackingSettings(),
    html = renderToStaticMarkup(element);
  assert.ok(html.includes("Outer packaging allowance"));
  assert.ok(html.includes("Approved compatibility groups"));
  assert.ok(html.includes("Live courier pricing stays disabled"));
  assert.ok(!html.includes("Enable live"));
  const form = element.props.children.find((child) => child?.type === "form");
  form.props.onSubmit({ preventDefault() {} });
  assert.equal(mutations[0].expectedRevision, 0);
  assert.equal(
    Number.isNaN(mutations[0].settings.packagingAllowanceGrams),
    true,
    "No invented packing allowance",
  );
  await options.mutationFn({
    expectedRevision: 2,
    settings: { synthetic: true },
  });
  assert.equal(calls[0][0], "/admin/settings/packing");
  assert.equal(calls[0][1].method, "PATCH");
});

test("actual packed measurement form records separate costs and revision without posting a customer total", async () => {
  let mutation;
  const calls = [];
  const { PackedMeasurements } = loadDom({
    react: { useState: (value) => [value, () => {}] },
    "../../auth/auth-provider": {
      useAuth: () => ({ user: { roles: ["admin"], id: "admin" } }),
    },
    "../../../lib/api/client": {
      apiRequest: async (...args) => {
        calls.push(args);
        return {};
      },
    },
    "@tanstack/react-query": {
      useQuery: () => ({
        data: {
          parcels: [
            {
              id: "parcel",
              storeId: "store",
              estimated: true,
              estimate: {
                weightGrams: 1100,
                lengthCm: 20,
                widthCm: 15,
                heightCm: 10,
              },
              actual: {
                revision: 3,
                measurements: {
                  weightGrams: 1200,
                  lengthCm: 21,
                  widthCm: 15,
                  heightCm: 11,
                },
                actualShippingCostPaise: 12050,
                actualCodCostPaise: 4000,
              },
              variance: {
                weightGrams: 100,
                chargeableKg: 0.1,
                shippingCostPaise: 2000,
                codCostPaise: 0,
              },
            },
          ],
        },
        isPending: false,
      }),
      useQueryClient: () => ({ invalidateQueries: async () => {} }),
      useMutation: (value) => {
        mutation = value;
        return { mutate() {} };
      },
    },
  })("features/admin/shipping/packed-measurements.tsx");
  const html = renderToStaticMarkup(
    React.createElement(PackedMeasurements, { orderId: "order" }),
  );
  assert.ok(html.includes("Combined estimate"));
  assert.ok(html.includes("does not change the customer charge"));
  assert.ok(html.includes("Difference from original"));
  await mutation.mutationFn();
  const body = calls[0][1].body;
  assert.equal(body.expectedRevision, 3);
  assert.equal(body.actualShippingCostPaise, 12050);
  assert.equal(body.actualCodCostPaise, 4000);
  assert.equal(body.total, undefined);
});

test("Admin COD statement form retains separate actual deductions and displays reconciliation without settling an order", async () => {
  let mutation;
  const calls = [];
  const codRemittance = {
    collectedPaise: 60000,
    remittedPaise: 44000,
    otherDeductionsPaise: 11000,
    reference: "offline-statement",
  };
  const { PackedMeasurements } = loadDom({
    "../../auth/auth-provider": {
      useAuth: () => ({ user: { roles: ["admin"], id: "admin" } }),
    },
    "../../../lib/api/client": {
      apiRequest: async (...args) => {
        calls.push(args);
        return {};
      },
    },
    "@tanstack/react-query": {
      useQuery: () => ({
        data: {
          parcels: [
            {
              id: "parcel",
              storeId: "store",
              estimated: true,
              estimate: {
                weightGrams: 1100,
                lengthCm: 20,
                widthCm: 15,
                heightCm: 10,
              },
              actual: {
                revision: 4,
                measurements: {
                  weightGrams: 1200,
                  lengthCm: 21,
                  widthCm: 15,
                  heightCm: 11,
                },
                actualShippingCostPaise: 11000,
                actualCodCostPaise: 4500,
                codRemittance,
              },
              variance: null,
              reconciliation: {
                quotedProviderCodFeePaise: 4000,
                customerCodRecoveryGapPaise: -4500,
                cod: {
                  originalCollectPaise: 60000,
                  expectedRemittancePaise: 44500,
                  collectionVariancePaise: 0,
                  remittanceVariancePaise: -500,
                },
              },
            },
          ],
        },
        isPending: false,
      }),
      useQueryClient: () => ({ invalidateQueries: async () => {} }),
      useMutation: (value) => {
        mutation = value;
        return { mutate() {} };
      },
    },
  })("features/admin/shipping/packed-measurements.tsx");
  const html = renderToStaticMarkup(
    React.createElement(PackedMeasurements, { orderId: "order" }),
  );
  for (const label of [
    "Record COD remittance",
    "Other statement deductions",
    "Statement reference",
    "Expected after recorded deductions",
    "remittance difference",
    "does not settle the order or seller balance",
  ])
    assert.ok(html.includes(label), label);
  await mutation.mutationFn();
  const body = calls[0][1].body;
  assert.deepEqual(body.codRemittance, codRemittance);
  assert.equal(body.actualCodCostPaise, 4500);
  assert.equal(body.expectedRevision, 4);
  assert.equal(body.total, undefined);
  assert.equal(body.paymentStatus, undefined);
  assert.equal(body.sellerPayoutPaise, undefined);
});
