import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const clientRoot = path.resolve(root, "../client work");
const planPath = path.join(root, "docs/client-admin-migration/cutover.json");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const allowedProjects = new Set([
  "Sandgate Senior Citizens page",
  "uniforms app",
]);
function target(project, file) {
  if (!allowedProjects.has(project))
    throw new Error("Unreviewed client project");
  const parent = path.resolve(clientRoot, project);
  const location = path.resolve(parent, file);
  if (
    !location.startsWith(parent + path.sep) ||
    /(?:^|[\\/])(?:\.env[^\\/]*|\.git)(?:[\\/]|$)/.test(file)
  )
    throw new Error("Unreviewed target path");
  return location;
}
function replace(source, before, after) {
  if (!source.includes(before))
    throw new Error(`Migration marker missing: ${before.slice(0, 65)}`);
  return source.replace(before, after);
}
if (process.argv.includes("--prepare")) {
  const changes = [];
  async function edit(project, file, transform) {
    let original = null;
    try {
      original = await readFile(target(project, file), "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    changes.push({
      project,
      file,
      before: original === null ? null : digest(original),
      content: transform(original),
    });
  }
  // Revolution is fully transferred; its public project now owns its portal redirects.
  await edit(
    "Sandgate Senior Citizens page",
    "frontend/src/main.jsx",
    (original) => {
      let code = original.replace(
        /^import (?:Login|Dashboard) from .*;\r?\n/gm,
        "",
      );
      const marker =
        "const Page = ['/admin/login', '/admin-login.html'].includes(pathname)";
      const start = code.indexOf(marker);
      const finish = code.indexOf(
        "createRoot(document.getElementById('root'))",
        start,
      );
      if (start < 0 || finish < 0) throw new Error("Sandgate entry changed");
      const redirect = `function PortalAdminRedirect() {
  React.useEffect(() => { window.location.replace('https://nielseninnovations.com/clientportal/website-admin?site=sandgate-seniors'); }, []);
  return <p>Website administration has moved to the <a href="https://nielseninnovations.com/clientportal/website-admin?site=sandgate-seniors">Nielsen Innovations client portal</a>.</p>;
}
const Page = ['/admin/login', '/admin-login.html', '/admin/dashboard', '/admin-dashboard.html'].includes(pathname) ? PortalAdminRedirect : Home;

`;
      return code.slice(0, start) + redirect + code.slice(finish);
    },
  );
  await edit(
    "uniforms app",
    "backend/routes/pages.js",
    () => `import express from "express";
const router = express.Router();
router.get(["/", "/signin", "/dashboard", "/sales-records", "/pos", "/receipts", "/stock-manager", "/access-management", "/account", "/monthly-update"], (_req, res) => res.redirect(302, "https://nielseninnovations.com/clientportal/website-admin?site=uniforms"));
export default router;
`,
  );
  await edit("uniforms app", "backend/middleware/auth.js", (original) =>
    replace(
      original,
      "export async function requireAuth(req, res, next) {",
      "export async function requireAuth(req, res, next) {\n  if (process.env.PORTAL_ADMIN_ONLY === 'true') return res.status(403).json({ error: 'Open the Uniform Shop in the Nielsen Innovations client portal.' });",
    ),
  );
  await mkdir(path.dirname(planPath), { recursive: true });
  await writeFile(planPath, JSON.stringify({ changes }, null, 2) + "\n");
  console.log(
    `Prepared ${changes.length} reviewed client-site file changes in docs/client-admin-migration/cutover.json.`,
  );
} else if (process.argv.includes("--apply")) {
  const { changes } = JSON.parse(await readFile(planPath, "utf8"));
  const writes = [];
  for (const change of changes) {
    let current = null;
    const location = target(change.project, change.file);
    try {
      current = await readFile(location, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (current !== null && digest(current) === digest(change.content))
      continue;
    if ((current === null ? null : digest(current)) !== change.before)
      throw new Error(
        `File changed since preparation: ${change.project}/${change.file}. No files were written.`,
      );
    writes.push([location, change.content]);
  }
  for (const [location, content] of writes) {
    await mkdir(path.dirname(location), { recursive: true });
    await writeFile(location, content);
  }
  console.log(
    `Applied ${writes.length} client-site changes. No credentials or databases were modified.`,
  );
} else throw new Error("Use --prepare or --apply");
