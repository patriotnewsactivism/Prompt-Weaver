import { Router } from "express";
import { db } from "@workspace/db";
import { projectsTable, suggestionsTable } from "@workspace/db";
import { asc, desc, eq, getTableColumns, type SQL } from "drizzle-orm";

const router = Router();

// Cross-project backlog: every audit suggestion with the project it belongs to.
router.get("/suggestions", async (req, res) => {
  try {
    const status = typeof req.query["status"] === "string" ? req.query["status"] : "";
    const allowed = ["proposed", "accepted", "dismissed", "done"];
    if (status && !allowed.includes(status)) {
      res.status(400).json({ error: "status must be one of: " + allowed.join(", ") });
      return;
    }

    const filter: SQL | undefined = status ? eq(suggestionsTable.status, status) : undefined;

    const rows = await db
      .select({
        ...getTableColumns(suggestionsTable),
        projectName: projectsTable.name,
        repoFullName: projectsTable.repoFullName,
        repoUrl: projectsTable.repoUrl,
      })
      .from(suggestionsTable)
      .innerJoin(projectsTable, eq(suggestionsTable.projectId, projectsTable.id))
      .where(filter)
      .orderBy(desc(suggestionsTable.createdAt), asc(suggestionsTable.priority));

    res.json(rows);
  } catch (err) {
    req.log.error({ err }, "Failed to list suggestions");
    res.status(500).json({ error: "Failed to list suggestions" });
  }
});

export default router;
