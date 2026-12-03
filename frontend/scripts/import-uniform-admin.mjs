import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const source = path.resolve(root, "../client work/uniforms app/frontend");
const target = path.join(root, "frontend/src/assets/clientportal/uniforms");
await mkdir(path.join(target, "js"), { recursive: true });
await mkdir(path.join(target, "css"), { recursive: true });
for (const name of [
  "core",
  "dashboard",
  "sales",
  "pos",
  "receipts",
  "stock",
  "access",
  "navigation",
  "auth",
]) {
  let content = await readFile(path.join(source, `js/${name}.js`), "utf8");
  if (name === "navigation") {
    content = content.replace(
      "window.location.pathname ||",
      "window.location.hash ||",
    );
    content = content.replace(
      "button.getAttribute('data-route') || navigationApp.pageRoutes[section]",
      "navigationApp.pageRoutes[section]",
    );
  }
  if (name === "auth" || name === "access") {
    content = content
      .replaceAll("window.location.pathname", "window.location.hash.slice(1)")
      .replace(
        "window.location.assign(`/signin?next=${nextTarget}`);",
        "window.top.location.assign(`/clientportal/login?next=${encodeURIComponent('/clientportal/website-admin?site=uniforms')}`);",
      );
  }
  await writeFile(path.join(target, `js/${name}.js`), content);
}
// Keep native routes inside the frame and preserve the assignment query string.
const corePath = path.join(target, "js/core.js");
let core = await readFile(corePath, "utf8");
core = core.replace(/(\w+: )'(\/[a-z-]+)'/g, "$1'#$2'");
await writeFile(corePath, core);
await copyFile(
  path.join(source, "css/styles.css"),
  path.join(target, "css/styles.css"),
);
let html = await readFile(path.join(source, "templates/index.html"), "utf8");
html = html
  .replace(
    '<link rel="stylesheet" href="/css/styles.css">',
    `<meta name="robots" content="noindex, nofollow, noarchive">
    <link rel="stylesheet" href="/static/shared/theme.css">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap">
    <link rel="stylesheet" href="./css/styles.css">
    <link rel="stylesheet" href="./css/nielsen.css">`,
  )
  .replace(/    <script src="\/js\/[^"\n]+"><\/script>\r?\n/g, "")
  .replace(
    "</body>",
    '    <script type="module" src="/static/react/uniform-admin.js"></script>\n</body>',
  );
await writeFile(path.join(target, "index.html"), html);
console.log(
  "Imported the original Uniform Shop screens and controllers; adapted only portal transport and navigation.",
);
