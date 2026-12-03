// Local, disposable browser fixtures: never connects to a client database.
// Builds an isolated development copy before starting the browser.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm, cp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createFrontendApp } from "../server/app.js";
import { build } from "vite";

const root = path.resolve(import.meta.dirname, "../..");
const profile = await mkdtemp(path.join(os.tmpdir(), "nielsen-admin-qa-"));
const qaDist = path.join(profile, "site");
await build({
  root: path.join(root, "frontend"),
  configFile: path.join(root, "frontend/vite.config.js"),
  mode: "development",
  logLevel: "error",
  build: { outDir: path.join(qaDist, "static/react") },
});
await cp(path.join(root, "frontend/public"), qaDist, {
  recursive: true,
  filter: (source) =>
    source !== path.join(root, "frontend/public/static/react"),
});
await cp(path.join(root, "frontend/src/assets"), path.join(qaDist, "static"), {
  recursive: true,
});
const ids = [
  "507f1f77bcf86cd799439001",
  "507f1f77bcf86cd799439002",
  "507f1f77bcf86cd799439003",
];
const user = {
  id: "507f1f77bcf86cd799439009",
  username: "review-admin",
  role: "admin",
};
const apps = ["uniforms", "sandgate-seniors", "revolution-rumble"].map(
  (moduleKey, index) => ({
    id: ids[index],
    moduleKey,
    name: ["Uniform Shop", "Sandgate Seniors", "Revolution Rumble"][index],
    enabled: true,
    ready: true,
    icon: "bi-window",
    href: `/clientportal/website-admin?app=${ids[index]}`,
  }),
);
const sale = {
  _id: "507f1f77bcf86cd799439011",
  category: "Shirts",
  size: "8",
  months: ["Nov-26"],
  sales: [4],
};
const product = {
  _id: "507f1f77bcf86cd799439012",
  name: "School shirt",
  category: "Shirts",
  size: "8",
  price: 25,
  stockOnHand: 10,
  stockInWarehouse: 20,
  active: true,
};
const writes = [];
const fixture = express();
fixture.use(express.json());
fixture.use((req, res) => {
  if (
    req.path.startsWith("/clientportal/api/apps/") &&
    !["GET", "HEAD"].includes(req.method)
  ) {
    assert.equal(
      req.get("x-csrf-token"),
      "qa-token",
      `${req.method} ${req.path} retains CSRF protection`,
    );
    writes.push({ path: req.path, body: req.body, method: req.method });
  }
  if (req.path === "/csrf-token") return res.json({ csrfToken: "qa-token" });
  if (req.path.endsWith("/auth/me")) return res.json({ user });
  if (req.path === "/clientportal/api/apps") return res.json({ apps });
  if (req.path.endsWith("/apps/catalog")) return res.json({ modules: apps });
  if (req.path.endsWith("/admin/clients")) return res.json({ clients: [] });
  if (req.path.includes("/push/"))
    return res.json({ config: { enabled: false }, subscribed: false });
  if (req.path.endsWith("/dashboard")) return res.json({ monthlySeries: [] });
  if (req.path.endsWith("/sales")) return res.json([sale]);
  if (req.path.endsWith("/add-month"))
    return res.json({ ...sale, months: [...sale.months, req.body.month] });
  if (req.path.includes("/pos/products")) return res.json([product]);
  if (req.path.includes("/pos/orders")) return res.json([]);
  if (req.path.endsWith("/auth/users")) return res.json([]);
  if (req.path.endsWith("/auth/audit-logs")) return res.json([]);
  if (req.path.endsWith("/notices")) return res.json([]);
  if (req.path.endsWith("/timetable"))
    return res.json([{ day: "Monday", hours: "9 am", activities: "Bowls" }]);
  if (req.path.endsWith("/tournaments")) return res.json([]);
  return res.json({});
});
const listen = (app) =>
  new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => resolve(server));
  });
const backend = await listen(fixture);
const frontend = await listen(
  createFrontendApp({
    documentDirectory: qaDist,
    backendUrl: `http://127.0.0.1:${backend.address().port}`,
  }),
);
const base = `http://127.0.0.1:${frontend.address().port}`;
const browser = spawn(
  process.env.EDGE_BINARY ||
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--disable-background-networking",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { windowsHide: true, stdio: "ignore" },
);
let socket;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(work, description) {
  for (let i = 0; i < 100; i++) {
    try {
      const result = await work();
      if (result) return result;
    } catch {}
    await delay(100);
  }
  throw new Error(`Timed out: ${description}`);
}
try {
  const port = await until(
    async () =>
      (await readFile(path.join(profile, "DevToolsActivePort"), "utf8")).split(
        "\n",
      )[0],
    "browser startup",
  );
  const targets = await (
    await fetch(`http://127.0.0.1:${port}/json/list`)
  ).json();
  socket = new WebSocket(
    targets.find((target) => target.type === "page").webSocketDebuggerUrl,
  );
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let sequence = 0;
  const pending = new Map();
  const errors = [];
  socket.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.method === "Runtime.exceptionThrown")
      errors.push(
        data.params.exceptionDetails.exception?.description ||
          data.params.exceptionDetails.text,
      );
    if (data.id) {
      const task = pending.get(data.id);
      pending.delete(data.id);
      data.error ? task.reject(data.error) : task.resolve(data.result);
    }
  };
  const command = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 10000);
      pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const result = await command("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  const inFrame = (expression) =>
    evaluate(
      `(() => { const w = document.querySelector('iframe').contentWindow; const d = w.document; return (${expression}); })()`,
    );
  const navigate = async (url) => {
    await command("Page.navigate", { url: base + url });
  };
  await command("Runtime.enable");
  await command("Page.enable");
  await command("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate("/clientportal");
  console.log("Checking application cards...");
  await until(
    () =>
      evaluate("document.querySelectorAll('.application-card').length === 9"),
    "application cards",
  );
  await navigate(`/clientportal/website-admin?app=${ids[0]}`);
  await until(
    () => inFrame("w.UniformShopApp?.state?.currentSessionUser?.username"),
    "native uniform startup",
  ).catch(async (error) => {
    console.log(
      JSON.stringify({
        errors,
        frame: await inFrame(
          "({text: d.body?.innerText.slice(-1200), scripts: [...d.scripts].map(s => s.src), app: Object.keys(w.UniformShopApp || {})})",
        ),
      }),
    );
    throw error;
  });
  for (const section of [
    "view",
    "pos",
    "receipts",
    "stock",
    "access",
    "account",
    "dashboard",
  ]) {
    await inFrame(`d.querySelector('[data-section="${section}"]').click()`);
    await until(
      () =>
        inFrame(`d.querySelector('#${section}').classList.contains('active')`),
      `Uniform ${section}`,
    );
  }
  await inFrame("d.querySelector('[data-section=\"view\"]').click()");
  await until(
    () =>
      inFrame(
        "d.querySelector('#monthInputsContainer input[data-record-id]') !== null",
      ),
    "bulk monthly entry",
  );
  await inFrame(
    "(d.querySelector('#monthName').value = 'Dec-26', d.querySelector('#monthInputsContainer input').value = '7', d.querySelector('#addMonthForm').requestSubmit())",
  );
  await until(
    () => writes.some((write) => write.path.endsWith("/add-month")),
    "bulk sales mutation",
  );
  assert.deepEqual(
    writes.find((write) => write.path.endsWith("/add-month")).body,
    { month: "Dec-26", value: 7 },
  );
  await inFrame("d.querySelector('[data-section=\"pos\"]').click()");
  await until(
    () => inFrame("w.UniformShopApp.state.posProducts.length === 1"),
    "POS products",
  );
  await inFrame(`w.addProductToPOSCart('${product._id}')`);
  assert.equal(await inFrame("w.UniformShopApp.state.posCart.length"), 1);
  await inFrame("d.querySelector('[data-section=\"receipts\"]').click()");
  await inFrame("d.querySelector('[data-section=\"pos\"]').click()");
  assert.equal(
    await inFrame("w.UniformShopApp.state.posCart.length"),
    1,
    "cart survives navigation",
  );
  const desktop = await evaluate(
    "({width: document.querySelector('main').clientWidth, frame: document.querySelector('iframe').getBoundingClientRect().height, viewport: innerWidth})",
  );
  assert.ok(
    desktop.width > 1380 && desktop.frame > 650,
    JSON.stringify(desktop),
  );
  const screenshot = async (name) => {
    await delay(250); // Wait for the native section transition to settle.
    const shot = await command("Page.captureScreenshot", { format: "png" });
    await writeFile(path.join(root, name), Buffer.from(shot.data, "base64"));
  };
  await screenshot("qa-admin-uniform-desktop.png");
  await command("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await screenshot("qa-admin-uniform-mobile.png");
  assert.equal(
    await evaluate("document.documentElement.scrollWidth <= innerWidth"),
    true,
  );
  await navigate(`/clientportal/website-admin?app=${ids[1]}`);
  await until(
    () => evaluate("document.querySelector('input[name=title]') !== null"),
    "Sandgate notice editor",
  );
  assert.equal(
    await evaluate(
      "document.body.innerText.includes('Weekly timetable') && document.body.innerText.includes('Register new admin')",
    ),
    true,
  );
  await screenshot("qa-admin-sandgate-mobile.png");
  await evaluate(`(() => {
    const input = document.querySelector('.website-timetable-row input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Tuesday');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('input[name=title]').value = 'A sample notice';
    document.querySelector('textarea[name=content]').value = 'Sample text';
  })()`);
  await evaluate(
    "document.querySelector('input[name=title]').form.requestSubmit()",
  );
  await until(
    () => writes.some((write) => write.path.endsWith("/notices")),
    "Sandgate notice save",
  );
  await until(
    () =>
      evaluate(
        "document.querySelector('.website-timetable-row input')?.value === 'Tuesday'",
      ),
    "unsaved timetable survives notice refresh",
  );
  await command("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate(`/clientportal/website-admin?app=${ids[2]}`);
  await until(
    () =>
      evaluate("document.querySelector('.revolution-admin .button') !== null"),
    "Revolution tournaments",
  );
  await evaluate("document.querySelector('.revolution-admin .button').click()");
  await until(
    () => evaluate("document.querySelector('dialog[open]') !== null"),
    "native tournament editor",
  );
  await screenshot("qa-admin-revolution-desktop.png");
  assert.deepEqual(errors, [], "no browser runtime exceptions");
  console.log(
    "PASS: cards, full-screen desktop/mobile, seven Uniform sections, bulk sales with CSRF, persistent POS cart, Sandgate controls and preserved timetable draft, Revolution editor.",
  );
} finally {
  socket?.close();
  browser.kill();
  frontend.closeAllConnections();
  backend.closeAllConnections();
  await Promise.all([
    new Promise((resolve) => frontend.close(resolve)),
    new Promise((resolve) => backend.close(resolve)),
  ]);
  await delay(500);
  // Only the unique QA profile created above is removed.
  await rm(profile, { recursive: true, force: true, maxRetries: 3 }).catch(
    () => {},
  );
}
