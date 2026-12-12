import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  downloadCompaniesHouseCsv,
  getCompaniesHouseList,
  patchCompaniesHouseLead,
  postCompaniesHouseEnrichBatch,
  postCompaniesHouseEnrichSingle,
  postCompaniesHouseSync,
} from "../controllers/companiesHouse.controller";

const router = Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", asyncHandler(getCompaniesHouseList));
router.post("/sync", asyncHandler(postCompaniesHouseSync));
router.post("/enrich-batch", asyncHandler(postCompaniesHouseEnrichBatch));
router.get("/export-csv", asyncHandler(downloadCompaniesHouseCsv));
router.post("/:id/enrich", asyncHandler(postCompaniesHouseEnrichSingle));
router.patch("/:id", asyncHandler(patchCompaniesHouseLead));

export default router;
