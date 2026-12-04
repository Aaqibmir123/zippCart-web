const test = require("node:test");
const assert = require("node:assert/strict");
const { renderToStaticMarkup } = require("react-dom/server");
const React = require("react");
const { loadDom } = require("./helpers/load-dom.cjs");
const load = loadDom();
const elements = (tree) =>
  Array.isArray(tree)
    ? tree.flatMap(elements)
    : tree && typeof tree === "object"
      ? [tree, ...elements(tree.props?.children)]
      : [];
const { initialShipping, buildShipping } = load(
  "features/seller/products/product-shipping-model.ts",
);
const complete = {
  weightGrams: "500",
  lengthCm: "20.25",
  widthCm: "15",
  heightCm: "5",
  codAvailable: false,
  packagingType: "polythene_bag",
  packagingDescription: "",
  measurementSource: "actual",
};

test("new products require all measurements and preserve COD false with numeric units", () => {
  assert.throws(() => buildShipping(initialShipping()));
  assert.deepEqual(buildShipping(complete), {
    shippingMeasurements: {
      weightGrams: 500,
      lengthCm: 20.25,
      widthCm: 15,
      heightCm: 5,
    },
    codAvailable: false,
    packaging: { type: "polythene_bag", description: "" },
    measurementSource: "actual",
  });
  for (const field of ["weightGrams", "lengthCm", "widthCm", "heightCm"]) {
    for (const value of [
      "",
      "0",
      "-1",
      "0x20",
      "1e2",
      "NaN",
      "Infinity",
      "1.001",
      "100001",
    ])
      assert.throws(() => buildShipping({ ...complete, [field]: value }));
  }
});

test("legacy unrelated edits omit metadata; COD edits require a complete profile and carry the shipping revision", () => {
  const legacy = {};
  assert.deepEqual(buildShipping(initialShipping(legacy), legacy), {});
  assert.deepEqual(buildShipping(undefined, legacy), {});
  assert.throws(() =>
    buildShipping({ ...initialShipping(legacy), codAvailable: false }, legacy),
  );
  assert.equal(buildShipping(complete, legacy).expectedShippingRevision, 0);
  const product = {
    codAvailable: false,
    shipping: {
      revision: 7,
      profile: { weightGrams: 500, lengthCm: 20.25, widthCm: 15, heightCm: 5 },
      packaging: { type: "polythene_bag", description: "" },
      source: "actual",
    },
  };
  assert.deepEqual(initialShipping(product), complete);
  assert.deepEqual(buildShipping(complete, product), {});
  assert.equal(
    buildShipping({ ...complete, codAvailable: true }, product)
      .expectedShippingRevision,
    7,
  );
  const large = {
    shipping: {
      revision: 8,
      profile: { ...product.shipping.profile, weightGrams: 200000 },
    },
  };
  assert.deepEqual(buildShipping(initialShipping(large), large), {});
});

test("packaging fields expose units and bounds without COD duplication or seller fee inputs", () => {
  const fields = load(
    "features/seller/products/product-shipping-fields.tsx",
  ).ProductShippingFields;
  let changed;
  const tree = fields({
    value: complete,
    onChange: (value) => {
      changed = value;
    },
    disabled: false,
    legacy: false,
  });
  const html = renderToStaticMarkup(tree);
  assert.equal((html.match(/type="number"/g) || []).length, 4);
  assert.match(html, /Packed weight \(g\)/);
  for (const dimension of ["length", "width", "height"])
    assert.match(
      html,
      new RegExp(`${dimension[0].toUpperCase()}${dimension.slice(1)} \\(cm\\)`),
    );
  assert.match(html, /max="100000"/);
  assert.match(html, /max="300"/);
  assert.doesNotMatch(
    html,
    /COD Available|Cash on delivery|Destination PIN|Check delivery charges/,
  );
  assert.doesNotMatch(html, /label[^>]*>[^<]*(?:commission|fee|price)/i);
  const disabled = renderToStaticMarkup(
    React.createElement(fields, {
      value: initialShipping(),
      onChange() {},
      disabled: true,
      legacy: true,
    }),
  );
  assert.match(disabled, /disabled/);
  assert.match(disabled, /Existing measurements can stay empty/);
});

test("category suggestions never invent numeric measurements or prevent manual packaging overrides", () => {
  const { packagingSuggestion } = load("lib/contracts/logistics.ts");
  for (const name of ["Shoes", "Footwear", "Sneakers"])
    assert.equal(packagingSuggestion(["Fashion", name]).type, "box");
  for (const name of [
    "Shirts",
    "Jeans",
    "Pants",
    "Tops",
    "Bottoms",
    "Ladies suits",
    "Clothing",
  ])
    assert.equal(packagingSuggestion(["Fashion", name]).type, "polythene_bag");
  assert.equal(packagingSuggestion(["Electronics"]), null);
  assert.equal(
    packagingSuggestion(["Fashion"]),
    null,
    "Fashion includes footwear and cannot imply a clothing bag",
  );
  const empty = initialShipping();
  for (const key of ["weightGrams", "lengthCm", "widthCm", "heightCm"])
    assert.equal(empty[key], "");
  const shoe = packagingSuggestion(["Shoes"]);
  const automatic = buildShipping(
    { ...complete, packagingType: "" },
    undefined,
    shoe,
  );
  assert.equal(automatic.packaging.type, "box");
  const manual = buildShipping(complete, undefined, shoe);
  assert.equal(
    manual.packaging.type,
    "polythene_bag",
    "Shoes can use a bag when actually packed that way",
  );
  assert.deepEqual(manual.shippingMeasurements, automatic.shippingMeasurements);
  assert.throws(() =>
    buildShipping({
      ...complete,
      packagingType: "custom",
      packagingDescription: "",
    }),
  );
  assert.equal(
    buildShipping({
      ...complete,
      packagingType: "custom",
      packagingDescription: "Protective sleeve",
    }).packaging.description,
    "Protective sleeve",
  );
  assert.equal(
    buildShipping({ ...complete, measurementSource: "suggested" })
      .measurementSource,
    "suggested",
  );
});

test("saved actual measurements survive unrelated edits; packaging changes preserve numbers and require saving", () => {
  const product = {
    codAvailable: false,
    shipping: {
      revision: 4,
      verified: true,
      usable: true,
      source: "actual",
      packaging: { type: "polythene_bag", description: "" },
      profile: { weightGrams: 500, lengthCm: 20.25, widthCm: 15, heightCm: 5 },
    },
  };
  const initial = initialShipping(product);
  assert.deepEqual(
    buildShipping(initial, product, { type: "box", label: "Shoe box" }),
    {},
  );
  const { ProductShippingFields } = load(
    "features/seller/products/product-shipping-fields.tsx",
  );
  const elements = (tree) =>
    Array.isArray(tree)
      ? tree.flatMap(elements)
      : tree && typeof tree === "object"
        ? [tree, ...elements(tree.props?.children)]
        : [];
  let changed;
  const tree = ProductShippingFields({
    value: initial,
    shipping: product.shipping,
    legacy: false,
    disabled: false,
    onChange: (value) => {
      changed = value;
    },
    suggestion: { type: "box", label: "Shoe box" },
  });
  assert.ok(renderToStaticMarkup(tree).includes("Ready for shipping"));
  elements(tree)
    .find((node) => node.props?.type === "radio" && node.props?.value === "box")
    .props.onChange();
  for (const field of ["weightGrams", "lengthCm", "widthCm", "heightCm"])
    assert.equal(changed[field], initial[field]);
  const input = buildShipping(changed, product);
  assert.equal(input.expectedShippingRevision, 4);
  assert.equal(input.packaging.type, "box");
  const html = renderToStaticMarkup(
    React.createElement(ProductShippingFields, {
      value: changed,
      shipping: product.shipping,
      legacy: false,
      disabled: false,
      onChange() {},
    }),
  );
  assert.ok(html.includes("Save actual measurements"));
});

test("weight preview uses exact volumetric kg, does not round to courier slabs and leaves unavailable values empty", () => {
  const { shippingWeightPreview } = load("lib/contracts/logistics.ts");
  assert.deepEqual(shippingWeightPreview({}), {
    actualKg: null,
    volumetricKg: null,
    chargeableKg: null,
  });
  assert.deepEqual(
    shippingWeightPreview({
      weightGrams: 800,
      lengthCm: 30,
      widthCm: 20,
      heightCm: 15,
    }),
    { actualKg: 0.8, volumetricKg: 1.8, chargeableKg: 1.8 },
  );
  assert.deepEqual(
    shippingWeightPreview({
      weightGrams: 1801,
      lengthCm: 1.06,
      widthCm: 20,
      heightCm: 15,
    }),
    { actualKg: 1.801, volumetricKg: 0.0636, chargeableKg: 1.801 },
  );
  assert.equal(shippingWeightPreview({ weightGrams: 500 }).chargeableKg, null);
});

test("empty fields have placeholders, invalid values stay out of the summary and estimates have a compact label", () => {
  const { ProductShippingFields } = load(
    "features/seller/products/product-shipping-fields.tsx",
  );
  const html = renderToStaticMarkup(
    React.createElement(ProductShippingFields, {
      value: initialShipping(),
      onChange() {},
      disabled: false,
      legacy: false,
    }),
  );
  assert.match(html, /Measurements needed/);
  assert.match(html, /placeholder="Weight including packaging"/);
  assert.doesNotMatch(html, /value="1"/);
  const invalid = ProductShippingFields({
    value: { ...complete, lengthCm: "-2", measurementSource: "suggested" },
    onChange() {},
    disabled: false,
    legacy: false,
  });
  assert.match(renderToStaticMarkup(invalid), /Estimated/);
  assert.match(
    renderToStaticMarkup(invalid),
    /aria-describedby="product-shipping-lengthCm-error"/,
  );
  assert.match(
    renderToStaticMarkup(invalid),
    /id="product-shipping-lengthCm-error"/,
  );
  assert.match(
    elements(invalid).find((node) => node.props?.label === "Length (cm)").props
      .error,
    /300 cm/,
  );
  const { shippingDraftReady } = load(
    "features/seller/products/product-shipping-model.ts",
  );
  assert.equal(shippingDraftReady(complete, { usable: false }), false);
});

test("delivery results require verified currency/units, matching mode and revision, fresh expiry and consistent integer paise", () => {
  const { validDeliveryEstimate } = loadDom()(
    "components/product-delivery-checker.tsx",
  );
  const result = {
    currency: "INR",
    amountUnit: "paise",
    paymentMode: "prepaid",
    shippingRevision: 2,
    expiresAt: new Date(Date.now() + 60000).toISOString(),
    rates: [
      {
        id: "rate",
        courier: "Synthetic",
        shippingMode: "surface",
        shippingPaise: 10555,
        codFeePaise: 0,
        deliveryPaise: 10555,
      },
    ],
  };
  assert.equal(validDeliveryEstimate(result, "prepaid", 2), true);
  for (const patch of [
    { currency: "USD" },
    { amountUnit: "rupees" },
    { paymentMode: "cod" },
    { shippingRevision: 3 },
    { expiresAt: new Date(0).toISOString() },
    { rates: [] },
    {
      rates: [{ ...result.rates[0], codFeePaise: 4000, deliveryPaise: 14555 }],
    },
    { rates: [{ ...result.rates[0], shippingPaise: 105.55 }] },
  ])
    assert.equal(
      validDeliveryEstimate({ ...result, ...patch }, "prepaid", 2),
      false,
    );
});

test("Admin preview explains exact readiness blockers and does not fetch rates while disabled", () => {
  let queries = [];
  const availability = {
    enabled: false,
    reason: "disabled",
    blockers: [
      "admin_preview_disabled",
      "currency_unverified",
      "amount_unit_unverified",
      "order_value_unverified",
      "rate_call_safety_unverified",
    ],
  };
  const { ProductDeliveryChecker } = loadDom({
    "@tanstack/react-query": {
      useQuery: (options) => {
        queries.push(options);
        return options.queryKey[0].endsWith("shipping-availability")
          ? { data: availability, isPending: false }
          : {
              isFetching: false,
              refetch: () => assert.fail("No rate request"),
            };
      },
    },
    "../features/auth/auth-provider": {
      useAuth: () => ({ user: { id: "admin" } }),
    },
    "./product-api": { productApi: {} },
  })("components/product-delivery-checker.tsx");
  const render = (audience) =>
    renderToStaticMarkup(
      React.createElement(ProductDeliveryChecker, {
        api: {},
        productId: "product",
        revision: 1,
        canCheck: true,
        disabled: false,
        audience,
      }),
    );
  const admin = render("admin");
  assert.match(admin, /Admin preview has a separate release lock/);
  assert.match(admin, /currency configuration needs correction/);
  assert.match(admin, /amount-unit configuration needs correction/);
  assert.match(
    admin,
    /orderValue configuration must use merchandise-only INR rupees/,
  );
  assert.match(
    admin,
    /confirmed read-only Rates contract is not configured correctly/,
  );
  assert.doesNotMatch(
    admin,
    /not enabled yet|quote validity|rate_call_safety_unverified/i,
  );
  assert.match(admin, /<button[^>]*disabled/);
  assert.equal(queries[1].enabled, false, "Rates require an explicit action");
  assert.equal(queries[1].retry, false);
  const seller = render("seller");
  assert.match(seller, /Shipping rates are not enabled yet/);
  assert.doesNotMatch(seller, /Admin preview has|orderValue/);
});

test("Admin comparisons separate customer and courier COD fees and disclose the request basis", () => {
  const response = {
    currency: "INR",
    amountUnit: "paise",
    paymentMode: "cod",
    shippingRevision: 1,
    expiresAt: new Date(Date.now() + 60000).toISOString(),
    requestBasis: { orderValueRupees: 599, orderValueContractVerified: true },
    rates: [
      {
        id: "ekart",
        courier: "Ekart",
        shippingMode: "surface",
        shippingPaise: 13500,
        codFeePaise: 4000,
        providerCodFeePaise: 3000,
        deliveryPaise: 17500,
      },
    ],
  };
  const { ProductDeliveryChecker, validDeliveryEstimate } = loadDom({
    "@tanstack/react-query": {
      useQuery: (options) =>
        options.queryKey[0].endsWith("shipping-availability")
          ? {
              data: {
                enabled: true,
                reason: "ready",
                notices: [
                  "merchandise_comparison_input",
                  "limited_side_effect_evidence",
                ],
              },
              isPending: false,
            }
          : { data: response, isFetching: false },
    },
    "../features/auth/auth-provider": {
      useAuth: () => ({ user: { id: "admin" } }),
    },
    "./product-api": { productApi: {} },
  })("components/product-delivery-checker.tsx");
  assert.equal(validDeliveryEstimate(response, "cod", 1, true), true);
  for (const value of [undefined, -1, 30.5])
    assert.equal(
      validDeliveryEstimate(
        {
          ...response,
          rates: [{ ...response.rates[0], providerCodFeePaise: value }],
        },
        "cod",
        1,
        true,
      ),
      false,
    );
  const html = renderToStaticMarkup(
    React.createElement(ProductDeliveryChecker, {
      api: {},
      productId: "product",
      revision: 1,
      canCheck: true,
      disabled: false,
      audience: "admin",
    }),
  );
  assert.match(html, /Customer COD/);
  assert.match(html, /Rehbar COD cost/);
  for (const amount of ["135.00", "40.00", "30.00", "175.00", "599.00"])
    assert.ok(html.includes(amount));
  assert.match(html, /excluding shipping and COD/);
  assert.match(html, /Rate checks are free and read-only/);
  assert.doesNotMatch(html, /not confirmed|could not be independently checked/);
  assert.match(html, /merchandise only/);
});
