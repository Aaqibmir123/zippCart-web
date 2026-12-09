const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { loadDom } = require("./helpers/load-dom.cjs");
const load = loadDom({
  "./product-form.module.css": {
    __esModule: true,
    default: new Proxy({}, { get: (_, key) => key }),
  },
  "next/link": {
    __esModule: true,
    default: ({ children, prefetch, ...props }) =>
      React.createElement("a", props, children),
  },
  "../../auth/auth-provider": {
    useAuth: () => ({ user: { id: "offline-owner" } }),
  },
  "./placement-fields": { PlacementFields: () => null },
  "../../../components/photo-picker": {
    PhotoPicker: () => React.createElement("span", null, "Upload photos"),
  },
  "./use-product-editor": { useProductEditor: () => state },
});
const model = load("features/seller/products/product-model.ts");
const { initialShipping } = load(
  "features/seller/products/product-shipping-model.ts",
);
const product = {
  id: "existing",
  name: "Saved shirt",
  category: "Fashion",
  description: "Existing description",
  brand: "Brand",
  sku: "EXISTING",
  sizes: [],
  colors: [],
  images: ["photo-a", "photo-b"],
  stock: 4,
  price: 500,
  mrp: 1000,
  active: true,
  inventoryRevision: 4,
  submissionVersion: 2,
};
let state;
function editor(source) {
  return {
    fields: model.initialFields(source),
    shipping: initialShipping(source),
    fieldErrors: {},
    images: source?.images ?? [],
    colors: source?.colors ?? [],
    sizes: source?.sizes ?? [],
    quantities: {},
    sizeMode: "none",
    active: true,
    photoCount: source?.images?.length ?? 0,
    setFields() {},
    setShipping() {},
    setActive() {},
    setColors() {},
    setImages() {},
    setMainImage() {},
    placementPreview: "Needs classification",
    busy: false,
    error: "",
    progress: "",
  };
}

test("shared Add/Edit form shows each section once and keeps courier and pickup configuration out", () => {
  const { ProductForm } = load("features/seller/products/product-form.tsx");
  for (const existing of [undefined, product]) {
    state = editor(existing);
    const html = renderToStaticMarkup(
      React.createElement(ProductForm, { product: existing }),
    );
    for (const title of [
      "Basic information",
      "Product photos",
      "Pricing &amp; inventory",
      "Product variants",
      "Packaging details",
    ])
      assert.equal(html.split(title).length - 1, 1, title);
    assert.equal(
      (html.match(/aria-label="Cash on delivery available"/g) ?? []).length,
      1,
    );
    assert.equal((html.match(/aria-label="Stock quantity"/g) ?? []).length, 1);
    assert.match(html, existing ? /Update Product/ : /Save Product/);
    assert.doesNotMatch(
      html,
      /Product form steps|Destination PIN|Check delivery charges|Pickup PIN/,
    );
    if (existing) {
      assert.doesNotMatch(html, /discount|markup|margin|commission/i);
      assert.match(html, /value="Saved shirt"/);
    }
  }
});

test("variant inventory replaces total stock input, and image selection and reorder preserve image relationships", () => {
  const { ProductForm } = load("features/seller/products/product-form.tsx");
  state = editor({
    ...product,
    colors: [{ name: "Blue", images: ["blue-photo"] }],
    sizes: ["M"],
  });
  state.quantities[model.variantKey("Blue", "M")] = "4";
  const html = renderToStaticMarkup(
    React.createElement(ProductForm, { product }),
  );
  assert.doesNotMatch(html, /aria-label="Stock quantity"/);
  assert.match(html, /aria-label="Stock Blue M"/);
  assert.match(html, /Make main/);
  assert.match(html, /Move General product photos photo 2 earlier/);
  const { reordered } = load("features/seller/products/product-photos.tsx");
  const original = ["a", "b", "c"];
  assert.deepEqual(reordered(original, 2, 0), ["c", "a", "b"]);
  assert.deepEqual(original, ["a", "b", "c"]);
  assert.equal(reordered(original, 0, -1), original);
});

test("existing validation produces field errors without changing draft values or inventory revisions", () => {
  const source = { ...product, categoryPlacement: "needs-classification" };
  const draft = {
    fields: model.initialFields(source),
    sizes: [],
    images: product.images,
    colors: [],
    quantities: {},
    active: true,
    creationKey: "offline-create-key",
    shipping: initialShipping(source),
  };
  draft.fields.price = "1200";
  assert.throws(
    () => model.buildProduct(draft, source),
    (error) =>
      error instanceof model.ProductValidationError &&
      error.fields.includes("price"),
  );
  assert.equal(draft.fields.price, "1200");
  draft.fields.price = "500";
  draft.mainImage = "photo-b";
  const saved = model.buildProduct(draft, source);
  assert.equal(saved.mainImageIndex, 1);
  assert.equal(saved.expectedInventoryRevision, 4);
  assert.equal(saved.expectedSubmissionVersion, 2);
  assert.deepEqual(saved.images, product.images);
});

test("color rename retains draft stock, rejects duplicate labels and never writes until Save", () => {
  const {
    hookHarness,
  } = require("../../../frontend/tests/helpers/hook-harness.cjs");
  const hooks = hookHarness();
  let writes = 0;
  const read = loadDom({
    react: hooks.react,
    "next/navigation": { useRouter: () => ({ push() {} }) },
    "../../../lib/contracts/returns": {
      requestKey: () => "offline-creation-key",
    },
    "../../../lib/media/images": {},
    "../../../lib/auth/session-scope": {},
    "./use-products": {
      useSaveSellerProduct: () => ({
        isPending: false,
        mutateAsync: async () => {
          writes++;
        },
      }),
    },
    "../../../lib/products/category-taxonomy": {
      useCategoryTaxonomy: () => ({ data: { categories: [] } }),
      categoryPath: () => [],
    },
  });
  const { useProductEditor } = read(
    "features/seller/products/use-product-editor.ts",
  );
  const existing = {
    ...product,
    colors: [
      { name: "Blue", images: ["blue"] },
      { name: "Red", images: ["red"] },
    ],
    sizes: ["M"],
    variantStock: [
      { color: "Blue", size: "M", stock: 3 },
      { color: "Red", size: "M", stock: 1 },
    ],
  };
  const render = () =>
    hooks.render(() => useProductEditor("offline-owner", existing));
  let editor = render();
  editor.renameColor(0, "Navy");
  editor = render();
  assert.equal(editor.colors[0].name, "Navy");
  assert.equal(editor.quantities[model.variantKey("Navy", "M")], "3");
  assert.deepEqual(editor.colors[0].images, ["blue"]);
  editor.renameColor(0, "Red");
  editor = render();
  assert.equal(editor.colors[0].name, "Navy");
  assert.equal(editor.quantities[model.variantKey("Red", "M")], "1");
  assert.equal(writes, 0);
});

function photoEditor(upload, source = product) {
  const {
    hookHarness,
  } = require("../../../frontend/tests/helpers/hook-harness.cjs");
  const hooks = hookHarness();
  const counts = { uploads: 0, writes: 0 };
  const mocks = {
    react: hooks.react,
    "next/navigation": { useRouter: () => ({ push() {} }) },
    "../../../lib/contracts/returns": {
      requestKey: () => "offline-creation-key",
    },
    "../api/client": {
      apiRequest: async (_path, options) => {
        counts.uploads++;
        assert.equal(options.imageBody.type, "image/png");
        return { url: "https://res.cloudinary.com/isolated/prepared.png" };
      },
    },
    "./use-products": {
      useSaveSellerProduct: () => ({
        isPending: false,
        mutateAsync: async () => {
          counts.writes++;
        },
      }),
    },
    "../../../lib/products/category-taxonomy": {
      useCategoryTaxonomy: () => ({ data: { categories: [] } }),
      categoryPath: () => [],
    },
  };
  if (upload)
    mocks["../../../lib/media/images"] = { uploadProductImage: upload };
  const read = loadDom(mocks);
  const session = read("lib/auth/session-scope.ts").setSessionUser(
    "offline-owner",
  );
  const { useProductEditor } = read(
    "features/seller/products/use-product-editor.ts",
  );
  return {
    session,
    counts,
    render: () => hooks.render(() => useProductEditor("offline-owner", source)),
  };
}

test("failed photo batches show an inline error, retain earlier successes and retry only selected files", async () => {
  const attempted = [];
  let completeRetry;
  const f = photoEditor(async (file) => {
    attempted.push(file.name);
    if (file.name === "failed.jpg")
      throw new Error("Image storage did not respond. Please retry.");
    if (file.name === "retry.jpg")
      return new Promise((resolve) => {
        completeRetry = resolve;
      });
    return "uploaded-first";
  });
  const files = ["first.jpg", "failed.jpg", "unattempted.jpg"].map(
    (name) => new File(["photo"], name, { type: "image/jpeg" }),
  );
  await f.render().photos(files, f.session);
  let current = f.render();
  assert.deepEqual(current.images, [...product.images, "uploaded-first"]);
  assert.equal(
    current.fieldErrors.images,
    "Image storage did not respond. Please retry.",
  );
  assert.equal(current.error, "");
  assert.equal(current.busy, false);
  assert.equal(current.progress, "");
  assert.deepEqual(attempted, ["first.jpg", "failed.jpg"]);
  const { ProductPhotos } = load("features/seller/products/product-photos.tsx");
  const html = renderToStaticMarkup(
    React.createElement(ProductPhotos, { state: current }),
  );
  assert.match(html, /role="alert"[^>]*>Image storage did not respond/);
  assert.match(html, /uploaded-first/);
  assert.match(html, /Up to 10 MB each/);
  const pending = current.photos(
    [new File(["photo"], "retry.jpg", { type: "image/jpeg" })],
    f.session,
  );
  current = f.render();
  assert.equal(current.fieldErrors.images, undefined);
  assert.equal(current.busy, true);
  completeRetry("uploaded-retry");
  await pending;
  current = f.render();
  assert.deepEqual(current.images, [
    ...product.images,
    "uploaded-first",
    "uploaded-retry",
  ]);
  assert.equal(current.fieldErrors.images, undefined);
  assert.equal(current.busy, false);
  assert.deepEqual(attempted, ["first.jpg", "failed.jpg", "retry.jpg"]);
  assert.equal(f.counts.writes, 0);
});

test("photo count, phone format and size failures are inline before requests; a valid original PNG clears them", async () => {
  const f = photoEditor(undefined, {
    ...product,
    images: ["one", "two", "three", "four"],
  });
  const png = new File(["original-png"], "phone.png", { type: "image/png" });
  await f.render().photos([png, png], f.session);
  assert.equal(f.render().fieldErrors.images, "Choose up to 1 photos.");
  for (const [file, message] of [
    [
      new File(["heic"], "phone.heic", { type: "image/heic" }),
      "Choose a JPEG, PNG, WebP or AVIF image.",
    ],
    [
      new File(["photo"], "phone-photo"),
      "Choose a JPEG, PNG, WebP or AVIF image.",
    ],
    [
      new File([new Uint8Array(10 * 1024 * 1024 + 1)], "large.jpg", {
        type: "image/jpeg",
      }),
      "Choose a photo smaller than 10 MB.",
    ],
  ]) {
    await f.render().photos([file], f.session);
    assert.equal(f.render().fieldErrors.images, message);
    assert.equal(f.render().error, "");
    assert.equal(f.render().busy, false);
    assert.equal(f.counts.uploads, 0);
  }
  await f.render().photos([png], f.session);
  const current = f.render();
  assert.equal(current.fieldErrors.images, undefined);
  assert.deepEqual(current.images, [
    "one",
    "two",
    "three",
    "four",
    "https://res.cloudinary.com/isolated/prepared.png",
  ]);
  assert.deepEqual(f.counts, { uploads: 1, writes: 0 });
});

test("parcel accounting distinguishes confirmed charges from collected payment and uses actual records separately", () => {
  const read = loadDom({
    "./packed-measurements": {
      PackedMeasurements: () =>
        React.createElement("p", null, "Actual parcel records"),
    },
  });
  const { OrderAccounting } = read(
    "features/admin/shipping/order-accounting.tsx",
  );
  const order = {
    id: "offline-order",
    paymentStatus: "unpaid",
    sellers: [
      {
        storeId: "store",
        storeName: "Store",
        items: [{ productId: "p", name: "Boots" }],
      },
    ],
    accounting: {
      sellerSubtotalPaise: 10000,
      markupSubtotalPaise: 0,
      shippingPaise: 5000,
      codFeePaise: 1000,
      customerTotalPaise: 16000,
      actualShippingCostPaise: null,
      actualCodCostPaise: null,
      sellers: [],
      refunds: [],
      quotedShipping: {
        parcels: [
          {
            id: "parcel",
            storeId: "store",
            origin: "193222",
            destination: "190001",
            items: [{ productId: "p", quantity: 1 }],
            courier: "Offline courier",
            rateId: "r",
            measurements: {
              weightGrams: 500,
              lengthCm: 20,
              widthCm: 10,
              heightCm: 5,
            },
            chargeableKg: 0.5,
            shippingPaise: 5000,
            codFeePaise: 1000,
            codCollectPaise: 16000,
          },
        ],
      },
    },
  };
  let html = renderToStaticMarkup(
    React.createElement(OrderAccounting, { order }),
  );
  assert.match(html, /Customer shipping charge/);
  assert.doesNotMatch(html, /Shipping collected from customer/);
  assert.match(html, /193222/);
  assert.match(html, /190001/);
  assert.match(html, /Boots/);
  assert.match(html, /See parcel reconciliation below/);
  assert.match(html, /Actual parcel records/);
  order.paymentStatus = "paid";
  html = renderToStaticMarkup(React.createElement(OrderAccounting, { order }));
  assert.match(html, /Shipping collected from customer/);
  assert.match(html, /COD fee collected/);
});
