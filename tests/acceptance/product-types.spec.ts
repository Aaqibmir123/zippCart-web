import { test, expect } from "./test";
import {
  reset,
  api,
  adminLogin,
  workspaceLogin,
  noOverflow,
  pickProductType as pickType,
} from "./helpers";

test("Searchable types preserve Seller edits, Admin approval, category scope and reusable choices", async ({
  page,
  request,
}) => {
  const data = await reset(request);
  await adminLogin(page);
  async function category(name: string, parentId?: string, extra = {}) {
    const response = await api(page, "/admin/categories", "POST", {
      name,
      ...(parentId ? { parentId } : { legacyCategory: name }),
      ...extra,
    });
    expect(response.status()).toBe(201);
    return (await response.json()).category.id as string;
  }
  const fashion = await category("Fashion"),
    beauty = await category("Beauty");
  const men = await category("Men", fashion, { customerPosition: 0 });
  const women = await category("Women", fashion, { customerPosition: 1 });
  const clothing = await category("Clothing", men);
  await category("Shirt", clothing);

  await page.context().clearCookies();
  await workspaceLogin(page);
  await page.goto(`/seller/products/${data.productId}/edit`);
  await page
    .getByLabel("I know the correct customer category", { exact: true })
    .check();
  await page
    .getByLabel("Who is this product for?", { exact: true })
    .selectOption(men);
  await pickType(page, "Men: product type", "cloth", "Clothing");
  await pickType(page, "Clothing: product type", "shirt", "Shirt");
  await expect(
    page.getByRole("combobox", { name: "Clothing: product type", exact: true }),
  ).toHaveValue("Shirt");
  await pickType(
    page,
    "Clothing: product type",
    "missing",
    "Other – Add product type",
  );
  await page.getByLabel("New product type", { exact: true }).fill("  SHIRT  ");
  await expect(
    page.getByText(
      "This product type already exists. Select the existing option.",
      { exact: true },
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Use existing Shirt", exact: true })
    .click();
  await pickType(
    page,
    "Clothing: product type",
    "cargo",
    "Other – Add product type",
  );
  await page
    .getByLabel("New product type", { exact: true })
    .fill("  Cargo   Pants  ");
  await page.getByLabel("New product type", { exact: true }).press("Tab");
  await expect(
    page.getByLabel("New product type", { exact: true }),
  ).toHaveValue("Cargo Pants");
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await noOverflow(page);
  }
  await page
    .getByRole("button", { name: "Update Product", exact: true })
    .click();
  await expect(page).toHaveURL(/\/seller\/products(?:\?saved=updated)?$/);
  const submitted = (
    await (await api(page, `/seller/products/${data.productId}`)).json()
  ).product;
  expect(submitted.productTypeRequest).toEqual({
    parentId: clothing,
    name: "Cargo Pants",
  });
  expect(submitted.moderationStatus).toBe("pending");
  expect(
    (await (await api(page, "/products/taxonomy")).json()).categories.some(
      (node: { name: string }) => node.name === "Cargo Pants",
    ),
  ).toBe(false);
  await page.goto(`/seller/products/${data.productId}/edit`);
  await expect(
    page.getByLabel("New product type", { exact: true }),
  ).toHaveValue("Cargo Pants");

  await page.context().clearCookies();
  await adminLogin(page);
  await page.goto(`/admin/products/${data.productId}`);
  await expect(
    page.getByLabel("New product type", { exact: true }),
  ).toHaveValue("Cargo Pants");
  await page.getByLabel("Confirm customer placement", { exact: true }).check();
  await page
    .getByRole("button", { name: "Approve reviewed version", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Approve reviewed version", exact: true }),
  ).toHaveCount(0);
  const taxonomy = (await (await api(page, "/products/taxonomy")).json())
    .categories;
  const cargo = taxonomy.filter(
    (node: { parentId: string; name: string }) =>
      node.parentId === clothing && node.name === "Cargo Pants",
  );
  expect(cargo).toHaveLength(1);
  const correct = (
    await (
      await api(page, `/products?search=Cargo%20Pants&categoryId=${men}`)
    ).json()
  ).products;
  expect(
    correct.some((product: { id: string }) => product.id === data.productId),
  ).toBe(true);
  expect(
    (
      await (
        await api(page, `/products?search=Cargo%20Pants&categoryId=${women}`)
      ).json()
    ).total,
  ).toBe(0);

  await page.goto(`/admin/products/${data.pendingProductId}`);
  await page
    .getByLabel("Placement catalog", { exact: true })
    .selectOption("Beauty");
  await page
    .getByLabel("I know the correct customer category", { exact: true })
    .check();
  await pickType(
    page,
    "Beauty: product type",
    "serum",
    "Other – Add product type",
  );
  await page.getByLabel("New product type", { exact: true }).fill("Face Serum");
  await page.getByLabel("Confirm customer placement", { exact: true }).check();
  await page
    .getByRole("button", { name: "Approve reviewed version", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Approve reviewed version", exact: true }),
  ).toHaveCount(0);
  expect(
    (
      await (
        await api(page, `/products?search=Face%20Serum&categoryId=${beauty}`)
      ).json()
    ).total,
  ).toBe(1);
  await noOverflow(page);

  await page.context().clearCookies();
  await workspaceLogin(page);
  await page.goto("/seller/products/new");
  await page.getByLabel("Category", { exact: true }).selectOption("Fashion");
  await page
    .getByLabel("Who is this product for?", { exact: true })
    .selectOption(men);
  await pickType(page, "Men: product type", "cloth", "Clothing");
  await pickType(page, "Clothing: product type", "cargo", "Cargo Pants");
  await expect(
    page.getByLabel("New product type", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Clothing: product type", exact: true }),
  ).toHaveValue("Cargo Pants");
  await noOverflow(page);
});
