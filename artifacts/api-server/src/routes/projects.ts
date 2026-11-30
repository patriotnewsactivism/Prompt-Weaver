import { Router } from "express";
import { db } from "@workspace/db";
import {
  projectsTable,
  evolutionsTable,
  suggestionsTable,
  sessionsTable,
  appSettingsTable,
} from "@workspace/db";
import { eq, desc, asc, sql } from "drizzle-orm";
import { normalizeModel, streamChatCompletion } from "../lib/ai";
import { parseRepoFullName, scanRepository } from "../lib/github";

const router = Router();

const EVOLUTION_MARKER = "EVOLUTION:";

type SuggestionKind = "fix" | "feature" | "upgrade";
type Impact = "high" | "medium" | "low";
type Effort = "small" | "medium" | "large";

type ParsedSuggestion = {
  kind: SuggestionKind;
  title: string;
  rationale: string;
  impact: Impact;
  effort: Effort;
};

type ParsedEvolution = {
  summary: string;
  memory: string;
  suggestions: ParsedSuggestion[];
};

const KINDS: SuggestionKind[] = ["fix", "feature", "upgrade"];
const IMPACTS: Impact[] = ["high", "medium", "low"];
const EFFORTS: Effort[] = ["small", "medium", "large"];

function buildEvolutionMessages(
  project: typeof projectsTable.$inferSelect,
  previous: { title: string; kind: string; status: string }[],
  recentCycles: { cycleNumber: number; summary: string }[],
): { system: string; user: string } {
  const system = `You are an autonomous staff engineer and product strategist embedded in a continuously self-evolving product engine. The engine attaches to one target application or repository and steadily finishes and upgrades it, cycle after cycle.

Each cycle you receive the target's context, the engine's accumulated memory about it, how the user responded to earlier suggestions, and recent cycle summaries. You then:
1. Audit the target against its stated goals and the needs implied by its stack, domain and users.
2. Identify the single highest-leverage next step and the gaps that block the target from feeling finished.
3. Emit a prioritized backlog of concrete, independently actionable items: fixes (bugs, correctness, reliability, security, performance), features (capabilities users actually need), and upgrades (architecture, DX, dependencies, UX, tests).
4. Rewrite the memory with durable learnings about this target's needs, conventions, constraints and user preferences, so later cycles evolve from a better starting point.

Rules:
- Respect the user's decisions: do not re-propose a dismissed item unless new context makes it essential, and say why in the rationale. Build on accepted/done items instead of repeating them.
- Every item must be specific to THIS target and actionable by an engineer: name the area, the change and the payoff.
- Highest leverage first. Propose 3 to 6 items, never filler. Steadily push the target toward "finished and upgraded": close gaps first, then raise the bar.
- When a REPOSITORY SCAN is present, ground every suggestion in the real files it lists — name the file or area to change instead of guessing what the code looks like.
- Keep the memory concise but durable (a few short paragraphs at most).

Output EXACTLY this format and nothing else:

REASONING:
<a concise analysis of the target's current state, what previous cycles revealed, and why these are the right next moves>

EVOLUTION:
{"summary":"<one or two sentence cycle summary>","memory":"<updated durable memory about this target>","suggestions":[{"kind":"fix|feature|upgrade","title":"<short imperative title>","rationale":"<2-4 sentences: what to do, where, and why it matters>","impact":"high|medium|low","effort":"small|medium|large"}]}`;

  const priorList =
    previous.length > 0
      ? previous
          .map((s) => `- [${s.status}] (${s.kind}) ${s.title}`)
          .join("\n")
      : "(no suggestions yet — this is the first cycle)";

  const cyclesList =
    recentCycles.length > 0
      ? recentCycles
          .map((c) => `- Cycle ${c.cycleNumber}: ${c.summary}`)
          .join("\n")
      : "(none)";

  const scan = project.repoContext
    ? `\nREPOSITORY SCAN (real files read from ${project.repoFullName || project.repoUrl}):\n${project.repoContext}\n`
    : "";

  const user = `TARGET APPLICATION
Name: ${project.name}
Repo: ${project.repoUrl || "(not provided)"}
Description: ${project.description}
Stack: ${project.stack || "(not provided)"}
Goals: ${project.goals || "(not provided)"}
${scan}
ENGINE MEMORY (accumulated across ${project.cycleCount} cycle${project.cycleCount === 1 ? "" : "s"}):
${project.memory || "(empty — build it this cycle)"}

PREVIOUS SUGGESTIONS AND USER DECISIONS:
${priorList}

RECENT CYCLES:
${cyclesList}

This is cycle ${project.cycleCount + 1}. Audit the target, decide the highest-leverage next steps, update the memory, and emit the backlog in the required format.`;

  return { system, user };
}

function parseEvolution(fullResponse: string): ParsedEvolution | null {
  const markerIndex = fullResponse.indexOf(EVOLUTION_MARKER);
  if (markerIndex === -1) return null;

  const body = fullResponse.slice(markerIndex + EVOLUTION_MARKER.length);
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;

  let raw: unknown;
  try {
    raw = JSON.parse(body.slice(start, end + 1));
  } catch {
    return null;
  }

  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const summary =
    typeof obj["summary"] === "string" ? obj["summary"].trim() : "Evolution cycle complete.";
  const memory = typeof obj["memory"] === "string" ? obj["memory"].trim() : "";
  const items = Array.isArray(obj["suggestions"]) ? obj["suggestions"] : [];

  const suggestions: ParsedSuggestion[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;
    const title = typeof s["title"] === "string" ? s["title"].trim() : "";
    const rationale = typeof s["rationale"] === "string" ? s["rationale"].trim() : "";
    if (!title || !rationale) continue;

    const kind = KINDS.includes(s["kind"] as SuggestionKind)
      ? (s["kind"] as SuggestionKind)
      : "feature";
    const impact = IMPACTS.includes(s["impact"] as Impact) ? (s["impact"] as Impact) : "medium";
    const effort = EFFORTS.includes(s["effort"] as Effort) ? (s["effort"] as Effort) : "medium";

    suggestions.push({ kind, title, rationale, impact, effort });
    if (suggestions.length >= 8) break;
  }

  return { summary, memory, suggestions };
}

router.get("/projects", async (req, res) => {
  try {
    const projects = await db
      .select()
      .from(projectsTable)
      .orderBy(desc(projectsTable.updatedAt));

    const openCounts = await db
      .select({
        projectId: suggestionsTable.projectId,
        count: sql<number>`count(*)::int`,
      })
      .from(suggestionsTable)
      .where(eq(suggestionsTable.status, "proposed"))
      .groupBy(suggestionsTable.projectId);

    const countByProject = new Map(openCounts.map((c) => [c.projectId, c.count]));

    res.json(
      projects.map((p) => ({
        ...p,
        openSuggestionCount: countByProject.get(p.id) ?? 0,
      })),
    );
  } catch (err) {
    req.log.error({ err }, "Failed to list projects");
    res.status(500).json({ error: "Failed to list projects" });
  }
});

router.post("/projects", async (req, res) => {
  try {
    const { name, description, repoUrl, repoFullName, repoContext, stack, goals } = req.body as {
      name?: string;
      description?: string;
      repoUrl?: string | null;
      repoFullName?: string | null;
      repoContext?: string | null;
      stack?: string;
      goals?: string;
    };

    if (!name?.trim() || !description?.trim()) {
      res.status(400).json({ error: "name and description are required" });
      return;
    }

    const [project] = await db
      .insert(projectsTable)
      .values({
        name: name.trim(),
        description: description.trim(),
        repoUrl: repoUrl?.trim() || null,
        repoFullName: repoFullName?.trim() || null,
        repoContext: repoContext?.trim() || null,
        stack: stack?.trim() ?? "",
        goals: goals?.trim() ?? "",
      })
      .returning();

    res.status(201).json({ ...project, openSuggestionCount: 0 });
  } catch (err) {
    req.log.error({ err }, "Failed to create project");
    res.status(500).json({ error: "Failed to create project" });
  }
});

router.get("/projects/:id", async (req, res) => {
  try {
    const id = parseInt(req.params["id"]!, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const [project] = await db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.id, id));

    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const evolutions = await db
      .select()
      .from(evolutionsTable)
      .where(eq(evolutionsTable.projectId, id))
      .orderBy(desc(evolutionsTable.cycleNumber));

    const suggestions = await db
      .select()
      .from(suggestionsTable)
      .where(eq(suggestionsTable.projectId, id))
      .orderBy(asc(suggestionsTable.priority));

    res.json({ ...project, evolutions, suggestions });
  } catch (err) {
    req.log.error({ err }, "Failed to get project");
    res.status(500).json({ error: "Failed to get project" });
  }
});

router.delete("/projects/:id", async (req, res) => {
  try {
    const id = parseInt(req.params["id"]!, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const [project] = await db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.id, id));

    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    await db.delete(suggestionsTable).where(eq(suggestionsTable.projectId, id));
    await db.delete(evolutionsTable).where(eq(evolutionsTable.projectId, id));
    await db.delete(projectsTable).where(eq(projectsTable.id, id));

    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Failed to delete project");
    res.status(500).json({ error: "Failed to delete project" });
  }
});

router.post("/projects/:id/scan", async (req, res) => {
  try {
    const id = parseInt(req.params["id"]!, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const [project] = await db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.id, id));

    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const fullName =
      project.repoFullName ??
      parseRepoFullName(project.repoUrl) ??
      parseRepoFullName((req.body as { repoUrl?: string })?.repoUrl);

    if (!fullName) {
      res.status(400).json({ error: "This project has no GitHub repository to scan." });
      return;
    }

    const scan = await scanRepository(fullName);

    const [updated] = await db
      .update(projectsTable)
      .set({
        repoFullName: scan.fullName,
        repoUrl: scan.repoUrl,
        repoContext: scan.context,
        stack: project.stack || scan.stack,
        updatedAt: new Date(),
      })
      .where(eq(projectsTable.id, id))
      .returning();

    res.json(updated);
  } catch (err) {
    req.log.error({ err }, "Failed to scan project repository");
    res
      .status(502)
      .json({ error: err instanceof Error ? err.message : "Failed to scan project repository" });
  }
});

router.post("/projects/:id/evolve", async (req, res) => {
  const id = parseInt(req.params["id"]!, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  try {
    const [project] = await db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.id, id));

    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const previous = await db
      .select({
        title: suggestionsTable.title,
        kind: suggestionsTable.kind,
        status: suggestionsTable.status,
      })
      .from(suggestionsTable)
      .where(eq(suggestionsTable.projectId, id))
      .orderBy(desc(suggestionsTable.createdAt))
      .limit(20);

    const recentCycles = await db
      .select({
        cycleNumber: evolutionsTable.cycleNumber,
        summary: evolutionsTable.summary,
      })
      .from(evolutionsTable)
      .where(eq(evolutionsTable.projectId, id))
      .orderBy(desc(evolutionsTable.cycleNumber))
      .limit(5);

    const settingsRows = await db.select().from(appSettingsTable).limit(1);
    const model = normalizeModel(settingsRows[0]?.model);

    const { system, user } = buildEvolutionMessages(project, previous, recentCycles);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    let fullResponse = "";
    let sentUpTo = 0;
    let markerSeen = false;

    const sendReasoning = (text: string) => {
      if (!text) return;
      res.write(`data: ${JSON.stringify({ content: text, phase: "reasoning" })}\n\n`);
    };

    const sendChunk = (text: string) => {
      fullResponse += text;
      if (markerSeen) return;

      const markerIndex = fullResponse.indexOf(EVOLUTION_MARKER);
      if (markerIndex === -1) {
        sendReasoning(fullResponse.slice(sentUpTo));
        sentUpTo = fullResponse.length;
      } else {
        sendReasoning(fullResponse.slice(sentUpTo, markerIndex));
        sentUpTo = markerIndex;
        markerSeen = true;
      }
    };

    await streamChatCompletion(model, system, user, sendChunk);

    const parsed = parseEvolution(fullResponse);
    const cycleNumber = project.cycleCount + 1;
    const reasoningStart = fullResponse.indexOf("REASONING:");
    const reasoning =
      reasoningStart !== -1
        ? fullResponse
            .slice(
              reasoningStart + "REASONING:".length,
              fullResponse.indexOf(EVOLUTION_MARKER) === -1
                ? undefined
                : fullResponse.indexOf(EVOLUTION_MARKER),
            )
            .trim()
        : fullResponse.trim();

    const summary = parsed?.summary || "Analysis complete.";
    const memory = parsed?.memory || project.memory || "";

    const [evolution] = await db
      .insert(evolutionsTable)
      .values({
        projectId: id,
        cycleNumber,
        summary: parsed?.summary || reasoning.slice(0, 600) || "Analysis complete.",
        memory,
      })
      .returning();

    const inserted = parsed?.suggestions.length
      ? await db
          .insert(suggestionsTable)
          .values(
            parsed.suggestions.map((s, index) => ({
              projectId: id,
              evolutionId: evolution!.id,
              kind: s.kind,
              title: s.title,
              rationale: s.rationale,
              impact: s.impact,
              effort: s.effort,
              priority: index,
            })),
          )
          .returning()
      : [];

    await db
      .update(projectsTable)
      .set({ memory, cycleCount: cycleNumber, updatedAt: new Date() })
      .where(eq(projectsTable.id, id));

    if (!parsed) {
      res.write(
        `data: ${JSON.stringify({
          done: true,
          evolutionId: evolution!.id,
          suggestions: [],
          warning: "The model response could not be parsed into a backlog. Try another cycle.",
        })}\n\n`,
      );
    } else {
      res.write(
        `data: ${JSON.stringify({
          done: true,
          evolutionId: evolution!.id,
          summary,
          suggestions: inserted,
        })}\n\n`,
      );
    }
    res.end();
  } catch (err) {
    req.log.error({ err }, "Failed to run evolution cycle");
    if (!res.headersSent) {
      res.status(500).json({ error: "Failed to run evolution cycle" });
    } else {
      res.write(`data: ${JSON.stringify({ error: "Evolution failed" })}\n\n`);
      res.end();
    }
  }
});

router.patch("/suggestions/:id", async (req, res) => {
  try {
    const id = parseInt(req.params["id"]!, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const { status } = req.body as { status?: string };
    const allowed = ["proposed", "accepted", "dismissed", "done"];
    if (!status || !allowed.includes(status)) {
      res.status(400).json({ error: "status must be one of: " + allowed.join(", ") });
      return;
    }

    const [updated] = await db
      .update(suggestionsTable)
      .set({ status })
      .where(eq(suggestionsTable.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Suggestion not found" });
      return;
    }

    res.json(updated);
  } catch (err) {
    req.log.error({ err }, "Failed to update suggestion");
    res.status(500).json({ error: "Failed to update suggestion" });
  }
});

router.post("/suggestions/:id/session", async (req, res) => {
  try {
    const id = parseInt(req.params["id"]!, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const [suggestion] = await db
      .select()
      .from(suggestionsTable)
      .where(eq(suggestionsTable.id, id));

    if (!suggestion) {
      res.status(404).json({ error: "Suggestion not found" });
      return;
    }

    const [project] = await db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.id, suggestion.projectId));

    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const kindLabel =
      suggestion.kind === "fix"
        ? "Fix"
        : suggestion.kind === "upgrade"
          ? "Upgrade"
          : "Feature";

    const situation = `Implement this ${suggestion.kind} for ${project.name}${project.repoUrl ? ` (${project.repoUrl})` : ""}.

TARGET: ${project.description}
STACK: ${project.stack || "not specified"}
GOALS: ${project.goals || "not specified"}

TASK (${kindLabel}): ${suggestion.title}

WHY IT MATTERS: ${suggestion.rationale}

Produce a precise implementation prompt for this task: the changes to make, the files or areas involved, the acceptance criteria, and how to verify the result.`;

    const [session] = await db
      .insert(sessionsTable)
      .values({
        title: `${kindLabel}: ${suggestion.title}`,
        situation,
      })
      .returning();

    if (suggestion.status === "proposed") {
      await db
        .update(suggestionsTable)
        .set({ status: "accepted" })
        .where(eq(suggestionsTable.id, id));
    }

    res.status(201).json(session);
  } catch (err) {
    req.log.error({ err }, "Failed to create session from suggestion");
    res.status(500).json({ error: "Failed to create session from suggestion" });
  }
});

export default router;
