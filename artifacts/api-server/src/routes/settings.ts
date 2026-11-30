import { Router } from "express";
import { db } from "@workspace/db";
import { appSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { isOpenRouterConfigured } from "@workspace/integrations-openrouter-ai";
import { DEFAULT_MODEL, normalizeModel } from "../lib/ai";

const router = Router();

router.get("/settings", async (req, res) => {
  try {
    const rows = await db.select().from(appSettingsTable).limit(1);
    const row = rows[0];

    res.json({
      hasApiKey: isOpenRouterConfigured(),
      model: normalizeModel(row?.model),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get settings");
    res.status(500).json({ error: "Failed to get settings" });
  }
});

router.put("/settings", async (req, res) => {
  try {
    const { model } = req.body as { apiKey?: string; model?: string };
    const finalModel = normalizeModel(model ?? DEFAULT_MODEL);

    const existing = await db.select().from(appSettingsTable).limit(1);
    if (existing.length === 0) {
      await db.insert(appSettingsTable).values({ model: finalModel });
    } else {
      await db
        .update(appSettingsTable)
        .set({ model: finalModel })
        .where(eq(appSettingsTable.id, existing[0]!.id));
    }

    res.json({ hasApiKey: isOpenRouterConfigured(), model: finalModel });
  } catch (err) {
    req.log.error({ err }, "Failed to update settings");
    res.status(500).json({ error: "Failed to update settings" });
  }
});

export default router;
