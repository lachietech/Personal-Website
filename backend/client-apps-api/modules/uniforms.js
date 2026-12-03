import { Router } from "express";
import { uniformsDb } from "../../shared/config/databases.js";
import sales from "../../hfssuniforms-api/routing/sales.js";
import products from "../../hfssuniforms-api/routing/posProducts.js";
import orders from "../../hfssuniforms-api/routing/posOrders.js";
import auth from "../../hfssuniforms-api/routing/auth.js";
const router = Router();
router.use((req, res, next) => {
  if (uniformsDb.readyState !== 1)
    return res
      .status(503)
      .json({ error: "Uniform Shop database is unavailable" });
  // This identity exists only on this already-authorized app request. It never
  // grants a legacy Uniform Shop session or access to other client apps.
  req.user = { ...req.portalUser, role: "admin" };
  next();
});
router.use("/pos/products", products);
router.use("/pos/orders", orders);
router.get("/auth/me", (req, res) => res.json({ user: req.user }));
// Preserve native user management and audit history without exposing native
// login, setup or password endpoints through the portal identity.
router.use("/auth", (req, res, next) => {
  if (
    (req.method === "GET" && ["/users", "/audit-logs"].includes(req.path)) ||
    (req.method === "POST" && req.path === "/users") ||
    (req.method === "PUT" && /^\/users\/[a-f\d]{24}$/i.test(req.path))
  ) {
    return auth(req, res, next);
  }
  res.status(404).json({ error: "Unknown Uniform Shop operation" });
});
router.use(sales);
export default router;
