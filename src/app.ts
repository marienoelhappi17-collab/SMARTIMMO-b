import express from "express";
import cors from "cors";
import authRoutes from "./modules/auth/auth.routes";
import buildingRoutes from "./modules/patrimoine/buildings.routes";
import unitsRoutes from "./modules/patrimoine/units.routes";
import testRoutes from "./modules/test/test.routes";
import { errorHandler, notFound } from "./middlewares/error.middleware";
import buildingsRoutes from "./modules/patrimoine/buildings.routes";
import leasesRoutes from "./modules/patrimoine/leases.routes";
import tenantsRoutes from "./modules/patrimoine/tenants.routes";
import invoicesRoutes from "./modules/billing/invoices.routes";
import meRoutes from "./modules/billing/me.routes";

const app = express();

// 1. Middlewares globaux
app.use(cors());
app.use(express.json());


// 2. Routes

app.get("/api/health", (_req, res) => {
  res.json({ success: true, message: "API is running" });
});
app.use("/api/auth", authRoutes);
app.use("/api/test", testRoutes);
app.use("/api/buildings", buildingsRoutes);
app.use("/api/units", unitsRoutes);
app.use("/api/tenants", tenantsRoutes);
app.use("/api/leases", leasesRoutes);
app.use("/api/invoices", invoicesRoutes);
app.use("/api/me", meRoutes);

// 3. Toujours en dernier : route inconnue, puis erreurs
app.use(notFound);
app.use(errorHandler);

export default app;