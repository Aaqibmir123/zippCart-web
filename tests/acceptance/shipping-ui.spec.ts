import { test, expect } from "./test";
import { reset, workspaceLogin, adminLogin, api, noOverflow } from "./helpers";

test("whole product form keeps edits throughout the page and fits narrow, tablet and desktop layouts", async ({
  page,
  request,
}) => {
  await reset(request);
  await workspaceLogin(page);
  await page.goto("/seller/products/new");
  await page
    .getByLabel("Product name", { exact: true })
    .fill("Everyday cotton shirt");
  await page.getByLabel("Category", { exact: true }).selectOption("Fashion");
  await page
    .getByLabel("Brand (optional)", { exact: true })
    .fill("ZippCart studio");
  await page
    .getByLabel("Description", { exact: true })
    .fill("Soft cotton with a relaxed fit.");
  await page.getByLabel("Selling price (₹)", { exact: true }).fill("500");
  await page.getByLabel("MRP (₹)", { exact: true }).fill("699");
  await page.getByLabel("Size options", { exact: true }).selectOption("adult");
  const medium = page.getByRole("button", { name: "M", exact: true });
  await medium.click();
  await expect(medium).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Remove size M", exact: true })
    .click();
  await expect(medium).toHaveAttribute("aria-pressed", "false");
  await page.getByLabel("Size options", { exact: true }).selectOption("custom");
  await page
    .getByLabel("Custom size", { exact: true })
    .fill("Relaxed fit extra large");
  await page.getByRole("button", { name: "Add size", exact: true }).click();
  await page.getByRole("button", { name: "Add color", exact: true }).click();
  await page
    .getByLabel("Color 1 name", { exact: true })
    .fill("Midnightnavywithextralongvariantlabel");
  await page.getByLabel(/^Stock Midnightnavy/).fill("12");
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await noOverflow(page);
    const overlaps = await page.locator("main").evaluate((main) => {
      const boxes = Array.from(
        main.querySelectorAll(
          'input:not([type="radio"]):not([type="checkbox"]):not([type="file"]), select, textarea',
        ),
      )
        .map((element) => element.getBoundingClientRect())
        .filter((box) => box.width > 0 && box.height > 0);
      return boxes.some((a, index) =>
        boxes
          .slice(index + 1)
          .some(
            (b) =>
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1,
          ),
      );
    });
    expect(overlaps, `Fields overlap at ${width}px`).toBe(false);
    if (width !== 320)
      await page.locator("main").screenshot({
        style: "header { visibility: hidden !important; }",
        path: `test-results/visuals/product-form-${width}.png`,
      });
  }

  await expect(
    page.getByLabel("Selling price (₹)", { exact: true }),
  ).toHaveValue("500");
  await expect(page.getByLabel("Color 1 name", { exact: true })).toHaveValue(
    "Midnightnavywithextralongvariantlabel",
  );
  await page
    .getByRole("button", { name: "Remove color 1", exact: true })
    .click();
  await expect(page.getByLabel("Color 1 name", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Product name", { exact: true })).toHaveValue(
    "Everyday cotton shirt",
  );
  await expect(
    page.getByLabel("Brand (optional)", { exact: true }),
  ).toHaveValue("ZippCart studio");
});

test("shipping form calculates weights, validates inline and fits desktop, tablet and mobile without live requests", async ({
  page,
  request,
}) => {
  const data = await reset(request);
  let checks = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/delivery-estimate")) checks++;
  });
  await workspaceLogin(page);
  await page.goto(`/seller/products/${data.productId}/edit?step=1`);
  await expect(
    page.getByLabel("Packed weight (g)", { exact: true }),
  ).toHaveValue("");
  await page.getByRole("radio", { name: "Box", exact: true }).focus();
  await page.getByRole("radio", { name: "Box", exact: true }).press("Space");
  await expect(
    page.getByRole("radio", { name: "Box", exact: true }),
  ).toBeChecked();
  await page.getByRole("radio", { name: "Bag", exact: true }).check();
  await page.getByLabel("Packed weight (g)", { exact: true }).fill("800");
  for (const [field, value] of [
    ["Length", "30"],
    ["Width", "20"],
    ["Height", "15"],
  ])
    await page.getByLabel(`${field} (cm)`, { exact: true }).fill(value);
  const summary = page.getByRole("region", { name: "Shipping weight summary" });
  await expect(summary).toContainText("0.8 kg");
  await expect(summary.locator("dd").last()).toHaveText("1.8 kg");
  await page.getByLabel("Height (cm)", { exact: true }).fill("20");
  await expect(summary.locator("dd").last()).toHaveText("2.4 kg");
  await page
    .getByLabel("Measurements", { exact: true })
    .selectOption("suggested");
  await expect(
    page.locator("span").filter({ hasText: /^Estimated$/ }),
  ).toBeVisible();
  await page.getByLabel("Packed weight (g)", { exact: true }).fill("0");
  await expect(
    page.getByText("Use 1–100,000 g, in whole grams.", { exact: true }),
  ).toBeVisible();
  await expect(summary.locator("dd").last()).toHaveText("—");
  await page.getByLabel("Packed weight (g)", { exact: true }).fill("800");
  await expect(page.getByLabel("Destination PIN", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("button", { name: "Check delivery charges", exact: true }),
  ).toHaveCount(0);
  const card = page
    .locator("section")
    .filter({
      has: page.getByRole("heading", {
        name: "Packaging details",
        exact: true,
      }),
    })
    .last();
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await noOverflow(page);
    const packaging = await page
      .getByRole("group", { name: "Packaging type", exact: true })
      .boundingBox();
    const weights = await summary.boundingBox();
    expect(packaging).toBeTruthy();
    expect(weights).toBeTruthy();
    if (width === 1440) expect(weights!.x).toBeGreaterThan(packaging!.x + 100);
    else expect(weights!.y).toBeGreaterThan(packaging!.y + packaging!.height);
    await card.screenshot({
      style: "header { visibility: hidden !important; }",
      path: `test-results/visuals/shipping-ui-${width}.png`,
    });
  }
  expect(checks).toBe(0);
});

test("delivery checker handles loading, prepaid/COD comparisons, failures and unverified monetary units with browser-only mocks", async ({
  page,
  request,
  browser,
}) => {
  const data = await reset(request);
  const context = await browser.newContext();
  const admin = await context.newPage();
  try {
    await adminLogin(admin);
    const verified = await api(
      admin,
      `/admin/products/${data.productId}/shipping`,
      "PATCH",
      {
        expectedRevision: 0,
        weightGrams: 800,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
        packaging: { type: "box", description: "" },
        verify: true,
      },
    );
    expect(verified.status()).toBe(200);
  } finally {
    await context.close();
  }
  let result: "success" | "error" | "units" = "success";
  let calls = 0;
  let capError = false;
  const headers = {
    "Access-Control-Allow-Origin": "http://localhost:3200",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
  await page.route("**/api/v1/admin/product-shipping/availability", (route) =>
    route.fulfill({
      status: capError ? 503 : 200,
      headers,
      contentType: "application/json",
      body: JSON.stringify(
        capError
          ? { message: "Temporarily unavailable." }
          : { enabled: true, reason: "ready" },
      ),
    }),
  );
  await page.route(
    "**/api/v1/admin/products/*/shipping-preview",
    async (route) => {
      if (route.request().method() === "OPTIONS")
        return route.fulfill({ status: 204, headers, body: "" });
      calls++;
      const body = route.request().postDataJSON();
      expect(Object.keys(body).sort()).toEqual([
        "destinationPin",
        "expectedShippingRevision",
        "paymentMode",
      ]);
      expect(body.destinationPin).toBe("193222");
      expect(body.expectedShippingRevision).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 400));
      const codFeePaise = body.paymentMode === "cod" ? 4000 : 0;
      await route.fulfill({
        status: result === "error" ? 503 : 200,
        headers,
        contentType: "application/json",
        body: JSON.stringify(
          result === "error"
            ? { message: "Rates are temporarily unavailable." }
            : {
                currency: "INR",
                amountUnit: result === "units" ? "unverified" : "paise",
                paymentMode: body.paymentMode,
                shippingRevision: 1,
                requestBasis: {
                  orderValueRupees: 599,
                  orderValueContractVerified: true,
                },
                expiresAt: new Date(Date.now() + 60000).toISOString(),
                rates: [
                  {
                    id: "offline-rate",
                    courier: "Offline courier",
                    shippingMode: "Surface",
                    shippingPaise: 10555,
                    codFeePaise,
                    providerCodFeePaise: codFeePaise,
                    deliveryPaise: 10555 + codFeePaise,
                  },
                ],
              },
        ),
      });
    },
  );
  await adminLogin(page);
  await page.goto(`/admin/products/${data.productId}`);
  await page.getByLabel("Destination PIN", { exact: true }).fill("193222");
  const check = page.getByRole("button", {
    name: "Check delivery charges",
    exact: true,
  });
  await expect(check).toBeEnabled();
  await check.click();
  await expect(
    page.getByRole("button", { name: "Checking…", exact: true }),
  ).toBeDisabled();
  await expect(page.getByRole("table")).toContainText("₹105.55");
  await expect(page.getByRole("table")).toContainText("₹0.00");
  await page.getByLabel("Payment type", { exact: true }).selectOption("cod");
  await expect(page.getByRole("table")).toHaveCount(0);
  await check.click();
  await expect(page.getByRole("table")).toContainText("₹145.55");
  result = "error";
  await check.click();
  await expect(
    page
      .getByRole("region", { name: "Delivery price checker" })
      .getByRole("alert"),
  ).toContainText("Rates are temporarily unavailable.");
  await expect(page.getByRole("table")).toHaveCount(0);
  result = "units";
  await check.click();
  await expect(
    page
      .getByRole("region", { name: "Delivery price checker" })
      .getByRole("alert"),
  ).toContainText("A confirmed delivery estimate is unavailable.");
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(calls).toBe(4);
  capError = true;
  await page.reload();
  await expect(
    page.getByText("Delivery checker is temporarily unavailable.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(check).toBeDisabled();
  capError = false;
  await page
    .getByRole("button", { name: "Retry availability", exact: true })
    .click();
  await expect(check).toBeEnabled();
  await noOverflow(page);
});
