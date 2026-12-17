import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const scope = "year=2026-2027&branch=AIDS&semester=5&subject=AISA";
const example = {
  id: "revision-1", subject_name: "AISA", title: "AISA Unit 1.pdf", category: "ppt",
  file_url: "https://drive.google.com/file/d/example/view",
};

test.beforeEach(async ({ context }) => {
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== "127.0.0.1") return route.abort();
    if (url.pathname === "/api/resources/list") {
      return route.fulfill({ json: { resources: [example] } });
    }
    if (url.pathname.startsWith("/api/")) return route.fulfill({ json: {} });
    return route.continue();
  });
});

for (const width of [320, 390, 820, 1440, 1920]) {
  test(`study desk and Vault at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width % 3 ? "dark" : "light", reducedMotion: "reduce" });
    await page.goto("/");
    const library = page.getByRole("link", { name: /Resource Vault Your course library/ });
    await expect(library).toBeInViewport();
    await expect(page.getByRole("button", { name: "Search files, subjects and tools" })).toBeInViewport();
    await page.evaluate(() => document.fonts.ready);
    if (width === 390 || width === 1440) {
      if (width === 390) {
        await expect(library).toHaveCSS("height", "176px");
        await expect(library).toHaveCSS("width", "358px");
        await expect(library.locator("strong")).toHaveText("Your course library");
      }
      // At phone size, Linux Chromium rasterizes the label and title differently.
      const platform = width === 390 && process.platform === "linux" ? "-linux" : "";
      await expect(library).toHaveScreenshot(`reading-cover-${width}${platform}.png`, { maxDiffPixelRatio: 0.025 });
    }
    await page.screenshot({ path: info.outputPath("home.png") });
    await page.goto(`/resources?${scope}`);
    const file = page.getByRole("button", { name: "Open AISA Unit 1" });
    await expect(file).toBeVisible();
    const box = await file.boundingBox();
    if (width === 390) expect(box!.y).toBeLessThan(400);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath("vault.png") });
  });
}

test("search keeps keyboard focus and returns to its trigger", async ({ page }) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Search files, subjects and tools" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Command palette" });
  const input = dialog.getByRole("textbox");
  await input.fill("AISA");
  await page.keyboard.press("Tab");
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("the glass cursor follows real controls and draws custom text beam over inputs", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.getByRole("complementary", { name: "Primary Navigation" })).toBeVisible();
  const cursor = page.locator(".glass-cursor");
  const shape = cursor.locator(".glass-cursor-shape");
  const trigger = page.getByRole("button", { name: "Search files, subjects and tools" });
  const cover = page.locator(".reading-cover");

  await page.mouse.move(1420, 30);
  await expect(cursor).toHaveAttribute("data-state", "dot");
  await expect(shape).toHaveCSS("width", "6px");
  const collapse = page.getByRole("button", { name: "Collapse sidebar" });
  await collapse.hover();
  await expect(collapse).toHaveAttribute("data-glass-cursor-active", "");
  await expect(cursor).not.toHaveCSS("clip-path", "none");
  await trigger.hover();
  await expect(trigger).toHaveAttribute("data-glass-cursor-active", "");
  await expect(cursor).toHaveAttribute("data-state", "snapped");
  const snappedWidth = (await trigger.boundingBox())!.width + 12;
  await expect.poll(() => shape.evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(snappedWidth, 1);

  await cover.locator("strong").hover();
  await expect(cover).toHaveAttribute("data-glass-cursor-active", "");
  await expect(trigger).not.toHaveAttribute("data-glass-cursor-active", "");
  await page.mouse.wheel(0, 500);
  await expect(cover).not.toHaveAttribute("data-glass-cursor-active", "");

  await trigger.focus();
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Command palette" });
  const field = dialog.getByRole("textbox");
  await field.hover();
  await expect(cursor).toBeVisible();
  await expect(cursor).toHaveAttribute("data-state", "text");
  await expect(field).toHaveCSS("cursor", "none");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();

  await trigger.hover();
  await expect(cursor).toHaveAttribute("data-state", "snapped");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(cursor).toBeHidden();
  await expect(trigger).not.toHaveAttribute("data-glass-cursor-active", "");
});

test("the glass cursor bridges file gutters and follows a stationary mouse through scroll reversals", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const resources = Array.from({ length: 16 }, (_, i) => ({
    ...example, id: "unit-" + i, title: "AISA Unit " + (i + 1) + ".pdf",
  }));
  await page.route("**/api/resources/list?*", route => route.fulfill({ json: { resources } }));
  await page.goto(`/resources?${scope}`);
  const files = page.locator(".file-entry-open");
  const first = files.nth(1);
  await first.hover();
  await expect(first).toHaveAttribute("data-glass-cursor-active", "");
  const cursor = page.locator(".glass-cursor");
  await expect(cursor).toHaveCSS("--cursor-rim-opacity", "1.000");
  const states = await first.evaluate(async element => {
    const layer = document.querySelector<HTMLElement>(".glass-cursor")!;
    const row = element.getBoundingClientRect();
    const next = element.closest(".file-cell")!.nextElementSibling!.querySelector(".file-entry-open")!;
    const pitch = next.getBoundingClientRect().y - row.y;
    const history = [];
    const start = window.scrollY;
    for (const step of [.5, 1, 1.5, 2, 1.5, 1, .5, 0]) {
      window.scrollTo({ top: start + pitch * step, behavior: "instant" });
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      history.push(layer.dataset.state);
    }
    return history;
  });
  expect(states).toEqual(Array(8).fill("snapped"));
  await expect(first).toHaveAttribute("data-glass-cursor-active", "");
  await page.mouse.wheel(0, 150);
  await expect(files.nth(3)).toHaveAttribute("data-glass-cursor-active", "");
  await page.mouse.wheel(0, -150);
  await expect(first).toHaveAttribute("data-glass-cursor-active", "");
  await page.locator(".vault-library summary").hover();
  await expect(page.locator(".vault-library summary")).toHaveAttribute("data-glass-cursor-active", "");
});

test("the glass cursor covers unmarked controls and hides native cursors everywhere", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.getByRole("complementary", { name: "Primary Navigation" })).toBeVisible();
  await page.evaluate(() => {
    const fixture = document.createElement("section");
    fixture.dataset.testid = "cursor-fixture";
    fixture.style.cssText = "position:fixed;top:20px;right:20px;z-index:100;display:grid;gap:8px;padding:12px;";
    fixture.innerHTML = `
      <div class="focus-mode-active"><button>Raw button</button></div>
      <a href="/resources">Raw link</a>
      <div class="cursor-pointer">Clickable row</div>
      <label><input type="checkbox">Toggle option</label>
      <div style="cursor:grab">Pan surface</div>
      <p>Selectable paragraph copy</p>
      <button disabled>Disabled button</button>
      <dialog aria-label="Native fixture"><button>Dialog action</button></dialog>
    `;
    document.body.append(fixture);
    window.addEventListener("pointerover", (event) => {
      if (event.target instanceof Element && fixture.contains(event.target)) {
        fixture.dataset.entryCursor = getComputedStyle(event.target).cursor;
      }
    });
  });

  const cursor = page.locator(".glass-cursor");
  const fixture = page.getByTestId("cursor-fixture");
  const controls = [
    fixture.getByRole("button", { name: "Raw button" }),
    fixture.getByRole("link", { name: "Raw link" }),
    fixture.getByText("Clickable row"),
    fixture.getByText("Toggle option"),
  ];
  for (const control of controls) {
    await control.hover();
    await expect(fixture).toHaveAttribute("data-entry-cursor", "none");
    await expect(control).toHaveAttribute("data-glass-cursor-active", "");
    await expect(cursor).toHaveAttribute("data-state", "snapped");
  }

  const pan = fixture.getByText("Pan surface");
  await pan.hover();
  await expect(pan).toHaveCSS("cursor", "none");
  await expect(cursor).toHaveAttribute("data-state", "pointer");
  await page.mouse.down();
  await expect(cursor).toHaveAttribute("data-pressed", "");
  await page.mouse.up();
  await expect(cursor).not.toHaveAttribute("data-pressed", "");

  const prose = fixture.getByText("Selectable paragraph copy");
  await prose.hover();
  await expect(prose).toHaveCSS("cursor", "none");
  await expect(cursor).toHaveAttribute("data-state", "text");

  const disabledButton = fixture.getByRole("button", { name: "Disabled button" });
  await disabledButton.hover();
  await expect(disabledButton).toHaveCSS("cursor", "none");
  await expect(cursor).toBeVisible();
  await expect(cursor).toHaveAttribute("data-state", "pointer");
  await expect(cursor).toHaveAttribute("data-disabled", "");
  await page.keyboard.press("Escape");
  await expect(cursor).toBeVisible();

  const dialog = fixture.locator("dialog");
  await dialog.evaluate((element: HTMLDialogElement) => element.showModal());
  const action = dialog.getByRole("button", { name: "Dialog action" });
  await action.hover();
  await expect(action).toHaveCSS("cursor", "none");
  await expect(dialog.locator(".glass-cursor")).toHaveAttribute("data-state", "snapped");
  const center = (await action.boundingBox())!;
  await expect.poll(async () => {
    const rim = (await dialog.locator(".glass-cursor-shape").boundingBox())!;
    return Math.abs(rim.x + rim.width / 2 - center.x - center.width / 2);
  }).toBeLessThan(1);
});

test("the installed phone shell reserves dock space and separates Workspace from More", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-installed-app", "");
  await expect(page.locator("footer")).toBeHidden();

  const dock = page.getByRole("navigation", { name: "Primary", exact: true });
  await expect(dock).toBeVisible();
  const canBlur = await page.evaluate(() => CSS.supports("backdrop-filter", "blur(1px)") &&
    !matchMedia("(prefers-reduced-transparency: reduce), (forced-colors: active)").matches);
  if (canBlur) await expect(dock).toHaveCSS("backdrop-filter", /blur\(/);
  const dockTop = (await dock.boundingBox())!.y;
  const clearance = await page.locator("main").evaluate((main) => Number.parseFloat(getComputedStyle(main).paddingBottom));
  expect(clearance).toBeGreaterThanOrEqual(720 - dockTop);

  const workspaceTrigger = page.getByRole("button", { name: "Workspace", exact: true });
  await workspaceTrigger.click();
  const workspace = page.getByRole("dialog", { name: "Workspace" });
  await expect(workspace.getByLabel("Academic year")).toBeVisible();
  await expect(workspace.getByLabel("Branch")).toBeVisible();
  await expect(workspace.getByLabel("Semester")).toBeVisible();
  await workspace.getByLabel("Semester").selectOption("4");
  await expect(page).toHaveURL(/semester=4/);
  await page.keyboard.press("Escape");
  await expect(workspace).toBeHidden();
  await expect(workspaceTrigger).toBeFocused();

  await dock.getByRole("button", { name: "More" }).click();
  const more = page.getByRole("dialog", { name: "More" });
  await expect(more.getByRole("link", { name: "GPA Calculator" })).toBeVisible();
  await expect(more.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  await expect(more.getByRole("link", { name: "Delete account" })).toHaveAttribute("href", "/account/delete");
  await page.keyboard.press("Escape");
  await expect(dock.getByRole("button", { name: "More" })).toBeFocused();
});

test("returning reader uses the file's saved semester and page", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("utility_recent_resources", JSON.stringify([{
    id: "stored-file", title: "Systems", subject_name: "OS", branch: "CSE",
    academic_year: "2025-2026", semester: 3, page: 8, viewedAt: 42,
  }])));
  await page.goto("/");
  const link = page.getByRole("link", { name: /Continue reading Systems/ });
  await expect(link).toHaveAttribute("href", /branch=CSE&semester=3&subject=OS&view=stored-file&page=8/);
});

test("sign-in prioritizes its form and preserves the return path", async ({ page }) => {
  await page.goto("/planner");
  await expect(page).toHaveURL(/login\?redirectTo=%2Fplanner/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create account", exact: true })).toHaveCount(1);
});

for (const theme of ["light", "dark"] as const) {
  test(`study desk accessibility in ${theme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Your study desk." })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).include(".desk-heading").include(".desk-grid").analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);
  });
}

async function signInFixture(page: Page, admin: boolean) {
  // Only the local CI build uses this placeholder Firebase project.
  const uid = "ui-test-student";
  const email = "student@example.invalid";
  const tokenPart = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const iat = Math.floor(Date.now() / 1000);
  const token = [tokenPart({ alg: "none" }), tokenPart({ sub: uid, user_id: uid, iat, exp: iat + 3600, auth_time: iat }), "fixture"].join(".");
  await page.route("https://identitytoolkit.googleapis.com/**", (route) =>
    route.fulfill({ json: { users: [{ localId: uid, email, emailVerified: true }] } }));
  await page.route("**/api/admin/me", (route) => route.fulfill({ json: { isAdmin: admin, email } }));
  await page.addInitScript(({ uid, email, token }) => {
    localStorage.setItem("firebase:authUser:placeholder:[DEFAULT]", JSON.stringify({
      uid, email, emailVerified: true, isAnonymous: false, providerData: [], apiKey: "placeholder",
      appName: "[DEFAULT]", stsTokenManager: { refreshToken: "fixture", accessToken: token, expirationTime: Date.now() + 3600000 },
    }));
  }, { uid, email, token });
}

test("private notes open on mobile and keep a draft when the server is offline", async ({ page }) => {
  await signInFixture(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/notes");
  await page.getByRole("button", { name: "New note" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Revision");
  await page.getByLabel("Note", { exact: true }).fill("Read unit two");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByRole("status").filter({ hasText: /device|sync/i }).first()).toBeVisible();
  await page.getByRole("button", { name: "Back to notes" }).click();
  await expect(page.getByRole("button", { name: /Revision/ })).toBeVisible();
});

test("admin overview is available to a fixture administrator", async ({ page }) => {
  await signInFixture(page, true);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admin", exact: true })).toBeVisible();
});

test("student tools keep their navigation and render at phone width", async ({ page }) => {
  await signInFixture(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/planner", "/srs", "/ask", "/clipboard", "/qa", "/community", "/profile"]) {
    await page.goto(path);
    await expect(page.getByRole("navigation", { name: "Primary", exact: true })).toBeVisible();
    await expect(page.locator("#main-content")).not.toContainText("Checking your session…");
    await expect(page).not.toHaveURL(/login/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390);
  }
});

test("reader reuses verified bytes and switches files without losing the subject", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Fixture generation uses Chromium PDF printing");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.setContent("<h1>Unit one</h1><p style='break-before:page'>Revision</p>");
  const pdf = await page.pdf();
  const native = { kind: "pdf", ext: "pdf", bytes: pdf.length, hash: "a".repeat(32) };
  const file = { ...example, native };
  await context.route("**/api/resources/list?*", route => route.fulfill({
    json: { resources: [file, { ...file, title: "AISA Unit 2.pdf", id: "revision-2" }] },
  }));
  let reads = 0;
  await context.route("**/r/*/*.pdf", async route => {
    reads++;
    await route.fulfill({
      status: 206, body: pdf, contentType: "application/pdf",
      headers: {
        "access-control-allow-origin": "*",
        "access-control-expose-headers": "Content-Range",
        "content-range": `bytes 0-${pdf.length - 1}/${pdf.length}`,
      },
    });
  });
  await page.goto(`/resources?${scope}`);
  const open = page.getByRole("button", { name: "Open AISA Unit 1" });
  await open.click();
  const canvas = page.locator(".pdf-scroll canvas").first();
  await expect(canvas).toBeVisible();
  const toolbar = page.locator(".pdf-toolbar");
  await expect(toolbar.getByRole("button", { name: "Zoom in" })).toBeInViewport();
  await expect(toolbar.getByRole("button", { name: "Find in document" })).toBeInViewport();
  expect(await toolbar.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(Math.ceil((await toolbar.boundingBox())!.width));
  await toolbar.getByRole("button", { name: "Next page" }).click();
  await expect.poll(() => page.locator(".pdf-scroll").evaluate((element) =>
    element.scrollTop > 0 && element.scrollHeight - element.clientHeight - element.scrollTop <= 1,
  )).toBe(true);
  const pageNumber = toolbar.getByRole("textbox", { name: "Page number" });
  await expect(pageNumber).toHaveValue("2");
  await toolbar.getByRole("button", { name: "Previous page" }).click();
  await expect(pageNumber).toHaveValue("1");
  await expect.poll(async () => (await canvas.boundingBox())?.width).toBeLessThanOrEqual(390);
  await expect(page.getByText("Indexing…")).toHaveCount(0);
  await page.getByRole("button", { name: "Close viewer" }).click();
  await expect(canvas).toHaveCount(0);
  await open.click();
  await expect(canvas).toBeVisible();
  expect(reads).toBe(1);
  await page.getByRole("button", { name: "Switch files" }).click();
  await page.getByRole("searchbox", { name: "Filter files" }).fill("Unit 2");
  await page.getByRole("button", { name: "AISA Unit 2", exact: true }).click();
  await expect(page.getByRole("dialog", { name: /AISA Unit 2/ })).toBeVisible();
  await page.goBack();
  await expect(canvas).toHaveCount(0);
  await expect(open).toBeVisible();
  await expect(page).not.toHaveURL(/view=/);
});

test("custom glass cursor covers every route, rendered PDF text layer, and unclipped header pill", async ({ page, context, browserName }, info) => {
  test.skip(browserName !== "chromium", "Fixture generation uses Chromium PDF printing");
  await signInFixture(page, false);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });

  await page.setContent("<h1>Study Guide Title</h1><p style='margin-top:40px'>Selectable syllabus paragraph</p>");
  const pdf = await page.pdf();
  const native = { kind: "pdf", ext: "pdf", bytes: pdf.length, hash: "b".repeat(32) };
  const file = { ...example, native };
  await context.route("**/api/resources/list?*", (route) => route.fulfill({ json: { resources: [file] } }));
  await context.route("**/r/*/*.pdf", (route) => route.fulfill({
    status: 206, body: pdf, contentType: "application/pdf",
    headers: {
      "access-control-allow-origin": "*",
      "access-control-expose-headers": "Content-Range",
      "content-range": `bytes 0-${pdf.length - 1}/${pdf.length}`,
    },
  }));

  const routes = [
    "/", "/resources?" + scope, "/syllabus", "/ask", "/planner",
    "/srs", "/clipboard", "/qa", "/videos", "/timer",
    "/gpa", "/mit-wpu", "/visualize", "/visualize/bfs", "/campus", "/profile",
  ];
  for (const path of routes) {
    await page.goto(path);
    await expect(page.locator("#main-content")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-glass-cursor-ready", "");
    const leaked = await page.evaluate(() =>
      Array.from(document.querySelectorAll("*:not(iframe)")).filter(
        (el) => getComputedStyle(el).cursor !== "none",
      ).length,
    );
    expect(leaked, `native cursor leaked on ${path}`).toBe(0);
  }

  // Verify unclipped Utility OS pill in SidebarDock
  await page.goto("/");
  const osBadge = page.locator("aside.shell-island").getByText("OS", { exact: true });
  await expect(osBadge).toBeVisible();
  const badgeRect = await osBadge.boundingBox();
  const parentOverflowClip = await osBadge.evaluate((el) => {
    const p = el.parentElement!;
    return el.getBoundingClientRect().top < p.getBoundingClientRect().top ||
      el.getBoundingClientRect().bottom > p.getBoundingClientRect().bottom;
  });
  expect(badgeRect!.height).toBeGreaterThanOrEqual(18);
  expect(parentOverflowClip).toBe(false);

  // Vault rows snap to the open action. PDF text keeps its selection beam.
  await page.goto(`/resources?${scope}`);
  const cursor = page.locator(".glass-cursor");
  const openBtn = page.getByRole("button", { name: "Open AISA Unit 1" });
  await expect(openBtn).toBeVisible();
  await openBtn.hover();
  await expect(openBtn).toHaveAttribute("data-glass-cursor-active", "");
  await expect(cursor).toHaveAttribute("data-state", "snapped");

  await openBtn.click();
  const toolbar = page.locator(".pdf-toolbar");
  await expect(toolbar).toBeVisible();
  const textSpan = page.locator(".pdf-text-layer span").first();
  await expect(textSpan).toBeVisible();
  await textSpan.hover();
  await expect(cursor).toHaveAttribute("data-state", "text");
  await expect(textSpan).toHaveCSS("cursor", "none");

  const pageInput = toolbar.getByRole("textbox", { name: "Page number" });
  await pageInput.hover();
  await expect(cursor).toHaveAttribute("data-state", "text");
  const zoomIn = toolbar.getByRole("button", { name: "Zoom in" });
  await zoomIn.hover();
  await expect(cursor).toHaveAttribute("data-state", "snapped");
  await page.screenshot({ path: info.outputPath("desktop-pdf-toolbar.png") });
});
