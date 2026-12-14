import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  downloadColoradoSosCsv,
  getColoradoSosList,
  patchColoradoSosLead,
  postColoradoSosEnrichBatch,
  postColoradoSosEnrichSingle,
  postColoradoSosSync,
} from "../controllers/coloradoSos.controller";

const router = Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", asyncHandler(getColoradoSosList));
router.post("/sync", asyncHandler(postColoradoSosSync));
router.post("/enrich-batch", asyncHandler(postColoradoSosEnrichBatch));
router.get("/export-csv", asyncHandler(downloadColoradoSosCsv));
router.post("/:id/enrich", asyncHandler(postColoradoSosEnrichSingle));
router.patch("/:id", asyncHandler(patchColoradoSosLead));

export default router;
