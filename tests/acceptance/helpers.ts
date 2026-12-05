import { expect, type Page, type APIRequestContext } from "@playwright/test";

export type Fixture = Record<string, string>;

export async function pickProductType(
  page: Page,
  label: string,
  search: string,
  option = search,
) {
  await page.getByRole("combobox", { name: label, exact: true }).fill(search);
  await page.getByRole("option", { name: option, exact: true }).click();
}

// Existing binary-media boundary stays offline; product saves still exercise
// the real application against the isolated acceptance database.
export async function productPhotoFixture(page: Page, photo: string) {
  const photoUrl = `https://res.cloudinary.com/packaging-test/image/upload/q_auto/v1/zippcart/product/${"a".repeat(64)}.jpg`;
  await page.route("**/api/v1/media/products", (route) =>
    route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: {
        "Access-Control-Allow-Origin": "http://localhost:3200",
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
      body: JSON.stringify({ url: photoUrl }),
    }),
  );
  await page.route("https://res.cloudinary.com/packaging-test/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/jpeg",
      body: Buffer.from(photo.split(",")[1], "base64"),
    }),
  );
  await page.route("**/api/v1/seller/products", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const body = route.request().postDataJSON();
    expect(body.images).toEqual([photoUrl]);
    await route.continue({
      postData: JSON.stringify({ ...body, images: [photo] }),
    });
  });
}
export async function control(
  request: APIRequestContext,
  path: string,
  method = "GET",
) {
  const response = await request.fetch(`http://127.0.0.1:4501${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.WEB_TEST_CONTROL_TOKEN}` },
  });
  expect(response.status(), "Isolated test control request").toBe(200);
  return response.json();
}
export async function reset(request: APIRequestContext): Promise<Fixture> {
  return control(request, "/reset", "POST");
}
export async function adminLogin(page: Page) {
  await page.goto("/login");
  await page
    .getByLabel("Mobile Number", { exact: true })
    .fill(process.env.WEB_TEST_ADMIN_PHONE!);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.WEB_TEST_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Login", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole("heading", { name: "Business overview", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /^(Loading|Checking|Opening|Returning)/i }),
  ).toHaveCount(0);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}
export async function workspaceLogin(
  page: Page,
  phone = process.env.WEB_TEST_SELLER_PHONE!,
  secret?: string,
) {
  const password =
    secret ??
    (phone === process.env.WEB_TEST_ADMIN_PHONE
      ? process.env.WEB_TEST_ADMIN_PASSWORD!
      : phone === process.env.WEB_TEST_APPLICANT_PHONE
        ? process.env.WEB_TEST_APPLICANT_PASSWORD!
        : process.env.WEB_TEST_SELLER_PASSWORD!);
  await page.goto("/login");
  await page.getByLabel("Mobile Number", { exact: true }).fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Login", exact: true }).click();
  await expect(page).toHaveURL(
    /\/(seller|admin)(\/application)?$|\/account\/password$/,
  );
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /^(Loading|Checking|Opening|Returning)/i }),
  ).toHaveCount(0);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}
export async function customerOtpLogin(page: Page, phone: string) {
  expect(
    (await api(page, "/auth/otp/request", "POST", { phone })).status(),
  ).toBe(202);
  const { code } = await control(page.request, "/otp");
  const result = await api(page, "/auth/otp/verify", "POST", { phone, code });
  expect(result.status()).toBe(200);
  return result.json();
}
export async function api(
  page: Page,
  path: string,
  method = "GET",
  data?: unknown,
) {
  // Keep the exact hostname used by the browser API root. Cookies are
  // host-only, so 127.0.0.1 and localhost do not share the workspace session.
  return page.request.fetch(`http://localhost:4500/api/v1${path}`, {
    method,
    data,
    headers: { Origin: "http://localhost:3200" },
  });
}
export async function confirm(page: Page, title: string) {
  const dialog = page.getByRole("dialog", { name: title });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button").last().click();
  await expect(dialog).not.toBeVisible();
}
export async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
}
