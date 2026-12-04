import { test, expect } from "./test";
import { reset, adminLogin, workspaceLogin, api, noOverflow } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (
      ["http:", "https:"].includes(url.protocol) &&
      !["localhost", "127.0.0.1"].includes(url.hostname)
    ) {
      await route.abort();
      return;
    }
    await route.continue();
  });
});

test("Admin saves ₹20/₹30 while customer catalog prices remain locked to seller prices", async ({
  page,
  request,
}) => {
  const data = await reset(request);
  await adminLogin(page);
  await page.goto("/admin/settings");
  await expect(
    page.getByRole("heading", { name: "Product markup", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/Customer markup is disabled pending/),
  ).toBeVisible();
  for (const value of ["₹30", "₹20"]) {
    await page.getByRole("radio", { name: value, exact: true }).check();
    await page
      .getByRole("button", { name: "Save markup", exact: true })
      .click();
    await expect(
      page.getByText("Markup saved. Customer prices remain unchanged."),
    ).toBeVisible();
    const response = await api(page, "/admin/settings/pricing");
    expect(response.status()).toBe(200);
    const { settings } = await response.json();
    expect(settings.markupPaise).toBe(value === "₹30" ? 3000 : 2000);
    expect(settings.customerMarkupEnabled).toBe(false);
    const { product } = await (
      await api(page, `/products/${data.productId}`)
    ).json();
    expect(product.price).toBe(500);
  }
  await page.reload();
  await expect(
    page.getByRole("radio", { name: "₹20", exact: true }),
  ).toBeChecked();
  await noOverflow(page);
});

test("Seller order screen preserves original prices and cannot access Admin pricing", async ({
  page,
  request,
}) => {
  const data = await reset(request);
  await workspaceLogin(page);
  expect((await api(page, "/admin/settings/pricing")).status()).toBe(403);
  expect(
    (
      await api(page, "/admin/settings/pricing", "PATCH", {
        markupPaise: 3000,
        expectedRevision: 0,
      })
    ).status(),
  ).toBe(403);
  await page.goto(`/seller/orders/${data.orderId}`);
  await expect(
    page.getByRole("heading", { name: "Items to fulfil", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("₹500 each", { exact: false })).toBeVisible();
  await expect(
    page.getByText(/Prices below are your agreed selling prices/),
  ).toBeVisible();
  const { orders } = await (await api(page, "/seller/orders")).json();
  const order = orders.find(
    (value: { id: string }) => value.id === data.orderId,
  );
  expect(order.items[0].price).toBe(500);
  expect(order.subtotal).toBe(500);
  expect(order.items[0].pricing).toBeUndefined();
  await noOverflow(page);
});
