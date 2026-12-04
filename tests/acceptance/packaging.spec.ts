import { test, expect } from "./test";
import {
  reset,
  api,
  workspaceLogin,
  adminLogin,
  noOverflow,
  productPhotoFixture,
} from "./helpers";

test("Add Product submits packed measurements through the real API with an isolated photo fixture", async ({
  page,
  request,
}) => {
  const data = await reset(request);
  await productPhotoFixture(page, data.photo);
  await workspaceLogin(page);
  await page.goto("/seller/products/new");
  await page
    .getByLabel("Product name", { exact: true })
    .fill("New packed product fixture");
  await page.getByLabel("Category", { exact: true }).selectOption("Fashion");
  await page
    .getByLabel("Ask admin to confirm the category", { exact: true })
    .check();
  await page
    .getByLabel("Description", { exact: true })
    .fill("Locally measured packed product.");
  await page.getByRole("radio", { name: "Custom", exact: true }).check();
  await page
    .getByLabel("Packaging description", { exact: true })
    .fill("Measured reusable sleeve");
  await page.getByLabel("Packed weight (g)", { exact: true }).fill("650");
  for (const [field, value] of [
    ["length", "25"],
    ["width", "18"],
    ["height", "4"],
  ])
    await page
      .getByLabel(`${field[0].toUpperCase()}${field.slice(1)} (cm)`, {
        exact: true,
      })
      .fill(value);
  await page.getByLabel("Selling price (₹)", { exact: true }).fill("500");
  await page.getByLabel("MRP (₹)", { exact: true }).fill("600");
  await page.getByLabel("Stock quantity", { exact: true }).fill("5");
  for (let attempt = 0; attempt < 2; attempt++) {
    const chooser = page.waitForEvent("filechooser");
    await page.getByText("Add general photos", { exact: true }).click();
    await (
      await chooser
    ).setFiles({
      name: "local-fixture.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from(data.photo.split(",")[1], "base64"),
    });
    await expect(
      page.getByRole("img", { name: "General product photos 1", exact: true }),
    ).toHaveJSProperty("naturalWidth", 32);
    if (attempt === 0) {
      await page
        .getByRole("button", { name: "Remove photo 1", exact: true })
        .click();
      await expect(
        page.getByRole("img", {
          name: "General product photos 1",
          exact: true,
        }),
      ).toHaveCount(0);
    }
  }
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await noOverflow(page);
    if (width !== 320)
      await page.locator("main").screenshot({
        style: "header { visibility: hidden !important; }",
        path: `test-results/visuals/product-photos-filled-${width}.png`,
      });
  }
  await expect(
    page.getByRole("img", { name: "General product photos 1", exact: true }),
  ).toHaveJSProperty("naturalWidth", 32);
  await page.getByRole("button", { name: "Save Product", exact: true }).click();
  await expect(page).toHaveURL(
    /\/seller\/products(?:\?saved=(?:created|updated))?$/,
  );
  const products = (await (await api(page, "/seller/products?page=1")).json())
    .products;
  const id = products.find(
    (product: { name: string }) =>
      product.name === "New packed product fixture",
  )?.id;
  expect(id).toBeTruthy();
  const saved = (await (await api(page, `/seller/products/${id}`)).json())
    .product;
  expect(saved.shipping.verified).toBe(false);
  expect(saved.shipping.profile).toMatchObject({
    weightGrams: 650,
    lengthCm: 25,
    widthCm: 18,
    heightCm: 4,
  });
  expect(saved.shipping.packaging).toEqual({
    type: "custom",
    description: "Measured reusable sleeve",
  });
  await page.goto(`/seller/products/${id}/edit?step=1`);
  // Wait for authenticated startup restoration before deliberately refreshing.
  // Reloading during refresh-token rotation can abort its Set-Cookie response.
  await expect(
    page.getByLabel("Packed weight (g)", { exact: true }),
  ).toHaveValue("650");
  await page.reload();
  await expect(
    page.getByLabel("Packed weight (g)", { exact: true }),
  ).toHaveValue("650");
  await expect(
    page.getByLabel("Packaging description", { exact: true }),
  ).toHaveValue("Measured reusable sleeve");
  await noOverflow(page);
});

// Real local UI/API/database workflow. Provider calls remain disabled.
for (const kind of ["Shoes", "Shirts"]) {
  test(`${kind}: suggested packaging, manual measurements, Admin correction and seller re-verification`, async ({
    page,
    browser,
    request,
  }) => {
    const data = await reset(request);
    const adminContext = await browser.newContext();
    const admin = await adminContext.newPage();
    try {
      await adminLogin(admin);
      async function category(
        name: string,
        parentId: string | null,
        extra = {},
      ) {
        const response = await api(admin, "/admin/categories", "POST", {
          name,
          parentId,
          ...extra,
        });
        expect(response.status()).toBe(201);
        return (await response.json()).category.id as string;
      }
      const root = await category("Fashion", null, {
        legacyCategory: "Fashion",
      });
      const men = await category("Men", root, { customerPosition: 0 });
      const leaf = await category(kind, men);
      await workspaceLogin(page);
      await page.goto("/seller/products/new");
      const name = `Packaging workflow ${kind}`;
      await page.getByLabel("Product name", { exact: true }).fill(name);
      await page
        .getByLabel("Category", { exact: true })
        .selectOption("Fashion");
      await page
        .getByLabel("I know the correct customer category", { exact: true })
        .check();
      await page
        .getByLabel("Who is this product for?", { exact: true })
        .selectOption(men);
      await page
        .getByLabel("Men: product type", { exact: true })
        .selectOption(leaf);
      await page
        .getByLabel("Description", { exact: true })
        .fill("Measured packed product for isolated acceptance testing.");
      const expectedType = kind === "Shoes" ? "box" : "polythene_bag";
      await expect(
        page.getByRole("radio", {
          name: expectedType === "box" ? "Box" : "Bag",
          exact: true,
        }),
      ).toBeChecked();
      await expect(page.getByText(/Suggested:/)).toContainText(
        kind === "Shoes" ? "Box" : "Bag",
      );
      await expect(
        page.getByLabel("Packed weight (g)", { exact: true }),
      ).toHaveValue("");
      // Suggestions never force actual packaging, populate imaginary sizes or reset manual values.
      const manualType = kind === "Shoes" ? "polythene_bag" : "box";
      await page
        .getByRole("radio", {
          name: manualType === "box" ? "Box" : "Bag",
          exact: true,
        })
        .check();
      await page.getByLabel("Packed weight (g)", { exact: true }).fill("800");
      for (const [field, value] of [
        ["length", "30"],
        ["width", "20"],
        ["height", "15"],
      ])
        await page
          .getByLabel(`${field[0].toUpperCase()}${field.slice(1)} (cm)`, {
            exact: true,
          })
          .fill(value);
      await page.getByLabel("Selling price (₹)", { exact: true }).fill("500");
      await page.getByLabel("MRP (₹)", { exact: true }).fill("600");
      await page.getByLabel("Stock quantity", { exact: true }).fill("10");
      // Add-screen suggestions are exercised above. Persistence uses an existing
      // photo fixture because this isolated harness deliberately disables uploads.
      // Product creation is covered separately by the real database regressions.
      const id = data.productId;
      await page.goto(`/seller/products/${id}/edit`);
      await page.getByLabel("Product name", { exact: true }).fill(name);
      await page
        .getByLabel("I know the correct customer category", { exact: true })
        .check();
      await page
        .getByLabel("Who is this product for?", { exact: true })
        .selectOption(men);
      await page
        .getByLabel("Men: product type", { exact: true })
        .selectOption(leaf);
      await page
        .getByRole("radio", {
          name: manualType === "box" ? "Box" : "Bag",
          exact: true,
        })
        .check();
      await page.getByLabel("Packed weight (g)", { exact: true }).fill("800");
      for (const [field, value] of [
        ["length", "30"],
        ["width", "20"],
        ["height", "15"],
      ])
        await page
          .getByLabel(`${field[0].toUpperCase()}${field.slice(1)} (cm)`, {
            exact: true,
          })
          .fill(value);
      await page
        .getByRole("button", { name: "Update Product", exact: true })
        .click();
      await expect(page).toHaveURL(
        /\/seller\/products(?:\?saved=(?:created|updated))?$/,
      );
      async function saved() {
        return (await (await api(page, `/seller/products/${id}`)).json())
          .product;
      }
      async function editor() {
        await page.goto(`/seller/products/${id}/edit?step=1`);
        await expect(
          page.getByLabel("Packed weight (g)", { exact: true }),
        ).toHaveValue("800");
      }
      async function submitEdit() {
        await page
          .getByRole("button", { name: "Update Product", exact: true })
          .click();
        await expect(page).toHaveURL(
          /\/seller\/products(?:\?saved=(?:created|updated))?$/,
        );
      }
      let product = await saved();
      expect(product.shipping.verified).toBe(false);
      expect(product.shipping.packaging.type).toBe(manualType);
      await editor();
      await page.reload();
      await expect(
        page.getByRole("radio", {
          name: manualType === "box" ? "Box" : "Bag",
          exact: true,
        }),
      ).toBeChecked();
      await expect(page.getByLabel("Height (cm)", { exact: true })).toHaveValue(
        "15",
      );

      async function verifyAndApprove(height: string) {
        await admin.goto(`/admin/products/${id}`);
        const approval = admin.getByRole("button", {
          name: "Approve reviewed version",
          exact: true,
        });
        let reviews = 0;
        const countReview = (request: import("@playwright/test").Request) => {
          if (
            new URL(request.url()).pathname ===
            `/api/v1/admin/products/${id}/review`
          )
            reviews++;
        };
        admin.on("request", countReview);
        await approval.click();
        await expect(
          admin
            .getByRole("alert")
            .filter({ hasText: "Confirm customer placement before approval." }),
        ).toBeVisible();
        expect(reviews).toBe(0);
        admin.off("request", countReview);
        await admin
          .getByLabel("Actual packaging type", { exact: true })
          .selectOption(expectedType);
        await admin.getByLabel("Height (cm)", { exact: true }).fill(height);
        await admin
          .getByRole("button", {
            name: "Save packed measurements",
            exact: true,
          })
          .click();
        await expect(admin.getByText(/Ready for shipping ·/)).toBeVisible();
        await admin
          .getByLabel("Confirm customer placement", { exact: true })
          .check();
        await admin
          .getByRole("button", {
            name: "Approve reviewed version",
            exact: true,
          })
          .click();
        await expect(
          admin.getByText("Product approved.", { exact: true }),
        ).toBeVisible();
      }
      await verifyAndApprove("10");
      product = await saved();
      expect(product.shipping.usable).toBe(true);
      expect(product.shipping.profile.heightCm).toBe(10);
      expect(product.shipping.packaging.type).toBe(expectedType);
      await editor();
      await expect(
        page.getByText("Ready for shipping", { exact: true }),
      ).toBeVisible();
      await expect(page.getByLabel("Height (cm)", { exact: true })).toHaveValue(
        "10",
      );
      // Unrelated edit must preserve Admin measurements and verification across save/reload.
      const revision = product.shipping.revision;
      await page
        .getByLabel("Brand (optional)", { exact: true })
        .fill("Measured brand");
      await submitEdit();
      product = await saved();
      expect(product.shipping.revision).toBe(revision);
      expect(product.shipping.usable).toBe(true);
      // Physical changes remove verification immediately and re-enter moderation.
      await editor();
      await page.getByRole("radio", { name: "Custom", exact: true }).check();
      await page
        .getByLabel("Packaging description", { exact: true })
        .fill("Measured protective sleeve");
      await page.getByLabel("Height (cm)", { exact: true }).fill("12");
      await expect(page.getByText(/Save actual measurements/)).toBeVisible();
      await submitEdit();
      product = await saved();
      expect(product.shipping.verified).toBe(false);
      expect(product.shipping.packaging.description).toBe(
        "Measured protective sleeve",
      );
      expect(product.moderationStatus).toBe("pending");
      await editor();
      await expect(
        page.getByLabel("Packaging description", { exact: true }),
      ).toHaveValue("Measured protective sleeve");
      await verifyAndApprove("11");
      product = await saved();
      expect(product.shipping.usable).toBe(true);
      expect(product.shipping.profile.heightCm).toBe(11);
      expect(product.price).toBe(500);
      await noOverflow(page);
      await noOverflow(admin);
    } finally {
      await adminContext.close();
    }
  });
}
