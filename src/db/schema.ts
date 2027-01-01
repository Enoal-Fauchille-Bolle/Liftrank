import { sql } from "drizzle-orm";
import {
  blob,
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import {
  BLOCK_FILES,
  LOAD_ENTRY_KINDS,
  MAPPINGS,
  MEASURES,
  NOTE_KINDS,
  SCALE_BASES,
  STORED_FILES,
} from "../reference/enums.ts";

const quoted = (values: readonly string[]) =>
  sql.raw(values.map((v) => `'${v}'`).join(", "));

const ISO_DATE = "'[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'";
const ISO_DATE_TIME = `'[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]'`;
const ISO_DATE_TIME_UTC = `'[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]Z'`;

export const exercises = sqliteTable(
  "exercises",
  {
    name: text("name").primaryKey(),
    muscle: text("muscle").notNull(),
    // Key into `standards`; empty when none applies. Not a foreign key: an instance
    // may ship exercises without any standards file.
    standard: text("standard").notNull(),
    // NULL for cardio, which is tracked but never ranked.
    measure: text("measure", { enum: MEASURES }),
    mapping: text("mapping", { enum: MAPPINGS }).notNull(),
  },
  (t) => [
    check(
      "exercises_measure_valid",
      sql`${t.measure} IS NULL OR ${t.measure} IN (${quoted(MEASURES)})`,
    ),
    check(
      "exercises_mapping_valid",
      sql`${t.mapping} IN (${quoted(MAPPINGS)})`,
    ),
  ],
);

// What each source application calls an exercise. A name without a row stays unmapped.
export const exerciseNames = sqliteTable(
  "exercise_names",
  {
    source: text("source").notNull(),
    name: text("name").notNull(),
    exercise: text("exercise")
      .notNull()
      .references(() => exercises.name),
  },
  (t) => [primaryKey({ columns: [t.source, t.name] })],
);

// Rules are applied in `id` order: the first one covering a date wins.
export const loadRules = sqliteTable(
  "load_rules",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    exercise: text("exercise")
      .notNull()
      .references(() => exercises.name),
    fromDate: text("from_date").notNull(),
    // NULL while the rule is still in force.
    untilDate: text("until_date"),
    kind: text("kind", { enum: LOAD_ENTRY_KINDS }).notNull(),
    equipment: text("equipment"),
    comment: text("comment"),
  },
  (t) => [
    check(
      "load_rules_kind_valid",
      sql`${t.kind} IN (${quoted(LOAD_ENTRY_KINDS)})`,
    ),
    check(
      "load_rules_from_is_date",
      sql`${t.fromDate} GLOB ${sql.raw(ISO_DATE)}`,
    ),
    check(
      "load_rules_until_is_date",
      sql`${t.untilDate} IS NULL OR (${t.untilDate} GLOB ${sql.raw(ISO_DATE)} AND ${t.untilDate} >= ${t.fromDate})`,
    ),
    check(
      "load_rules_equipment_matches_kind",
      sql`(${t.kind} = 'add_empty_weight') = (${t.equipment} IS NOT NULL)`,
    ),
    check(
      "load_rules_comment_matches_kind",
      sql`${t.kind} = 'not_comparable' OR ${t.comment} IS NULL`,
    ),
  ],
);

// An equipment without a row has an unknown empty weight.
export const emptyWeights = sqliteTable(
  "empty_weights",
  {
    equipment: text("equipment").primaryKey(),
    weightKg: real("weight_kg").notNull(),
  },
  (t) => [check("empty_weights_not_negative", sql`${t.weightKg} >= 0`)],
);

export const standards = sqliteTable("standards", {
  key: text("key").primaryKey(),
});

// One row per threshold; `level` counts from 1, lowest level first.
export const standardThresholds = sqliteTable(
  "standard_thresholds",
  {
    standard: text("standard")
      .notNull()
      .references(() => standards.key, { onDelete: "cascade" }),
    bodyweight: real("bodyweight").notNull(),
    level: integer("level").notNull(),
    value: real("value").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.standard, t.bodyweight, t.level] }),
    check("standard_thresholds_bodyweight_positive", sql`${t.bodyweight} > 0`),
    check("standard_thresholds_level_positive", sql`${t.level} >= 1`),
  ],
);

/**
 * Standards typed by hand that have fewer than two body weights yet. They stay out of
 * the reference files, the merges and the ranking; the second row moves the draft into
 * `standards`.
 */
export const standardDrafts = sqliteTable("standard_drafts", {
  key: text("key").primaryKey(),
});

// The rows of a draft, shaped like `standard_thresholds`.
export const standardDraftThresholds = sqliteTable(
  "standard_draft_thresholds",
  {
    standard: text("standard")
      .notNull()
      .references(() => standardDrafts.key, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    bodyweight: real("bodyweight").notNull(),
    level: integer("level").notNull(),
    value: real("value").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.standard, t.bodyweight, t.level] }),
    check(
      "standard_draft_thresholds_bodyweight_positive",
      sql`${t.bodyweight} > 0`,
    ),
    check("standard_draft_thresholds_level_positive", sql`${t.level} >= 1`),
  ],
);

/**
 * A level added by hand at the top, waiting until every standard row has a value for
 * it (and, for a level scale, until its gap has ranks). Kept apart from the reference
 * files like the drafts; single row.
 */
export const pendingLevel = sqliteTable(
  "pending_level",
  {
    id: integer("id").primaryKey(),
    // The number of levels when it was added: the pending one is `levels + 1`.
    levels: integer("levels").notNull(),
    percentile: real("percentile").notNull(),
  },
  (t) => [
    check("pending_level_single_row", sql`${t.id} = 1`),
    check("pending_level_levels", sql`${t.levels} >= 1`),
    check(
      "pending_level_percentile",
      sql`${t.percentile} >= 0 AND ${t.percentile} <= 100`,
    ),
  ],
);

// The values typed so far for the pending level, one per standard or draft row.
export const pendingLevelValues = sqliteTable(
  "pending_level_values",
  {
    standard: text("standard").notNull(),
    draft: integer("draft", { mode: "boolean" }).notNull(),
    bodyweight: real("bodyweight").notNull(),
    value: real("value").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.standard, t.draft, t.bodyweight] }),
    check("pending_level_values_not_negative", sql`${t.value} >= 0`),
  ],
);

// Level scales: the rank names of the pending level's gap, lowest first.
export const pendingLevelRanks = sqliteTable("pending_level_ranks", {
  position: integer("position").primaryKey(),
  name: text("name").notNull(),
});

// Percentile at zero (`position` 0) and at each threshold (`position` 1 and up).
export const percentileAnchors = sqliteTable(
  "percentile_anchors",
  {
    position: integer("position").primaryKey(),
    percentile: real("percentile").notNull(),
  },
  (t) => [check("percentile_anchors_position", sql`${t.position} >= 0`)],
);

// One row per reference file whose data is loaded. A row count cannot tell, since an
// empty load-rules.csv is a valid file.
export const referenceFiles = sqliteTable(
  "reference_files",
  {
    file: text("file", { enum: STORED_FILES }).primaryKey(),
  },
  (t) => [
    check("reference_files_known", sql`${t.file} IN (${quoted(STORED_FILES)})`),
  ],
);

/**
 * What each hand edit changed, so a merge can rebuild the last file loaded by undoing
 * the notes. One original value per row, written as in the file (`82.5`), null for a
 * JSON null and for the rows that hold no value. Keyed files note cells and rows; block
 * files keep their whole original content at the first edit, with a marker row (empty
 * key and field) so an empty original stays distinct from no note.
 */
export const referenceNotes = sqliteTable(
  "reference_notes",
  {
    file: text("file", { enum: STORED_FILES }).notNull(),
    // The row's key, or its position or section in a block file.
    rowKey: text("row_key").notNull(),
    // The second part of a two-part key (exercise names, thresholds), empty otherwise.
    rowKey2: text("row_key2").notNull().default(""),
    // The file's column, empty for a note about a whole row.
    field: text("field").notNull(),
    kind: text("kind", { enum: NOTE_KINDS }).notNull(),
    original: text("original"),
  },
  (t) => [
    primaryKey({ columns: [t.file, t.rowKey, t.rowKey2, t.field] }),
    check(
      "reference_notes_file_known",
      sql`${t.file} IN (${quoted(STORED_FILES)})`,
    ),
    check(
      "reference_notes_kind_valid",
      sql`${t.kind} IN (${quoted(NOTE_KINDS)})`,
    ),
    check(
      "reference_notes_kind_matches_file",
      sql`(${t.kind} = 'block') = (${t.file} IN (${quoted(BLOCK_FILES)}))`,
    ),
    check(
      "reference_notes_added_is_row",
      sql`${t.kind} <> 'added' OR (${t.field} = '' AND ${t.original} IS NULL)`,
    ),
    check(
      "reference_notes_cell_named",
      sql`${t.kind} NOT IN ('changed', 'deleted') OR ${t.field} <> ''`,
    ),
  ],
);

// Single row: the rank scale in force.
export const rankScale = sqliteTable(
  "rank_scale",
  {
    id: integer("id").primaryKey(),
    basis: text("basis", { enum: SCALE_BASES }).notNull(),
    // Percentile scales only.
    ceiling: real("ceiling"),
    // Level scales only: the rank reached at the last threshold.
    top: text("top"),
  },
  (t) => [
    check("rank_scale_single_row", sql`${t.id} = 1`),
    check(
      "rank_scale_basis_valid",
      sql`${t.basis} IN (${quoted(SCALE_BASES)})`,
    ),
    check(
      "rank_scale_fields_match_basis",
      sql`(${t.basis} = 'percentile' AND ${t.top} IS NULL) OR (${t.basis} = 'level' AND ${t.top} IS NOT NULL AND ${t.ceiling} IS NULL)`,
    ),
  ],
);

// Percentile scales: ranks from lowest to highest, each with its share of the population.
export const scaleRanks = sqliteTable(
  "scale_ranks",
  {
    position: integer("position").primaryKey(),
    name: text("name").notNull(),
    share: real("share").notNull(),
  },
  (t) => [check("scale_ranks_share_positive", sql`${t.share} > 0`)],
);

// How the site draws the emblem of a rank; the ranking never reads it.
export const rankEmblems = sqliteTable(
  "rank_emblems",
  {
    name: text("name").primaryKey(),
    // `#rrggbb`, or null for a neutral disc.
    color: text("color"),
    // Dots on the disc, or null to count them from the number ending the name.
    dots: integer("dots"),
    // Group of the rank on charts, or null to show its own name.
    family: text("family"),
  },
  (t) => [
    check(
      "rank_emblems_color_valid",
      sql`${t.color} IS NULL OR ${t.color} GLOB '#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]'`,
    ),
    check(
      "rank_emblems_dots_valid",
      sql`${t.dots} IS NULL OR (${t.dots} BETWEEN 1 AND 12)`,
    ),
    check(
      "rank_emblems_family_named",
      sql`${t.family} IS NULL OR ${t.family} <> ''`,
    ),
  ],
);

// Level scales: the divisions of each level, from below the first threshold upwards.
export const scaleDivisions = sqliteTable(
  "scale_divisions",
  {
    level: integer("level").notNull(),
    position: integer("position").notNull(),
    name: text("name").notNull(),
  },
  (t) => [primaryKey({ columns: [t.level, t.position] })],
);

// Single row: a weight stored before weights had dates. It ranks nothing and stays
// until it is given a date, because any date chosen for it would be a guess.
export const profile = sqliteTable(
  "profile",
  {
    id: integer("id").primaryKey(),
    bodyweight: real("bodyweight").notNull(),
  },
  (t) => [
    check("profile_single_row", sql`${t.id} = 1`),
    check("profile_bodyweight_positive", sql`${t.bodyweight} > 0`),
  ],
);

// One row per dated body weight: a date uses the latest one dated that day or before.
export const bodyweights = sqliteTable(
  "bodyweights",
  {
    date: text("date").primaryKey(),
    bodyweight: real("bodyweight").notNull(),
  },
  (t) => [
    check("bodyweights_date_is_date", sql`${t.date} GLOB ${sql.raw(ISO_DATE)}`),
    check("bodyweights_positive", sql`${t.bodyweight} > 0`),
  ],
);

// One row per set, whatever application it came from. The exercise stays as the source
// writes it and is mapped to the catalog when read, so a new mapping needs no re-import.
export const sets = sqliteTable(
  "sets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    source: text("source").notNull(),
    // Local time of the session start, `YYYY-MM-DDTHH:MM`.
    startedAt: text("started_at").notNull(),
    exercise: text("exercise").notNull(),
    setNumber: integer("set_number").notNull(),
    // Order in the source file, which breaks ties when ranking.
    position: integer("position").notNull(),
    warmup: integer("warmup", { mode: "boolean" }).notNull(),
    loadKg: real("load_kg"),
    reps: integer("reps"),
    // Repetitions in reserve.
    rir: real("rir"),
    durationSeconds: real("duration_seconds"),
    // Its own ranking mark: false when taken out by hand, true when put back under a
    // workout, exercise or muscle taken out, null when it follows them.
    counted: integer("counted", { mode: "boolean" }),
  },
  (t) => [
    // The same set seen again, in a later export, is the same row.
    uniqueIndex("sets_identity").on(
      t.source,
      t.startedAt,
      t.exercise,
      t.setNumber,
    ),
    check("sets_source_named", sql`${t.source} <> ''`),
    check(
      "sets_started_at_valid",
      sql`${t.startedAt} GLOB ${sql.raw(ISO_DATE_TIME)}`,
    ),
    check("sets_exercise_named", sql`${t.exercise} <> ''`),
    check("sets_set_number_valid", sql`${t.setNumber} >= 0`),
    check("sets_position_valid", sql`${t.position} >= 0`),
    check("sets_reps_valid", sql`${t.reps} IS NULL OR ${t.reps} >= 0`),
    check("sets_rir_valid", sql`${t.rir} IS NULL OR ${t.rir} >= 0`),
    check(
      "sets_duration_valid",
      sql`${t.durationSeconds} IS NULL OR ${t.durationSeconds} >= 0`,
    ),
  ],
);

export const MARK_KINDS = ["workout", "exercise", "muscle"] as const;

/**
 * Wholes taken out of the ranking, or an exercise put back under its muscle. A workout is
 * named by its start, `YYYY-MM-DDTHH:MM`; an exercise and a muscle by their catalog name.
 * The marks of single sets live on `sets.counted`.
 */
export const rankingMarks = sqliteTable(
  "ranking_marks",
  {
    kind: text("kind", { enum: MARK_KINDS }).notNull(),
    name: text("name").notNull(),
    counted: integer("counted", { mode: "boolean" }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.kind, t.name] }),
    check(
      "ranking_marks_kind_valid",
      sql`${t.kind} IN (${quoted(MARK_KINDS)})`,
    ),
    check("ranking_marks_name_named", sql`${t.name} <> ''`),
    // Only an exercise can be put back: a workout or a muscle has nothing above it.
    check(
      "ranking_marks_counted_valid",
      sql`${t.kind} = 'exercise' OR ${t.counted} = 0`,
    ),
  ],
);

// Single row: the only account of the instance.
export const user = sqliteTable(
  "user",
  {
    id: integer("id").primaryKey(),
    username: text("username").notNull(),
    // Self-describing `scrypt` string: parameters and salt are stored with the hash.
    passwordHash: text("password_hash").notNull(),
    // Local time, `YYYY-MM-DDTHH:MM`.
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    check("user_single_row", sql`${t.id} = 1`),
    check("user_username_named", sql`${t.username} <> ''`),
    check("user_password_hash_set", sql`${t.passwordHash} <> ''`),
    check(
      "user_created_at_valid",
      sql`${t.createdAt} GLOB ${sql.raw(ISO_DATE_TIME)}`,
    ),
  ],
);

// Server-side login sessions. There is one user, so no user reference. The id is the
// SHA-256 of the cookie value, so a leaked database holds no usable session.
export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    // UTC, `YYYY-MM-DDTHH:MM:SSZ`.
    createdAt: text("created_at").notNull(),
    expiresAt: text("expires_at").notNull(),
    // The User-Agent the browser sent, cut to 512 characters, so the owner can tell the
    // devices apart. Empty when the browser sent none; null for a login made before the
    // column existed, until its next request.
    userAgent: text("user_agent"),
    // UTC, `YYYY-MM-DDTHH:MM:SSZ`, saved at most once a minute.
    lastSeenAt: text("last_seen_at"),
  },
  (t) => [
    check("session_id_set", sql`${t.id} <> ''`),
    check(
      "session_user_agent_short",
      sql`${t.userAgent} IS NULL OR length(${t.userAgent}) <= 512`,
    ),
    check(
      "session_last_seen_at_valid",
      sql`${t.lastSeenAt} IS NULL OR ${t.lastSeenAt} GLOB ${sql.raw(ISO_DATE_TIME_UTC)}`,
    ),
    check(
      "session_created_at_valid",
      sql`${t.createdAt} GLOB ${sql.raw(ISO_DATE_TIME_UTC)}`,
    ),
    check(
      "session_expires_at_valid",
      sql`${t.expiresAt} GLOB ${sql.raw(ISO_DATE_TIME_UTC)}`,
    ),
  ],
);

export const ASSISTANT_PROVIDERS = [
  "anthropic",
  "openai",
  "compatible",
] as const;
export const ASSISTANT_ROLES = ["user", "assistant"] as const;
export const ASSISTANT_CARD_KINDS = [
  "marks",
  "bodyweight",
  "exercise_name",
] as const;
/** What a request to the AI was for: a step of an answer, or the title. */
export const ASSISTANT_PURPOSES = ["answer", "title"] as const;
export const ASSISTANT_CARD_STATES = [
  "proposed",
  "approved",
  "refused",
  "outdated",
] as const;

// Single row: how to reach the AI. Left out of backups, like the account.
export const assistantSettings = sqliteTable(
  "assistant_settings",
  {
    id: integer("id").primaryKey(),
    provider: text("provider", { enum: ASSISTANT_PROVIDERS }).notNull(),
    // Only a compatible provider has an address of its own.
    address: text("address"),
    // Encrypted with the secret kept beside the database; null when none is needed.
    apiKey: blob("api_key", { mode: "buffer" }),
    model: text("model"),
  },
  (t) => [
    check("assistant_settings_single_row", sql`${t.id} = 1`),
    check(
      "assistant_settings_provider_valid",
      sql`${t.provider} IN (${quoted(ASSISTANT_PROVIDERS)})`,
    ),
    check(
      "assistant_settings_address_valid",
      sql`(${t.provider} = 'compatible') = (${t.address} IS NOT NULL) AND ${t.address} IS NOT ''`,
    ),
    check("assistant_settings_model_named", sql`${t.model} IS NOT ''`),
  ],
);

export const assistantConversations = sqliteTable(
  "assistant_conversations",
  {
    // Never reused, so a page left open cannot write to another conversation.
    id: integer("id").primaryKey({ autoIncrement: true }),
    // Written by the AI; null until then.
    title: text("title"),
    // UTC, `YYYY-MM-DDTHH:MM:SSZ`.
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    // Null follows the model of the settings until the next question.
    model: text("model"),
  },
  (t) => [
    check("assistant_conversations_title_named", sql`${t.title} IS NOT ''`),
    check(
      "assistant_conversations_created_at_valid",
      sql`${t.createdAt} GLOB ${sql.raw(ISO_DATE_TIME_UTC)}`,
    ),
    check(
      "assistant_conversations_updated_at_valid",
      sql`${t.updatedAt} GLOB ${sql.raw(ISO_DATE_TIME_UTC)}`,
    ),
  ],
);

export const assistantMessages = sqliteTable(
  "assistant_messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    conversation: integer("conversation")
      .notNull()
      .references(() => assistantConversations.id, { onDelete: "cascade" }),
    role: text("role", { enum: ASSISTANT_ROLES }).notNull(),
    // JSON list of parts, in no provider's format, so changing provider keeps them.
    parts: text("parts").notNull(),
    // True for an answer cut short by the user: what was written is kept.
    stopped: integer("stopped", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [
    index("assistant_messages_conversation").on(t.conversation),
    check(
      "assistant_messages_role_valid",
      sql`${t.role} IN (${quoted(ASSISTANT_ROLES)})`,
    ),
    check("assistant_messages_parts_json", sql`json_valid(${t.parts})`),
  ],
);

// One row per request the provider bills: each step of an answer, kept or not, and the
// title. The model is written here, as a conversation may change it.
export const assistantUsage = sqliteTable(
  "assistant_usage",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    conversation: integer("conversation")
      .notNull()
      .references(() => assistantConversations.id, { onDelete: "cascade" }),
    model: text("model").notNull(),
    purpose: text("purpose", { enum: ASSISTANT_PURPOSES }).notNull(),
    // In tokens.
    input: integer("input").notNull(),
    output: integer("output").notNull(),
    // In dollars; null when the provider does not say.
    cost: real("cost"),
  },
  (t) => [
    index("assistant_usage_conversation").on(t.conversation),
    check(
      "assistant_usage_purpose_valid",
      sql`${t.purpose} IN (${quoted(ASSISTANT_PURPOSES)})`,
    ),
    check(
      "assistant_usage_tokens_valid",
      sql`${t.input} >= 0 AND ${t.output} >= 0`,
    ),
    check("assistant_usage_cost_valid", sql`${t.cost} >= 0`),
  ],
);

// What is known of a model: the most tokens it takes, as its provider says, and its
// rates, typed by the user in dollars per million tokens.
export const assistantModels = sqliteTable(
  "assistant_models",
  {
    model: text("model").primaryKey(),
    context: integer("context"),
    inputRate: real("input_rate"),
    outputRate: real("output_rate"),
  },
  (t) => [
    check("assistant_models_context_valid", sql`${t.context} > 0`),
    check(
      "assistant_models_rates_valid",
      sql`(${t.inputRate} IS NULL) = (${t.outputRate} IS NULL) AND (${t.inputRate} IS NULL OR (${t.inputRate} >= 0 AND ${t.outputRate} >= 0))`,
    ),
  ],
);

// A change the assistant proposes, written only once the user approves it.
export const assistantCards = sqliteTable(
  "assistant_cards",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    conversation: integer("conversation")
      .notNull()
      .references(() => assistantConversations.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ASSISTANT_CARD_KINDS }).notNull(),
    // JSON, its shape set by the kind.
    change: text("change").notNull(),
    state: text("state", { enum: ASSISTANT_CARD_STATES })
      .notNull()
      .default("proposed"),
  },
  (t) => [
    index("assistant_cards_conversation").on(t.conversation),
    check(
      "assistant_cards_kind_valid",
      sql`${t.kind} IN (${quoted(ASSISTANT_CARD_KINDS)})`,
    ),
    check(
      "assistant_cards_state_valid",
      sql`${t.state} IN (${quoted(ASSISTANT_CARD_STATES)})`,
    ),
    check("assistant_cards_change_json", sql`json_valid(${t.change})`),
  ],
);

// Single row: the conversation left open, the same on every device; null for a new one.
export const assistantPlace = sqliteTable(
  "assistant_place",
  {
    id: integer("id").primaryKey(),
    conversation: integer("conversation").references(
      () => assistantConversations.id,
      { onDelete: "set null" },
    ),
  },
  (t) => [check("assistant_place_single_row", sql`${t.id} = 1`)],
);
