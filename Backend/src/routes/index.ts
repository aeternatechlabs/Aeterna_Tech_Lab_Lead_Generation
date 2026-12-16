import { Router } from "express";
import authRoutes from "./auth.routes";
import adminRoutes from "./admin.routes";
import sourcesRoutes from "./sources.routes";
import jobsRoutes from "./jobs.routes";
import suppressionRoutes from "./suppression.routes";
import intelligenceRoutes from "./intelligence.routes";
import crmRoutes from "./crm.routes";
import projectOpportunityRoutes from "./projectOpportunity.routes";
import careerPublicRoutes from "./career.public.routes";
import careerAdminRoutes from "./career.admin.routes";
import kpppRoutes from "./kppp.routes";
import companiesHouseRoutes from "./companiesHouse.routes";
import samGovRoutes from "./samGov.routes";
import coloradoSosRoutes from "./coloradoSos.routes";
import tenderbRoutes from "./tenderb.routes";
import manualLeadRoutes from "./manualLead.routes";

const router = Router();

router.use("/auth", authRoutes);
router.use("/admin/careers", careerAdminRoutes);
router.use("/admin", adminRoutes);
router.use("/careers", careerPublicRoutes);
router.use("/kppp", kpppRoutes);
router.use("/companies-house", companiesHouseRoutes);
router.use("/sam-gov", samGovRoutes);
router.use("/colorado-sos", coloradoSosRoutes);
router.use("/tenderb", tenderbRoutes);
router.use("/manual-leads", manualLeadRoutes);
router.use("/sources", sourcesRoutes);
router.use("/jobs", jobsRoutes);
router.use("/suppression", suppressionRoutes);
router.use("/intelligence", intelligenceRoutes);
router.use("/crm", crmRoutes);
router.use("/opportunities", projectOpportunityRoutes);

export default router;
