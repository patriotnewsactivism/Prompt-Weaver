import { Router, type IRouter } from "express";
import healthRouter from "./health";
import settingsRouter from "./settings";
import sessionsRouter from "./sessions";
import iterationsRouter from "./iterations";
import projectsRouter from "./projects";
import suggestionsRouter from "./suggestions";
import reposRouter from "./repos";

const router: IRouter = Router();

router.use(healthRouter);
router.use(settingsRouter);
router.use(sessionsRouter);
router.use(iterationsRouter);
router.use(reposRouter);
router.use(suggestionsRouter);
router.use(projectsRouter);

export default router;
