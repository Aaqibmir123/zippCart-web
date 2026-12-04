import { test, expect, chromium, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { reset, adminLogin, workspaceLogin, noOverflow } from "./helpers";

const execute = promisify(execFile);
const routes = [
  ["shipping", "/admin/shipping"],
  ["overview", "/admin"],
  ["products", "/admin/products"],
  ["stores", "/admin/stores"],
  ["sellers", "/admin/sellers"],
  ["returns", "/admin/support"],
  ["rto", "/admin/shipping/rto"],
  ["earnings", "/admin/earnings"],
  ["reviews", "/admin/reviews"],
  ["notifications", "/admin/notifications"],
  ["settings", "/admin/settings"],
  ["classification", "/admin/products/classification"],
] as const;

async function ready(page: Page) {
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /^(Loading|Checking|Opening|Returning)/i }),
  ).toHaveCount(0);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

// Explicit, repeatable production-build benchmark using the existing isolated
// acceptance backend. No production accounts, provider calls or business writes.
test("authenticated Admin performance inventory", async ({ request }, info) => {
  test.skip(
    !process.env.ADMIN_PERFORMANCE_PHASE ||
      info.project.name !== "desktop-chromium",
    "Run explicitly once in the pinned Chromium context for before/after measurements.",
  );
  test.setTimeout(360000);
  const phase = process.env.ADMIN_PERFORMANCE_PHASE!;
  if (!["before", "after", "after-all"].includes(phase))
    throw new Error("Invalid benchmark phase");
  const pageNames = process.env.ADMIN_PERFORMANCE_PAGES?.split(",");
  const available = [...routes, ["seller-orders", "/seller/orders"]] as const;
  if (pageNames?.some((name) => !available.some(([page]) => page === name)))
    throw new Error("Invalid benchmark page");
  const selectedRoutes = pageNames
    ? available.filter(([name]) => pageNames.includes(name))
    : routes;
  const seller = pageNames?.includes("seller-orders") ?? false;
  if (seller && selectedRoutes.length !== 1)
    throw new Error("Benchmark Seller routes separately from Admin routes.");
  const evidenceName = pageNames ? `${phase}-${pageNames.join("-")}` : phase;
  const directory = path.resolve("../.tmp/admin-performance-evidence");
  await mkdir(directory, { recursive: true });
  await reset(request);
  const profile = await mkdtemp(path.join(tmpdir(), "zippcart-admin-perf-"));
  const context = await chromium.launchPersistentContext(profile, {
    headless: true,
    args: ["--remote-debugging-port=9223"],
    baseURL: "http://localhost:3200",
    viewport: { width: 1365, height: 900 },
  });
  const page = context.pages()[0];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await (seller ? workspaceLogin(page) : adminLogin(page));
    const inventory = [];
    for (const [name, route] of selectedRoutes) {
      const calls: {
        path: string;
        status: number;
        bytes: number;
        durationMs: number;
      }[] = [];
      const pending: Promise<void>[] = [];
      const onResponse = (response: import("@playwright/test").Response) => {
        if (!new URL(response.url()).pathname.startsWith("/api/v1/")) return;
        pending.push(
          (async () => {
            await response.finished();
            const body = await response.body().catch(() => Buffer.alloc(0));
            const timing = response.request().timing();
            calls.push({
              path: new URL(response.url()).pathname,
              status: response.status(),
              bytes: body.length,
              durationMs: Math.round(timing.responseEnd),
            });
          })(),
        );
      };
      page.on("response", onResponse);
      const started = Date.now();
      await page.goto(`http://localhost:3200${route}`);
      await expect(page.locator("main h1").first()).toBeVisible();
      await ready(page);
      await noOverflow(page);
      if (seller)
        await page.screenshot({
          path: path.join(directory, `${evidenceName}-${name}.png`),
          fullPage: true,
        });
      await Promise.all(pending);
      page.off("response", onResponse);
      const assets = await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .filter(
            (entry) =>
              (entry as PerformanceResourceTiming).initiatorType === "script",
          )
          .reduce(
            (sum, entry) =>
              sum + (entry as PerformanceResourceTiming).encodedBodySize,
            0,
          ),
      );
      inventory.push({
        name,
        route,
        readyMs: Date.now() - started,
        scriptBytes: assets,
        calls,
      });
    }
    const lighthouse = [];
    await writeFile(
      path.join(directory, `${evidenceName}-inventory.json`),
      JSON.stringify(
        {
          phase,
          role: seller ? "seller" : "admin",
          productionBuild: true,
          inventory,
        },
        null,
        2,
      ),
    );
    const cli = process.env.ADMIN_LIGHTHOUSE_CLI;
    if (!cli)
      throw new Error(
        "Provide the installed audit-tool CLI path; no application dependency is required.",
      );
    const auditRoutes =
      phase === "after-all" || pageNames ? selectedRoutes : [routes[0]];
    for (const [name, route] of auditRoutes) {
      for (let run = 1; run <= (phase === "after-all" ? 1 : 3); run++) {
        const output = path.join(
          directory,
          `${evidenceName}-${name}-lighthouse-${run}.json`,
        );
        await execute(
          process.execPath,
          [
            cli,
            `http://localhost:3200${route}`,
            "--port=9223",
            "--hostname=127.0.0.1",
            "--only-categories=performance",
            "--disable-storage-reset",
            "--output=json",
            `--output-path=${output}`,
          ],
          { timeout: 90000, windowsHide: true, maxBuffer: 1024 * 1024 },
        );
        const report = JSON.parse(await readFile(output, "utf8"));
        if (new URL(report.finalDisplayedUrl).pathname !== route)
          throw new Error(`Audit did not reach authenticated ${name}`);
        lighthouse.push({
          name,
          route,
          score: Math.round(report.categories.performance.score * 100),
          lcpMs: report.audits["largest-contentful-paint"].numericValue,
          fcpMs: report.audits["first-contentful-paint"].numericValue,
          tbtMs: report.audits["total-blocking-time"].numericValue,
          cls: report.audits["cumulative-layout-shift"].numericValue,
          speedIndexMs: report.audits["speed-index"].numericValue,
        });
      }
    }
    expect(errors).toEqual([]);
    const result = {
      phase,
      browser: info.project.name,
      productionBuild: true,
      role: seller ? "seller" : "admin",
      backend: "existing isolated acceptance fixtures",
      inventory,
      lighthouse,
    };
    await writeFile(
      path.join(directory, `${evidenceName}.json`),
      JSON.stringify(result, null, 2),
    );
    console.log(
      JSON.stringify({ phase, lighthouse, routes: inventory.length }),
    );
  } finally {
    await context.close();
    const target = path.resolve(profile);
    if (
      path.dirname(target) !== path.resolve(tmpdir()) ||
      !path.basename(target).startsWith("zippcart-admin-perf-")
    )
      throw new Error("Unexpected owned browser profile path");
    await rm(target, { recursive: true, force: true, maxRetries: 3 });
  }
});
