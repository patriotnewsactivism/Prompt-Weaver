import { Router } from "express";
import { isGithubConfigured, scanRepository, searchRepositories } from "../lib/github";

const router = Router();

router.get("/repos/status", (_req, res) => {
  res.json({ tokenConfigured: isGithubConfigured() });
});

router.get("/repos/search", async (req, res) => {
  try {
    const query = typeof req.query["q"] === "string" ? req.query["q"] : "";
    if (!query.trim()) {
      res.json([]);
      return;
    }
    res.json(await searchRepositories(query));
  } catch (err) {
    req.log.error({ err }, "Failed to search repositories");
    res
      .status(502)
      .json({ error: err instanceof Error ? err.message : "Failed to search repositories" });
  }
});

router.post("/repos/scan", async (req, res) => {
  try {
    const { fullName } = req.body as { fullName?: string };
    if (!fullName?.trim()) {
      res.status(400).json({ error: "fullName is required" });
      return;
    }
    res.json(await scanRepository(fullName.trim()));
  } catch (err) {
    req.log.error({ err }, "Failed to scan repository");
    res.status(502).json({ error: err instanceof Error ? err.message : "Failed to scan repository" });
  }
});

export default router;
