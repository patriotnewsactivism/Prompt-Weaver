import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// A target app/repo that the engine continuously evolves.
export const projectsTable = pgTable("projects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  repoUrl: text("repo_url"),
  // GitHub `owner/name` when the target was picked from the repository picker.
  repoFullName: text("repo_full_name"),
  // Snapshot of the scanned repository (file tree + key files) fed into each audit.
  repoContext: text("repo_context"),
  description: text("description").notNull(),
  stack: text("stack").notNull().default(""),
  goals: text("goals").notNull().default(""),
  // Durable learnings about this target, rewritten by each evolution cycle.
  memory: text("memory"),
  cycleCount: integer("cycle_count").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// One evolution cycle (audit) of a project.
export const evolutionsTable = pgTable("evolutions", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull(),
  cycleNumber: integer("cycle_number").notNull(),
  summary: text("summary").notNull(),
  memory: text("memory").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// A concrete fix/feature/upgrade proposed by a cycle.
export const suggestionsTable = pgTable("suggestions", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull(),
  evolutionId: integer("evolution_id").notNull(),
  // fix | feature | upgrade
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  rationale: text("rationale").notNull(),
  // high | medium | low
  impact: text("impact").notNull().default("medium"),
  // small | medium | large
  effort: text("effort").notNull().default("medium"),
  priority: integer("priority").notNull().default(0),
  // proposed | accepted | dismissed | done
  status: text("status").notNull().default("proposed"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertProjectSchema = createInsertSchema(projectsTable).omit({
  id: true,
  memory: true,
  cycleCount: true,
  createdAt: true,
  updatedAt: true,
});

export const insertEvolutionSchema = createInsertSchema(evolutionsTable).omit({
  id: true,
  createdAt: true,
});

export const insertSuggestionSchema = createInsertSchema(suggestionsTable).omit({
  id: true,
  createdAt: true,
});

export type InsertProject = z.infer<typeof insertProjectSchema>;
export type Project = typeof projectsTable.$inferSelect;
export type Evolution = typeof evolutionsTable.$inferSelect;
export type Suggestion = typeof suggestionsTable.$inferSelect;
