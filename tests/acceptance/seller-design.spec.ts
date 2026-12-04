import { test, expect } from "./test";
import { reset, workspaceLogin, noOverflow } from "./helpers";
import { mkdir } from "node:fs/promises";
import path from "node:path";

test("Seller navigation collapses, restores focus and reuses fresh order data", async ({
  page,
  request,
}) => {
  page.setDefaultTimeout(15000);
  await reset(request);
  const orders: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/v1/seller/orders") orders.push(url.search);
  });
  await workspaceLogin(page);
  await expect(
    page.getByRole("link", { name: /^View order/ }).first(),
  ).toBeVisible();
  const initial = orders.length;
  await page.locator('main a[href="/seller/orders?queue=all"]').click();
  await expect(
    page.getByRole("heading", { name: "Customer orders" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /^View order/ }).first(),
  ).toBeVisible();
  expect(orders.length).toBe(initial);
  const before = orders.length;
  await page
    .getByLabel("Search loaded orders")
    .fill("does-not-match-any-order");
  await expect(
    page.getByText("No matching orders", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Search loaded orders").clear();
  expect(orders.length).toBe(before);
  const headerColor = await page
    .getByRole("banner")
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    const sidebar = page.getByRole("complementary", { name: "Seller sidebar" });
    expect(
      await sidebar.evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      ),
    ).toBe(headerColor);
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(
      page.getByRole("button", { name: "Expand sidebar" }),
    ).toBeVisible();
    await expect(
      sidebar.getByRole("link", { name: "Products", exact: true }),
    ).toHaveAttribute("title", "Products");
    await sidebar.getByRole("link", { name: "Products", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Your products" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Expand sidebar" }).click();
  } else {
    const trigger = page.getByRole("button", { name: "Open seller menu" });
    await trigger.click();
    const drawer = page.getByRole("dialog", { name: "Seller menu" });
    await expect(drawer).toBeVisible();
    expect(
      await drawer.evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      ),
    ).toBe(headerColor);
    await drawer.getByRole("button", { name: "Close seller menu" }).click();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await drawer.getByRole("link", { name: "Products", exact: true }).click();
    await expect(drawer).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Your products" }),
    ).toBeVisible();
  }
  await noOverflow(page);
});

test("Seller modules and details stay responsive at six supported widths", async ({
  page,
  request,
}, info) => {
  test.setTimeout(180000);
  const data = await reset(request);
  await workspaceLogin(page);
  const routes = [
    "/seller",
    "/seller/orders",
    "/seller/products",
    "/seller/earnings",
    "/seller/reviews",
    "/seller/notifications",
    "/seller/store",
    "/seller/settings",
    `/seller/orders/${data.orderId}`,
    `/seller/products/${data.productId}/edit`,
    `/seller/products/${data.productId}/inventory`,
    "/seller/products/new",
  ];
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator("main h1").first()).toBeVisible();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: /^(Loading|Checking|Opening|Returning)/i }),
    ).toHaveCount(0);
    for (const width of [360, 390, 412, 768, 1024, 1366]) {
      await page.setViewportSize({ width, height: 900 });
      await noOverflow(page);
      const outside = await page.locator("main").evaluate(
        (main) =>
          Array.from(
            main.querySelectorAll("button,input,select,textarea"),
          ).filter((element) => {
            const rect = element.getBoundingClientRect();
            return (
              rect.width > 0 && (rect.left < -1 || rect.right > innerWidth + 1)
            );
          }).length,
      );
      expect(outside, `${route} controls at ${width}px`).toBe(0);
    }
  }
  await page.goto("/seller/products");
  await expect(page.getByLabel("Sort loaded products")).toBeVisible();
  await page.getByLabel("Sort loaded products").selectOption("price-low");
  await expect(page).toHaveURL(/sort=price-low/);
  await noOverflow(page);
  // Isolated fixture screenshots only; never captures login or real accounts.
  const directory = path.resolve("../.local/seller-ui-evidence");
  await mkdir(directory, { recursive: true });
  for (const [name, route, width] of [
    ["products-desktop", "/seller/products", 1366],
    ["orders-mobile", "/seller/orders", 390],
    ["home-desktop", "/seller", 1366],
  ] as const) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(route);
    await expect(page.locator("main h1").first()).toBeVisible();
    if (route === "/seller" || route === "/seller/orders")
      await expect(
        page.getByRole("link", { name: /^View order/ }).first(),
      ).toBeVisible();
    if (route === "/seller/products")
      await expect(
        page.getByRole("heading", { name: "Live Cotton Shirt", exact: true }),
      ).toBeVisible();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: /^(Loading|Checking|Opening|Returning)/i }),
    ).toHaveCount(0);
    await page.screenshot({
      path: path.join(directory, `${info.project.name}-${name}.png`),
      fullPage: true,
    });
  }
});
