// Uses an existing Playwright installation; adds no package dependency.
// Usage: node scripts/test-organizers-ui.mjs /path/to/project-with-playwright
// Test-only app copy: no environment files, proxy/auth shell, remote calls or real users.
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import {
  mkdtemp,
  mkdir,
  copyFile,
  symlink,
  writeFile,
  readFile,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
const root = process.cwd();
const require = createRequire(import.meta.url);
const toolsRoot = path.resolve(process.argv[2] || root);
let playwright;
try {
  playwright = await import(
    require.resolve("@playwright/test", { paths: [toolsRoot] })
  );
} catch {
  throw Error(
    "Provide the path to an existing project with @playwright/test installed. No packages were installed.",
  );
}
playwright = playwright.default ?? playwright;
const temp = await mkdtemp(path.join(tmpdir(), "communityhub-organizers-ui-"));
const port = 3117;
let server, browser;
let checks = 0;
try {
  const tracked = execFileSync("git", ["ls-files", "-z"], {
    cwd: root,
    encoding: "utf8",
  }).split("\0");
  const added = [
    "src/components/manage-organizers.tsx",
    "src/lib/organizer-management.ts",
  ];
  for (const name of new Set([...tracked, ...added])) {
    if (!name || name.startsWith(".env") || name === "src/proxy.ts") continue;
    const target = path.join(temp, name);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(path.join(root, name), target);
  }
  await symlink(
    path.join(root, "node_modules"),
    path.join(temp, "node_modules"),
    "dir",
  );
  await writeFile(
    path.join(temp, "src/app/layout.tsx"),
    `import './globals.css';export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}`,
  );
  const route = path.join(temp, "src/app/organizers-test");
  await mkdir(route, { recursive: true });
  const fixture = (
    await readFile(
      path.join(root, "tests/organizer-management.fixture.tsx"),
      "utf8",
    )
  )
    .replace(
      "../src/components/manage-organizers",
      "@/components/manage-organizers",
    )
    .replace("../src/lib/organizer-management", "@/lib/organizer-management");
  await writeFile(path.join(route, "page.tsx"), fixture);
  let logs = "";
  const start = () => {
    const child = spawn(
      process.execPath,
      [
        path.join(root, "node_modules/next/dist/bin/next"),
        "dev",
        "--webpack",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      { cwd: temp, stdio: ["ignore", "pipe", "pipe"] },
    );
    child.stdout.on("data", (b) => {
      logs += b;
    });
    child.stderr.on("data", (b) => {
      logs += b;
    });
    return child;
  };
  server = start();
  let advisoryRetried = false;
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) {
      if (!advisoryRetried && logs.includes("Retry the same command")) {
        advisoryRetried = true;
        console.warn(
          "Existing Next.js dependency security advisory: review and patch before release. Retrying the same local fixture once; no dependencies changed.",
        );
        server = start();
        continue;
      }
      throw Error("Fixture server exited: " + logs.slice(-1000));
    }
    try {
      const result = await fetch(base + "/organizers-test", {
        signal: AbortSignal.timeout(1000),
      });
      if (result.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  assert.ok(ready, "Local fixture server must start");
  browser = await playwright.chromium.launch({
    channel: process.platform === "darwin" ? "chrome" : undefined,
    headless: true,
  });
  const { expect } = playwright;
  for (const viewport of [
    { width: 1280, height: 900 },
    { width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === base
        ? route.continue()
        : route.abort(),
    );
    await page.goto(base + "/organizers-test");
    await expect(
      page.getByText("bob@example.test", { exact: true }),
    ).toBeVisible();
    checks++;
    await expect(
      page.getByText("alice@example.test", { exact: true }),
    ).toHaveCount(0);
    checks++;
    assert.deepEqual(
      await page.getByLabel("Organizer totals").locator("b").allTextContents(),
      ["1", "1"],
    );
    checks++;
    await page
      .getByLabel("Find users by name or email")
      .fill("alice@example.test");
    await expect(page.getByText("Regular user", { exact: true })).toBeVisible();
    checks++;
    await page
      .getByRole("button", { name: "Grant organizer access", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    checks++;
    await expect(
      page.getByRole("button", { name: "Cancel", exact: true }),
    ).toBeFocused();
    checks++;
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).not.toBeVisible();
    checks++;
    await expect(
      page.getByRole("button", { name: "Grant organizer access", exact: true }),
    ).toBeFocused();
    checks++;
    await page
      .getByRole("button", { name: "Grant organizer access", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirm grant", exact: true })
      .click();
    await expect(
      page.getByText("Organizer access granted.", { exact: false }),
    ).toBeVisible();
    checks++;
    await expect(
      page.getByText("Approved organizer", { exact: true }),
    ).toBeVisible();
    checks++;
    await page
      .getByRole("button", { name: "Revoke organizer access", exact: true })
      .click();
    await expect(
      page.getByText(
        "Existing events, registrations and history will remain intact.",
        { exact: false },
      ),
    ).toBeVisible();
    checks++;
    await page
      .getByRole("button", { name: "Confirm revoke", exact: true })
      .click();
    await expect(page.getByText("Regular user", { exact: true })).toBeVisible();
    checks++;
    await page.getByLabel("Find users by name or email").fill("failure");
    await expect(
      page.getByText("failure@example.test", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Grant organizer access", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirm grant", exact: true })
      .click();
    await expect(page.getByRole("dialog").getByRole("alert")).toHaveText(
      "Fixture backend refused the change.",
    );
    checks++;
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByLabel("Find users by name or email").fill("admin");
    await expect(
      page.getByText("Admin · protected", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Grant organizer access", exact: true }),
    ).toHaveCount(0);
    checks++;
    await expect(
      page.getByRole("button", {
        name: "Revoke organizer access",
        exact: true,
      }),
    ).toHaveCount(0);
    checks++;
    await page
      .getByLabel("Find users by name or email")
      .fill("directory-error");
    await expect(
      page.getByText("Loading members…", { exact: true }),
    ).toBeVisible();
    checks++;
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Fixture directory unavailable." }),
    ).toContainText("Fixture directory unavailable.");
    checks++;
    await expect(
      page.getByRole("button", { name: "Retry list", exact: true }),
    ).toBeVisible();
    checks++;
    await page.getByLabel("Find users by name or email").fill("no-such-user");
    await expect(
      page.getByText("No matching registered users.", { exact: true }),
    ).toBeVisible();
    checks++;
    await page.getByLabel("Find users by name or email").fill("");
    await page
      .getByRole("button", { name: "All registered users", exact: true })
      .click();
    await expect(page.getByText("1–50 of 56", { exact: true })).toBeVisible();
    checks++;
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("51–56 of 56", { exact: true })).toBeVisible();
    checks++;
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    await page.getByLabel("Find users by name or email").fill("carol");
    await expect(
      page.getByText("Pending applicant", { exact: true }),
    ).toBeVisible();
    checks++;
    await page
      .getByRole("button", { name: "Grant organizer access", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirm grant", exact: true })
      .click();
    await expect(
      page.getByText("Approved organizer", { exact: true }),
    ).toBeVisible();
    checks++;
    await page.getByLabel("Find users by name or email").fill("");
    await page
      .getByRole("button", { name: "Approved organizers", exact: true })
      .click();
    await expect(
      page.getByText("bob@example.test", { exact: true }),
    ).toBeVisible();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    checks++;
    await page.screenshot({
      path: `/tmp/communityhub-organizers-${viewport.width}.png`,
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Revoke organizer access", exact: true })
      .first()
      .click();
    await page.screenshot({
      path: `/tmp/communityhub-organizers-dialog-${viewport.width}.png`,
      fullPage: true,
    });
    assert.deepEqual(errors, []);
    checks++;
    await page.close();
  }
  console.log(
    `Organizer UI: ${checks} desktop/mobile fixture checks passed. Screenshots: /tmp/communityhub-organizers-*.png. No remote services used.`,
  );
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await new Promise((resolve) => {
      server.once("exit", resolve);
      setTimeout(resolve, 3000);
    });
  }
  await rm(temp, { recursive: true, force: true });
}
