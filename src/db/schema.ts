import {
  pgTable, uuid, text, boolean, timestamp, integer, doublePrecision, serial, uniqueIndex, index, pgEnum, jsonb, type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["admin", "member"]);
export const prayerEnum = pgEnum("prayer", ["fajr", "dhuhr", "asr", "maghrib", "isha"]);
export const salahStatusEnum = pgEnum("salah_status", ["jamaah", "ontime", "late", "qadha"]);
export const taskStatusEnum = pgEnum("task_status", ["todo", "doing", "done"]);
export const priorityEnum = pgEnum("priority", ["low", "normal", "high", "urgent"]);
export const requestTypeEnum = pgEnum("request_type", ["ticket", "update"]);
export const requestStatusEnum = pgEnum("request_status", ["open", "answered", "closed"]);
export const metricEnum = pgEnum("metric", ["number", "percent", "currency", "tasks", "milestone"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  title: text("title"),
  role: roleEnum("role").notNull().default("member"),
  /** Shows salah tracking, prayer-anchored day and Muhasabah. Set per person by an admin. */
  faithMode: boolean("faith_mode").notNull().default(false),
  color: text("color").notNull().default("#1C4A32"),
  city: text("city").notNull().default("Hyderabad"),
  lat: doublePrecision("lat").notNull().default(17.385),
  lng: doublePrecision("lng").notNull().default(78.4867),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  madhab: text("madhab").notNull().default("hanafi"), // hanafi | shafi (affects Asr time)
  active: boolean("active").notNull().default(true),
  /** Bumped to sign a person out everywhere (password change, reset, deactivation). */
  sessionVersion: integer("session_version").notNull().default(1),
  /** Two-step sign-in: TOTP secret encrypted with AUTH_SECRET, hashed one-time recovery codes. */
  mfaSecret: text("mfa_secret"),
  mfaEnabledAt: timestamp("mfa_enabled_at", { withTimezone: true }),
  mfaRecovery: jsonb("mfa_recovery").$type<string[]>().notNull().default([]),
  mfaLastStep: integer("mfa_last_step"),
  /** When the phone app should send the morning plan and the evening close (HH:MM, local). */
  morningAt: text("morning_at").notNull().default("08:30"),
  eveningAt: text("evening_at").notNull().default("21:30"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("users_email_idx").on(t.email)]);

/** A body of work that groups tasks (like a Jira project or epic). */
export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description"),
  leadId: uuid("lead_id").notNull().references(() => users.id),
  color: text("color").notNull().default("#0B7A5E"),
  status: text("status").notNull().default("active"), // active | paused | done
  targetDate: text("target_date"),
  archived: boolean("archived").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const salahLogs = pgTable("salah_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  date: text("date").notNull(), // YYYY-MM-DD in user's timezone
  prayer: prayerEnum("prayer").notNull(),
  status: salahStatusEnum("status").notNull(),
  loggedAt: timestamp("logged_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("salah_unique").on(t.userId, t.date, t.prayer)]);

export const dayLogs = pgTable("day_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  wentWell: text("went_well"),
  improve: text("improve"),
  gratitude: text("gratitude"),
  closedAt: timestamp("closed_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("day_unique").on(t.userId, t.date)]);

export const objectives = pgTable("objectives", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  description: text("description"),
  quarter: text("quarter").notNull(), // e.g. 2026-Q4
  /** The company-level objective this one supports. */
  parentId: uuid("parent_id"),
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  /** who set it up; they keep the right to edit it after handing it to an owner */
  creatorId: uuid("creator_id").references(() => users.id),
  niyyah: text("niyyah"),
  /** team: everyone sees it and it counts toward the team. personal: one person's own, counted only for them. */
  scope: text("scope").notNull().default("team"),
  archived: boolean("archived").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const keyResults = pgTable("key_results", {
  id: uuid("id").primaryKey().defaultRandom(),
  objectiveId: uuid("objective_id").notNull().references(() => objectives.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  creatorId: uuid("creator_id").references(() => users.id),
  /** how much this key result counts toward its objective (1 = normal) */
  weight: doublePrecision("weight").notNull().default(1),
  metric: metricEnum("metric").notNull().default("number"),
  startValue: doublePrecision("start_value").notNull().default(0),
  targetValue: doublePrecision("target_value").notNull().default(100),
  currentValue: doublePrecision("current_value").notNull().default(0),
  unit: text("unit"),
  confidence: integer("confidence").notNull().default(7), // 1..10
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("kr_obj_idx").on(t.objectiveId)]);

export const krCheckins = pgTable("kr_checkins", {
  id: uuid("id").primaryKey().defaultRandom(),
  keyResultId: uuid("key_result_id").notNull().references(() => keyResults.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id),
  value: doublePrecision("value").notNull(),
  confidence: integer("confidence").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Time spent on a task: minutes, on a given day, by a person. A task's hours are the sum of these. */
export const timeEntries = pgTable("time_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id),
  minutes: integer("minutes").notNull(),
  day: text("day").notNull(), // YYYY-MM-DD
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("time_entries_task_idx").on(t.taskId), index("time_entries_user_day_idx").on(t.userId, t.day)]);

/** A repeating task. Each matching day it puts one task on the assignee's Today. */
export const routines = pgTable("routines", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  description: text("description"),
  assigneeId: uuid("assignee_id").notNull().references(() => users.id),
  creatorId: uuid("creator_id").notNull().references(() => users.id),
  keyResultId: uuid("key_result_id").references(() => keyResults.id, { onDelete: "set null" }),
  priority: priorityEnum("priority").notNull().default("normal"),
  block: prayerEnum("block"),
  /** Weekdays it runs on, 0 = Sunday, e.g. "1,2,3,4,5,6". Empty when monthDay is set. */
  days: text("days").notNull().default(""),
  /** Day of month (1-31) for monthly routines. */
  monthDay: integer("month_day"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tasks = pgTable("tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Set on sub-tasks: the task they belong to. One level deep. Deleting the parent deletes them. */
  parentId: uuid("parent_id").references((): AnyPgColumn => tasks.id, { onDelete: "cascade" }),
  position: integer("position").notNull().default(0),
  number: serial("number").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  status: taskStatusEnum("status").notNull().default("todo"),
  /** Hours put into this task so far, as the team logs them. */
  hours: doublePrecision("hours").notNull().default(0),
  /** where the owner dragged it in their own lists; empty until they do */
  rank: doublePrecision("rank"),
  /** how long the doer thinks it will take, in hours */
  estimate: doublePrecision("estimate"),
  /** set while a timer runs; stopping it adds the time to hours */
  timerStartedAt: timestamp("timer_started_at", { withTimezone: true }),
  /** the intention behind the work, in the doer's own words */
  niyyah: text("niyyah"),
  priority: priorityEnum("priority").notNull().default("normal"),
  assigneeId: uuid("assignee_id").references(() => users.id),
  creatorId: uuid("creator_id").notNull().references(() => users.id),
  keyResultId: uuid("key_result_id").references(() => keyResults.id, { onDelete: "set null" }),
  dueDate: text("due_date"), // YYYY-MM-DD
  dueTime: text("due_time"), // HH:MM in the assignee's timezone
  /** When to remind the assignee (phone app and open browser tabs). */
  remindAt: timestamp("remind_at", { withTimezone: true }),
  block: prayerEnum("block"), // which part of the day
  routineId: uuid("routine_id").references(() => routines.id, { onDelete: "set null" }),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("tasks_assignee_idx").on(t.assigneeId), index("tasks_kr_idx").on(t.keyResultId), uniqueIndex("tasks_number_idx").on(t.number), uniqueIndex("tasks_routine_day_idx").on(t.routineId, t.dueDate), index("tasks_remind_idx").on(t.assigneeId, t.remindAt), index("tasks_parent_idx").on(t.parentId)]);

export const checklistItems = pgTable("checklist_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  done: boolean("done").notNull().default(false),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("checklist_task_idx").on(t.taskId)]);

export const requests = pgTable("requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  number: serial("number").notNull(),
  type: requestTypeEnum("type").notNull(),
  title: text("title").notNull(),
  body: text("body"),
  fromId: uuid("from_id").notNull().references(() => users.id),
  toId: uuid("to_id").notNull().references(() => users.id),
  taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
  keyResultId: uuid("key_result_id").references(() => keyResults.id, { onDelete: "set null" }),
  priority: priorityEnum("priority").notNull().default("normal"),
  status: requestStatusEnum("status").notNull().default("open"),
  dueDate: text("due_date"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("req_to_idx").on(t.toId), uniqueIndex("req_number_idx").on(t.number)]);

export const comments = pgTable("comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  parentType: text("parent_type").notNull(), // task | request
  parentId: uuid("parent_id").notNull(),
  authorId: uuid("author_id").notNull().references(() => users.id),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("comments_parent_idx").on(t.parentType, t.parentId)]);

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id),
  text: text("text").notNull(),
  href: text("href").notNull(),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("notif_user_idx").on(t.userId)]);

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("push_endpoint_idx").on(t.endpoint), index("push_user_idx").on(t.userId)]);

/** Confluence-style pages, nested under a parent page. Content is TipTap JSON, never raw HTML. */
export const pages = pgTable("pages", {
  id: uuid("id").primaryKey().defaultRandom(),
  number: serial("number").notNull(),
  parentId: uuid("parent_id"),
  title: text("title").notNull().default("Untitled"),
  emoji: text("emoji"),
  content: jsonb("content"),
  text: text("text").notNull().default(""), // plain text, for search
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
  objectiveId: uuid("objective_id").references(() => objectives.id, { onDelete: "set null" }),
  authorId: uuid("author_id").notNull().references(() => users.id),
  updatedById: uuid("updated_by_id").notNull().references(() => users.id),
  position: integer("position").notNull().default(0),
  archived: boolean("archived").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("pages_number_idx").on(t.number), index("pages_parent_idx").on(t.parentId)]);

export const pageVersions = pgTable("page_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  pageId: uuid("page_id").notNull().references(() => pages.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  content: jsonb("content"),
  authorId: uuid("author_id").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("page_versions_page_idx").on(t.pageId)]);

export const attachments = pgTable("attachments", {
  id: uuid("id").primaryKey().defaultRandom(),
  parentType: text("parent_type").notNull(), // task | request | page
  parentId: uuid("parent_id").notNull(),
  url: text("url").notNull(),
  pathname: text("pathname").notNull(),
  name: text("name").notNull(),
  contentType: text("content_type"),
  size: integer("size").notNull().default(0),
  uploaderId: uuid("uploader_id").notNull().references(() => users.id),
  /** Set when someone deletes the file; it stays recoverable for 30 days. */
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedById: uuid("deleted_by_id"),
  /** When the off-site copy of this file was made. */
  offsiteAt: timestamp("offsite_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("attachments_parent_idx").on(t.parentType, t.parentId)]);

/** One row per backup attempt, so admins can see backups are actually happening. */
export const backupRuns = pgTable("backup_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").notNull(), // nightly | manual
  pathname: text("pathname"),
  bytes: integer("bytes").notNull().default(0),
  rows: integer("rows").notNull().default(0),
  files: integer("files").notNull().default(0),
  ok: boolean("ok").notNull(),
  /** Off-site copy: "ok", "off" (not configured) or the error. */
  offsite: text("offsite"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Who changed what on a task, for the history tab. */
export const taskEvents = pgTable("task_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").notNull().references(() => users.id),
  field: text("field").notNull(),
  fromValue: text("from_value"),
  toValue: text("to_value"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("task_events_task_idx").on(t.taskId)]);

/** Security-relevant actions, visible to admins. */
export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: uuid("actor_id"),
  action: text("action").notNull(),
  target: text("target"),
  ip: text("ip"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("audit_created_idx").on(t.createdAt)]);

/** Failed sign-ins, for rate limiting. */
export const loginAttempts = pgTable("login_attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  ip: text("ip"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("login_attempts_email_idx").on(t.email, t.createdAt), index("login_attempts_ip_idx").on(t.ip, t.createdAt)]);

/** Every signed-in browser or phone. Revoking a row signs that device out. */
export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("web"), // web | device (phone app background sync)
  tokenHash: text("token_hash"), // device tokens only
  userAgent: text("user_agent"),
  ip: text("ip"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => [index("sessions_user_idx").on(t.userId), uniqueIndex("sessions_token_idx").on(t.tokenHash)]);

/** Workspace-wide settings an admin controls. */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type Routine = typeof routines.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Page = typeof pages.$inferSelect;
export type Request = typeof requests.$inferSelect;
export type Objective = typeof objectives.$inferSelect;
export type KeyResult = typeof keyResults.$inferSelect;
export type Prayer = (typeof prayerEnum.enumValues)[number];
export type SalahStatus = (typeof salahStatusEnum.enumValues)[number];
