import { getConnInfo } from "@hono/node-server/conninfo";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { JSX } from "hono/jsx/jsx-runtime";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { contextStorage } from "hono/context-storage";
import { csrf } from "hono/csrf";
import { renderToString } from "hono/jsx/dom/server";
import { streamSSE } from "hono/streaming";
import { HTTPException } from "hono/http-exception";
import { eq } from "drizzle-orm";
import { Answers } from "../assistant/answers.ts";
import { connect } from "../assistant/connect.ts";
import { AssistantError } from "../assistant/errors.ts";
import { excerpt, messageText } from "../assistant/instructions.ts";
import { tryModel } from "../assistant/try-model.ts";
import {
  loadKnownModels,
  loadPaidRequests,
  saveModelContexts,
  saveModelRates,
  usedModels,
} from "../db/assistant-usage.ts";
import {
  deleteAssistantAccess,
  loadAssistantAccess,
  saveAssistantAccess,
  saveAssistantModel,
  type AssistantAccess,
} from "../db/assistant-settings.ts";
import type { Db } from "../db/client.ts";
import {
  addMessage,
  answerCard,
  deleteConversation,
  listConversations,
  loadCard,
  loadConversation,
  loadMessages,
  openConversation,
  openedConversation,
  setConversationModel,
  startConversation,
  undoRefusal,
  type Conversation,
} from "../db/conversations.ts";
import { SecretBox } from "../db/secret-box.ts";
import {
  loadRankingData,
  loadRankingViews,
  type RankingViews,
} from "../db/ranking-data.ts";
import {
  loadRankEmblems,
  loadReferenceParts,
  referenceReady,
  removeReferenceFile,
  saveHandEdit,
  saveReferenceParts,
} from "../db/reference.ts";
import type { ExerciseName, ReferenceParts } from "../reference/types.ts";
import {
  nameSetCount,
  setSources,
  unlinkedNames,
} from "../db/exercise-names.ts";
import {
  exerciseUsers,
  isUsed,
  renamedUsers,
  type ExerciseUsers,
} from "../db/exercise-users.ts";
import {
  importSets,
  loadWorkoutStarts,
  sessionDates,
  type SetValues,
} from "../db/sets.ts";
import { saveMarks } from "../db/marks.ts";
import { makeBackup, RestoreError, restoreBackup } from "../db/backup.ts";
import { eraseData, isEraseChoice, type EraseChoice } from "../db/erase.ts";
import {
  addBodyweight,
  bodyweightOn,
  dateUndatedBodyweight,
  deleteBodyweight,
  editBodyweight,
  loadBodyweights,
  planBodyweightMerge,
  undatedBodyweight,
} from "../db/bodyweights.ts";
import { parseWorkoutFile } from "../import/workouts.ts";
import { ImportError } from "../import/types.ts";
import type { StoredFile } from "../reference/enums.ts";
import {
  checkReferenceParts,
  checkReferenceUpdate,
  FILES,
  memorySource,
} from "../reference/files.ts";
import {
  exerciseTyped,
  NEW_EXERCISE,
  readExercise,
  withExercise,
  type ExerciseProblem,
  type ExerciseTyped,
} from "./exercise-form.ts";
import {
  exerciseNameTyped,
  nameLabel,
  newExerciseName,
  readExerciseName,
  withExerciseName,
  type ExerciseNameProblem,
  type ExerciseNameTyped,
} from "./exercise-name-form.ts";
import {
  ExerciseNameDeletePage,
  ExerciseNameFormPage,
  ExerciseNamesPage,
} from "./pages/exercise-names-edit.tsx";
import {
  movedLoadRule,
  newLoadRule,
  readLoadRule,
  ruleAt,
  loadRuleTyped,
  withLoadRule,
  type LoadRuleProblem,
  type LoadRuleTyped,
} from "./load-rule-form.ts";
import {
  LoadRuleDeletePage,
  LoadRuleFormPage,
  LoadRulesPage,
  ruleLabel,
} from "./pages/load-rules-edit.tsx";
import {
  emptyWeightTyped,
  equipmentUsers,
  NEW_EMPTY_WEIGHT,
  readEmptyWeight,
  renamedEquipment,
  withEmptyWeight,
  type EmptyWeightProblem,
  type EmptyWeightTyped,
} from "./empty-weight-form.ts";
import {
  exercisesRenamedStandard,
  levelCount,
  newStandardRow,
  numberText,
  readStandardKey,
  readStandardRow,
  renamedStandard,
  rowOf,
  standardRowTyped,
  standardUsers,
  withoutStandardRow,
  withStandard,
  withStandardRow,
  type StandardKeyTyped,
  type StandardProblem,
  type StandardRowTyped,
} from "./standard-form.ts";
import {
  StandardDeletePage,
  StandardKeyFormPage,
  standardPath,
  StandardPage,
  StandardRenamePage,
  StandardRowDeletePage,
  StandardRowFormPage,
  StandardsPage,
} from "./pages/standards-edit.tsx";
import {
  deleteStandardDraft,
  loadStandardDrafts,
  saveStandardDraft,
  type Tx,
  writeStandardDraft,
} from "../db/standard-drafts.ts";
import {
  deletePendingLevel,
  deletePendingValues,
  loadPendingLevel,
  movePendingRow,
  movePendingStandard,
  pendingRowKey,
  writePendingLevel,
} from "../db/pending-level.ts";
import {
  levelRows,
  needsRanks,
  pendingComplete,
  pendingTyped,
  readAnchors,
  readPendingLevel,
  scaleNames,
  withLevelAdded,
  withTopLevelDeleted,
  type LevelProblem,
  type PendingTyped,
} from "./level-form.ts";
import {
  LevelDeletePage,
  PENDING_LEVEL_PATH,
  PendingCancelPage,
  PendingLevelPage,
  PercentilesPage,
  type PendingProgress,
} from "./pages/levels-edit.tsx";
import {
  RankDeletePage,
  RankFormPage,
  ScalePage,
  SCALE_START_PATH,
  SCALE_SWITCH_PATH,
  StartScalePage,
  SwitchConfirmPage,
  SwitchScalePage,
} from "./pages/scale-edit.tsx";
import { exampleScale } from "./example-scale.ts";
import {
  emptyZone,
  listOrder,
  movedRank,
  newRankTyped,
  readCeiling,
  rankHolders,
  readRank,
  rankTyped,
  splitFamily,
  startScale,
  startTyped,
  switchedScale,
  switchTyped,
  topRank,
  withoutRank,
  withRank,
  type RankProblem,
  type RankTyped,
  type StartTyped,
  type SwitchTyped,
} from "./scale-form.ts";
import {
  EmptyWeightDeletePage,
  EmptyWeightFormPage,
  EmptyWeightRenamePage,
  EmptyWeightsPage,
} from "./pages/empty-weights-edit.tsx";
import {
  ExerciseDeletePage,
  ExerciseFormPage,
  ExerciseRenamePage,
  ExercisesPage,
} from "./pages/exercises-edit.tsx";
import { applyMergeChoices } from "../reference/merge.ts";
import type { ReferenceNote } from "../reference/notes.ts";
import { user } from "../db/schema.ts";
import {
  comparableLoad,
  latestSetDate,
  rankHistory,
  type Exercise,
  type RankingData,
  type StandardRow,
  type WorkoutSet,
} from "../ranking/index.ts";
import {
  hashPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  verifyPassword,
  type ScryptParams,
} from "./auth/password.ts";
import {
  createSession,
  deleteAllSessions,
  deleteExpiredSessions,
  deleteOtherSessions,
  deleteSession,
  deleteSessionById,
  findSession,
  listSessions,
  SESSION_LIFETIME_DAYS,
  sessionIdOf,
  touchSession,
} from "./auth/sessions.ts";
import {
  RESET_CODE_MINUTES,
  type ResetCheck,
  type ResetCode,
} from "./auth/reset-code.ts";
import type { PasswordTries } from "./auth/password-tries.ts";
import type { SetupCode } from "./auth/setup-code.ts";
import type { LoginThrottle } from "./auth/throttle.ts";
import { loadFonts } from "./fonts.ts";
import { CLIENT_SCRIPTS, loadClientScript } from "./client-script.ts";
import { compareFrench } from "./collate.ts";
import {
  buildHistory,
  buildSessions,
  exerciseCurve,
  exerciseSessions,
  frenchDate,
  performanceCurve,
  rankLadder,
  setWorth,
} from "./history.ts";
import {
  buildCalculator,
  isCalculable,
  localIsoDate,
  setCalculatorPath,
} from "./calculator.ts";
import { neededChart } from "./needed.ts";
import { currentRanks, outOfWindow, weightGap } from "./current-ranks.ts";
import {
  exerciseLabel,
  hasMarks,
  loggedSet,
  markedSessionRank,
  retired,
  workoutTime,
} from "./marks.ts";
import {
  canSwitchExercise,
  markChanges,
  parseMarkRequest,
  setSwitch,
  switchableMuscles,
} from "./mark-form.ts";
import { previewMarks } from "./mark-preview.ts";
import { MarkConfirmPage } from "./pages/mark-confirm.tsx";
import type { NavPage } from "./pages/layout.tsx";
import {
  SettingsPage,
  type SettingsError,
  type SettingsErrorField,
  type SettingsSaved,
} from "./pages/settings.tsx";
import { spendingOf } from "./assistant-cost.ts";
import { readAccessForm } from "./assistant-form.ts";
import { readRates } from "./assistant-rates-form.ts";
import { approveCard, cardView, doneText } from "./assistant-changes.ts";
import { assistantReads } from "./assistant-reads.ts";
import { chartMissing, type ChartSources } from "./pages/assistant-chart.tsx";
import {
  AssistantPage,
  LivePart,
  livePart,
  LiveText,
  QUESTION_MAX,
  type AssistantView,
  type ListState,
  type PartSources,
} from "./pages/assistant.tsx";
import type {
  AssistantOutcome,
  AssistantSection,
  RatedModel,
} from "./pages/assistant-settings.tsx";
import type { DevicesOutcome } from "./pages/devices.tsx";
import { CalculatorPage } from "./pages/calculator.tsx";
import {
  chartChoice,
  ExercisePage,
  type ExerciseView,
  SESSION_LIMIT,
} from "./pages/exercise.tsx";
import { future } from "./future.ts";
import {
  historyPane,
  HistoryPage,
  type HistoryView,
} from "./pages/history.tsx";
import {
  SessionDayPage,
  SessionsPage,
  type SessionDayView,
  type SessionsView,
} from "./pages/sessions.tsx";
import {
  chooseMonth,
  monthOf,
  sessionDays,
  sessionDetail,
  sessionPath,
  shiftMonth,
} from "./sessions.ts";
import {
  RecordsPage,
  type RecordGrouping,
  type RecordsView,
} from "./pages/records.tsx";
import { findRecords, rankRecords } from "./records.ts";
import { cardExercises } from "./card-exercises.ts";
import { buildExport, exerciseGroups, parseExportChoices } from "./export.ts";
import {
  ExportDocumentPage,
  ExportPage,
  type ExportDocumentView,
  type ExportView,
} from "./pages/export.tsx";
import { HomePage, type HomeRanking } from "./pages/home.tsx";
import {
  countText,
  editPath,
  EXERCISE_NAMES_PATH,
  EXERCISES_PATH,
  LOAD_RULES_PATH,
  EMPTY_WEIGHTS_PATH,
  STANDARDS_PATH,
  PERCENTILES_PATH,
  SCALE_PATH,
  type FileOutcome,
  ImportPage,
  isDownloadable,
  isRemovable,
  savedCounts,
} from "./pages/import.tsx";
import { cellsText, partCells, profileText } from "../reference/cells.ts";
import { LoginPage } from "./pages/login.tsx";
import { ReferenceMergePage } from "./pages/reference-merge.tsx";
import {
  mergedNotes,
  mergedTexts,
  parseMergePicks,
  planReferenceMerge,
} from "./reference-merge.ts";
import { MessagePage } from "./pages/message.tsx";
import {
  ResetCodePage,
  ResetPasswordPage,
  ResetRequestPage,
  type PasswordField,
} from "./pages/reset.tsx";
import {
  SetupAccountPage,
  SetupCodePage,
  type AccountField,
} from "./pages/setup.tsx";
import { loadIcons } from "./icons.ts";
import { faviconSvg } from "./pages/favicon.ts";
import { uncoveredSessions } from "./bodyweight-notice.ts";
import {
  isIsoDate,
  kgText,
  parseBodyweight,
  parseBodyweightDate,
  type BodyweightProblem,
} from "./bodyweight-form.ts";
import type {
  BodyweightForm,
  BodyweightOutcome,
} from "./pages/bodyweights.tsx";
import { STYLE } from "./style.ts";
import { PageContext, parseTheme, THEME_COOKIE } from "./theme.ts";
import {
  detectLanguage,
  LANGUAGE_COOKIE,
  localized,
  parseLanguageChoice,
  text,
} from "./language.ts";

export const SESSION_COOKIE = "liftrank_session";
/** The exercise the calculator last showed, for an address that names none. */
export const CALCULATOR_EXERCISE_COOKIE = "liftrank_calc_exercise";
/** Set while the list of conversations is hidden in this browser. */
const CHAT_LIST_COOKIE = "liftrank_assistant_list";
/** Largest import accepted: years of Hevy history weigh a few megabytes. */
export const IMPORT_MAX_BYTES = 32 * 1024 * 1024;
/** The settings page waits for the list, so a silent provider cannot hold it for long. */
const MODEL_LIST_TIMEOUT_MS = 10_000;
/** A model installed at home may first have to load. */
const MODEL_TEST_TIMEOUT_MS = 60_000;
const MODEL_NAME_MAX = 200;
/** Between two sendings of an answer being written. */
const LIVE_PAUSE_MS = 80;
/** A proxy may close a connection that stays silent, as while the AI thinks. */
const LIVE_SILENCE_MS = 15_000;
/** Stands for the title of a conversation until the AI has written it. */
const UNTITLED_MAX = 60;
const REFERENCE_NAMES: ReadonlySet<string> = new Set(Object.values(FILES));

export interface AppDeps {
  readonly db: Db;
  readonly setupCode: SetupCode;
  readonly resetCode: ResetCode;
  readonly throttle: LoginThrottle;
  /** Wrong current passwords on the settings page, per session. */
  readonly passwordTries: PasswordTries;
  /** Receives one line per security event, for the logs and Fail2Ban. */
  readonly log?: (line: string) => void;
  readonly now?: () => Date;
  /** Seals the API key of the assistant. By default its secret ends with the server. */
  readonly secretBox?: SecretBox;
  /** Given a function that stops the answers being written and saves them. */
  readonly onClose?: (close: () => Promise<void>) => void;
  /** Tests use cheap settings; the default is the real cost. */
  readonly passwordParams?: ScryptParams;
  /** Largest import, `IMPORT_MAX_BYTES` by default. */
  readonly importMaxBytes?: number;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Local time, `YYYY-MM-DDTHH:MM`. */
const localMinute = (d: Date) =>
  `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

const DEVICES_OUTCOMES: readonly DevicesOutcome[] = [
  "logged-out",
  "logged-out-others",
  "gone",
];

const userAgentOf = (c: Context) => c.req.header("user-agent") ?? "";

const field = (body: Record<string, unknown>, name: string): string => {
  const value = body[name];
  return typeof value === "string" ? value : "";
};

/** Every text field of a form, by name; a repeated name keeps its first value. */
function formFields(body: Record<string, unknown>): Map<string, string> {
  const out = new Map<string, string>();
  for (const [name, value] of Object.entries(body)) {
    const first: unknown = Array.isArray(value) ? value[0] : value;
    if (typeof first === "string") out.set(name, first);
  }
  return out;
}

/** Every text value a form sent under `name`. */
const fieldValues = (body: Record<string, unknown>, name: string): string[] => {
  const value = body[name];
  return (Array.isArray(value) ? value : [value]).filter(
    (v): v is string => typeof v === "string",
  );
};

/** The page a switch form came from, never another site ("//host" or "/\host"). */
const backPage = (body: Record<string, unknown>): string => {
  const back = field(body, "back");
  return /^\/(?![/\\])/.test(back) ? back : "/";
};

/** What is wrong with a new password and its confirmation, if anything. */
function passwordProblem(
  password: string,
  confirm: string,
): { readonly error: string; readonly field: PasswordField } | undefined {
  // Characters, not UTF-16 units: an emoji counts once.
  const length = Array.from(password).length;
  if (length < PASSWORD_MIN_LENGTH) {
    return {
      error: text().setup.passwordTooShort(PASSWORD_MIN_LENGTH),
      field: "password",
    };
  }
  if (length > PASSWORD_MAX_LENGTH) {
    return {
      error: text().setup.passwordTooLong(PASSWORD_MAX_LENGTH),
      field: "password",
    };
  }
  if (password !== confirm) {
    return { error: text().setup.mismatch, field: "confirm" };
  }
  return undefined;
}

/**
 * The page to come back to after a theme change. A page answering a form, such as a
 * refused account form, cannot be loaded again: it goes back to the page of the form.
 */
function backPath(c: Context): string {
  const url = new URL(c.req.url);
  if (c.req.method === "GET") return url.pathname;
  const referer = URL.parse(c.req.header("referer") ?? "");
  return referer?.origin === url.origin ? referer.pathname : "/";
}

/** Renders a page with the theme and language choice from their cookies, and the path back. */
function page(
  c: Context,
  node: JSX.Element,
  status?: ContentfulStatusCode,
  headers?: Record<string, string>,
) {
  const info = {
    theme: parseTheme(getCookie(c, THEME_COOKIE)),
    languageChoice: parseLanguageChoice(getCookie(c, LANGUAGE_COOKIE)),
    path: backPath(c),
  };
  return c.html(
    <PageContext.Provider value={info}>{node}</PageContext.Provider>,
    status,
    headers,
  );
}

/**
 * The button of an exercise page: put back when a mark takes it out, take out otherwise.
 * None for an exercise the ranking can never rank.
 */
function exerciseMark(
  exercise: Exercise,
  views: RankingViews,
): { to: "out" | "back" | "follow"; out: boolean } | undefined {
  if (!canSwitchExercise(exercise.name, views.all)) return undefined;
  const own = views.marks.exercises.get(exercise.name);
  const muscleOut = views.marks.muscles.has(exercise.muscle);
  const out = own === false || (muscleOut && own !== true);
  if (out) return { to: muscleOut ? "back" : "follow", out };
  // Put back under its muscle: following the muscle again takes it out.
  return { to: own === true ? "follow" : "out", out };
}

const kgFormat = localized(
  (locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }),
);

/** "60 kg × 5", "15 reps", "1 min 15 s", "–" for a set without values. */
function valuesText(v: SetValues): string {
  const parts: string[] = [];
  if (v.load !== null) parts.push(`${kgFormat().format(v.load)} kg`);
  if (v.reps !== null) {
    parts.push(
      v.load === null ? text().exercise.reps(v.reps) : `× ${String(v.reps)}`,
    );
  }
  if (v.duration !== null) parts.push(text().home.duration(v.duration));
  return parts.length === 0 ? "–" : parts.join(" ");
}

/** The page a marks form came from: a path of this site, the ranking otherwise. */
function markBack(path: string): string {
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\")
    ? path
    : "/";
}

/** The tab a marks form belongs to, for the confirmation page. */
function markNav(back: string): NavPage {
  if (back.startsWith("/sessions")) return "sessions";
  if (back.startsWith("/settings")) return "settings";
  return "ranking";
}

/** Secure cookie only when the visitor used HTTPS, as the proxy or the address says. */
function usesHttps(c: Context): boolean {
  const forwarded = c.req
    .header("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwarded !== undefined && forwarded !== "") return forwarded === "https";
  return new URL(c.req.url).protocol === "https:";
}

export function createApp(deps: AppDeps): Hono {
  const { db, setupCode, resetCode, throttle, passwordTries } = deps;
  const secretBox = deps.secretBox ?? new SecretBox();
  const now = deps.now ?? (() => new Date());
  const write =
    deps.log ??
    ((line: string) => {
      console.log(line);
    });

  // JSON-quoted like `forwarded`, so a message cannot start a fake line for Fail2Ban.
  const logFault = (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    write(`${now().toISOString()} server_error ${JSON.stringify(message)}`);
  };

  const answers = new Answers({
    db,
    connect: (conversation) => {
      const access = loadAssistantAccess(db, secretBox);
      if (access === undefined) throw new AssistantError("key_refused");
      const model = loadConversation(db, conversation)?.model ?? access.model;
      if (model === undefined) throw new AssistantError("unknown_model");
      return { provider: connect(access), model };
    },
    reads: assistantReads({
      ranking: () => ranking(),
      exercise: (name) => exerciseView(name),
      sessionDays: () => allSessionDays(),
      sessionDay: (date) => sessionDayView(date),
      records: () => records("session"),
      sets: () => {
        const loaded = rankingData();
        if (loaded.state !== "ready") return loaded;
        const { data, views } = loaded;
        return {
          state: "ready",
          sets: views.sets,
          exercises: data.exercises,
          all: views.all,
        };
      },
      bodyweights: () => loadBodyweights(db),
      unlinked: () => unlinkedNames(db),
      chartMissing: (ask) => chartMissing(ask, chartSources()),
      possible: (proposal) => cardView(db, proposal) !== undefined,
      today: () => localIsoDate(now()),
    }),
    today: () => localIsoDate(now()),
    onFault: logFault,
  });
  deps.onClose?.(() => answers.close());

  const account = () => db.select().from(user).get();

  // Ranks are computed on each visit, never stored (docs/adr/0005).
  // `data` has the marks applied; `views` also holds the ranking with every set.
  const rankingData = ():
    | {
        readonly state: "ready";
        readonly data: RankingData;
        readonly views: RankingViews;
      }
    | { readonly state: "no-reference" | "no-sets" } => {
    // `loadRankingViews` throws without the required files; check instead of catching.
    if (!referenceReady(db)) {
      return { state: "no-reference" };
    }
    const views = loadRankingViews(db);
    return views.all.sets.length === 0
      ? { state: "no-sets" }
      : { state: "ready", data: views.counted, views };
  };

  /** The current ranks, with what the marks take out and what left the window. */
  const current = (data: RankingData, views: RankingViews) => {
    const snapshot = currentRanks(data);
    return {
      snapshot,
      retired: hasMarks(views)
        ? retired(snapshot, currentRanks(views.all))
        : { muscles: [], exercises: [] },
      outOfWindow: outOfWindow(data, snapshot),
    };
  };

  /** The exercises whose standard is a draft, not a saved standard. */
  const incompleteStandards = (data: RankingData): Set<string> => {
    const drafts = loadStandardDrafts(db);
    return new Set(
      [...data.exercises.values()]
        .filter(
          (e) => drafts.has(e.standard) && !data.standards.has(e.standard),
        )
        .map((e) => e.name),
    );
  };

  const ranking = (): HomeRanking => {
    const loaded = rankingData();
    if (loaded.state !== "ready") return loaded;
    const { views } = loaded;
    return {
      state: "ready",
      ...current(loaded.data, views),
      marks: views.marks,
      emblems: loadRankEmblems(db),
      ladder: rankLadder(loaded.data.scale),
      incomplete: incompleteStandards(loaded.data),
      unlinked: unlinkedNames(db),
    };
  };

  const history = (): HistoryView => {
    const loaded = rankingData();
    if (loaded.state !== "ready") return loaded;
    const snapshots = rankHistory(loaded.data);
    const built = buildHistory(snapshots, loaded.data.scale);
    const chartEnd = built?.overall.at(-1)?.date;
    const now = current(loaded.data, loaded.views);
    const cards = cardExercises(now.snapshot, now.retired, now.outOfWindow);
    const ladder = rankLadder(loaded.data.scale);
    return built === null
      ? { state: "no-sets" }
      : {
          state: "ready",
          history: built,
          gap:
            chartEnd === undefined
              ? undefined
              : weightGap(loaded.data.bodyweights, chartEnd),
          sessions: buildSessions(loaded.data.sets, loaded.data.exercises),
          cards,
          curves: new Map(
            [...cards.ranked, ...cards.retired, ...cards.paused].map((e) => [
              e.exercise,
              exerciseCurve(snapshots, ladder, e.exercise),
            ]),
          ),
          marks: loaded.views.marks,
          reference: now.snapshot.referenceDate,
          emblems: loadRankEmblems(db),
          future: future(loaded.data) ?? undefined,
        };
  };

  /** For the charts of one page, which often share their data: each is read once. */
  const chartSources = (): ChartSources => {
    let whole: HistoryView | undefined;
    const exercises = new Map<string, ExerciseView | undefined>();
    return {
      history: () => (whole ??= history()),
      exercise: (name) => {
        if (!exercises.has(name)) exercises.set(name, exerciseView(name));
        return exercises.get(name);
      },
    };
  };

  /** `moved`: the card just approved after its data had moved. */
  const partSources = (moved?: number): PartSources => ({
    charts: chartSources(),
    cards: {
      card: (id) => loadCard(db, id),
      view: (proposal) => cardView(db, proposal),
      done: doneText,
      moved,
    },
  });

  /** Every session day, newest first. */
  const allSessionDays = () => {
    const loaded = rankingData();
    if (loaded.state !== "ready") return loaded;
    const { data, views } = loaded;
    const ladder = rankLadder(data.scale);
    const days = sessionDays(
      loadWorkoutStarts(db),
      // Every set, so a workout taken out still lists its exercises and sets.
      buildSessions(views.all.sets, data.exercises),
      buildHistory(rankHistory(data), data.scale)?.overall ?? [],
      ladder,
      findRecords(data),
      { sets: data.sets, today: localIsoDate(now()) },
    );
    return { state: "ready" as const, days, ladder };
  };

  const sessionsView = (asked: string | undefined): SessionsView => {
    const loaded = allSessionDays();
    if (loaded.state !== "ready") return loaded;
    const { days, ladder } = loaded;
    const first = monthOf(days.at(-1)?.date ?? "");
    const last = monthOf(days[0]?.date ?? "");
    const month = chooseMonth(asked, first, last);
    return {
      state: "ready",
      month,
      first,
      last,
      previous: shiftMonth(month, -1),
      next: shiftMonth(month, 1),
      days: days.filter((d) => monthOf(d.date) === month),
      ladder,
      emblems: loadRankEmblems(db),
    };
  };

  // The page of one session day; `undefined` when the address names no such day.
  const sessionDayView = (
    date: string,
    edit = false,
  ): SessionDayView | undefined => {
    const loaded = rankingData();
    if (loaded.state !== "ready") return loaded;
    const { data, views } = loaded;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
    const { marks } = views;
    const timed = views.sets
      .filter((s) => s.set.date === date)
      .map((s) => {
        const exercise = data.exercises.get(s.set.exercise);
        const set = {
          ...loggedSet(s),
          ...(exercise === undefined
            ? {}
            : setLinks(views.all, exercise, s.set)),
        };
        const switched = edit ? setSwitch(s, views) : undefined;
        return {
          startedAt: s.startedAt,
          set: switched === undefined ? set : { ...set, edit: switched },
        };
      });
    if (timed.length === 0) return undefined;
    const ladder = rankLadder(data.scale);
    const history = buildHistory(rankHistory(data), data.scale);
    const records = findRecords(data);
    const [day] = sessionDays(
      new Map([[date, [...new Set(timed.map((t) => t.startedAt))]]]),
      buildSessions(views.all.sets, data.exercises),
      history?.overall ?? [],
      ladder,
      records,
      { sets: data.sets, today: localIsoDate(now()) },
    );
    if (day === undefined) return undefined;
    return {
      state: "ready",
      detail: sessionDetail({
        day,
        timed,
        history,
        records: records.find((d) => d.date === date)?.records ?? [],
        would: hasMarks(views)
          ? buildHistory(rankHistory(views.all), data.scale)
          : undefined,
        workoutOut: (startedAt) => marks.workouts.has(startedAt),
        // Said beside the exercise only when a mark of the exercise or its muscle applies.
        exerciseLabel: (name) => {
          const muscle = data.exercises.get(name)?.muscle;
          if (muscle === undefined) return undefined;
          return marks.exercises.get(name) === false ||
            marks.muscles.has(muscle)
            ? exerciseLabel(name, muscle, marks)
            : undefined;
        },
        // Loads are shown as the ranking counts them, as on the exercise page.
        count: (set) => {
          const exercise = data.exercises.get(set.exercise);
          if (exercise?.measure !== "1rm" || set.load === null) {
            return undefined;
          }
          const load = comparableLoad(set, data.loadRules, data.emptyWeights);
          return "value" in load && load.value !== set.load
            ? load.value
            : undefined;
        },
        rankOf: (name, sets) => {
          const exercise = data.exercises.get(name);
          return exercise === undefined
            ? undefined
            : markedSessionRank(views, exercise, { date, sets });
        },
      }),
      measures: new Map(
        [...data.exercises].map(([name, e]) => [name, e.measure]),
      ),
      ladder,
      emblems: loadRankEmblems(db),
      edit,
    };
  };

  const records = (by: RecordGrouping): RecordsView => {
    const loaded = rankingData();
    if (loaded.state !== "ready") return loaded;
    const { data, views } = loaded;
    const snapshots = rankHistory(data);
    const ladder = rankLadder(data.scale);
    return {
      state: "ready",
      by,
      days: rankRecords(findRecords(data), snapshots, ladder),
      latest: latestSetDate(data.sets.length === 0 ? views.all : data),
      muscles: currentRanks(data).rows.filter((r) => r.kind === "muscle"),
      emblems: loadRankEmblems(db),
      ladder,
    };
  };

  // The choices of the export: every exercise with a working set, marks or not.
  const exportView = (): ExportView => {
    const loaded = rankingData();
    if (loaded.state !== "ready") return loaded;
    const { data, views } = loaded;
    return {
      state: "ready",
      groups: exerciseGroups(data, views.sets),
      marked: hasMarks(views),
    };
  };

  // The document of the export, from the choices in the address.
  const exportDocument = (c: Context): ExportDocumentView => {
    const loaded = rankingData();
    if (loaded.state !== "ready") return loaded;
    return {
      state: "ready",
      doc: buildExport({
        choices: parseExportChoices((name) => c.req.queries(name) ?? []),
        data: loaded.data,
        sets: loaded.views.sets,
        today: localIsoDate(now()),
      }),
    };
  };

  // What a set alone is worth and the calculator filled with it, ranked as if it counted.
  const setLinks = (
    data: RankingData,
    exercise: Exercise,
    set: WorkoutSet,
  ) => ({
    worth: setWorth(data, exercise, set),
    calculator: setCalculatorPath(data, exercise, set, localIsoDate(now())),
  });

  const exerciseView = (
    name: string,
    edit = false,
  ): ExerciseView | undefined => {
    const loaded = rankingData();
    if (loaded.state !== "ready") return loaded;
    const { data, views } = loaded;
    const exercise = data.exercises.get(name);
    if (exercise === undefined) return undefined;
    const ladder = rankLadder(data.scale);
    const row = currentRanks(data).rows.find(
      (r) =>
        (r.kind === "exercise" || r.kind === "unranked_exercise") &&
        r.exercise === name,
    );
    // Ranked with every set but not with the marks: what it would be worth.
    const would =
      row?.kind === "exercise" || !hasMarks(views)
        ? undefined
        : currentRanks(views.all).rows.find(
            (r) => r.kind === "exercise" && r.exercise === name,
          );
    // The switches of the sets the ranking could rank, shown in the edit mode.
    const switches = new Map(
      views.sets.flatMap((s) => {
        const switched =
          s.set.exercise === name ? setSwitch(s, views) : undefined;
        return switched === undefined ? [] : [[s, switched] as const];
      }),
    );
    // Loads are shown as the ranking counts them, such as plates plus the bar.
    const sessions = exerciseSessions(
      views.sets.map((s) => {
        const switched = edit ? switches.get(s) : undefined;
        return switched === undefined
          ? loggedSet(s)
          : { ...loggedSet(s), edit: switched };
      }),
      name,
      (set) => {
        if (exercise.measure !== "1rm" || set.load === null) return undefined;
        const load = comparableLoad(set, data.loadRules, data.emptyWeights);
        return "value" in load && load.value !== set.load
          ? load.value
          : undefined;
      },
    ).map((session) => ({
      ...session,
      sets: session.sets.map((set) => ({
        ...set,
        ...setLinks(views.all, exercise, set),
      })),
      rank: markedSessionRank(views, exercise, session),
    }));
    const listed = new Set(sessions.slice(0, SESSION_LIMIT).map((s) => s.date));
    // One point per session of this exercise, not per session of any exercise.
    const done = new Set(sessions.map((s) => s.date));
    const snapshots = rankHistory(data).filter((s) =>
      done.has(s.referenceDate),
    );
    const curve = exerciseCurve(snapshots, ladder, name);
    const chartEnd = curve.at(-1)?.date;
    const emblems = loadRankEmblems(db);
    return {
      state: "ready",
      exercise,
      row:
        row?.kind === "exercise" || row?.kind === "unranked_exercise"
          ? row
          : undefined,
      incompleteStandard: incompleteStandards(data).has(name),
      mark: exerciseMark(exercise, views),
      // The button only when a listed session has a set to switch.
      edit: [...switches.keys()].some((s) => listed.has(s.set.date))
        ? edit
        : undefined,
      retired:
        would?.kind === "exercise"
          ? {
              would,
              label: exerciseLabel(name, exercise.muscle, views.marks),
            }
          : undefined,
      curve,
      gap:
        chartEnd === undefined
          ? undefined
          : weightGap(data.bodyweights, chartEnd),
      performance: performanceCurve(data, name),
      calculable: isCalculable(exercise, data, localIsoDate(now())),
      ladder,
      sessions,
      emblems,
      needed: neededChart(
        data,
        exercise,
        emblems,
        row?.kind === "exercise" ? row.value : undefined,
      ),
    };
  };

  // One line per event: both addresses are logged as seen, because only the person who
  // runs the server knows whether the proxy in front can be trusted.
  const log = (c: Context, event: string) => {
    const remote = getConnInfo(c).remote.address ?? "-";
    const forwarded = JSON.stringify(c.req.header("x-forwarded-for") ?? "-");
    write(
      `${now().toISOString()} ${event} remote=${remote} forwarded=${forwarded}`,
    );
  };

  const startSession = (c: Context) => {
    deleteExpiredSessions(db, now());
    setCookie(c, SESSION_COOKIE, createSession(db, now(), userAgentOf(c)), {
      httpOnly: true,
      sameSite: "Lax",
      secure: usesHttps(c),
      path: "/",
      maxAge: SESSION_LIFETIME_DAYS * 24 * 60 * 60,
    });
  };

  // Each request of a login also saves its last use, for the settings page.
  const isLoggedIn = (c: Context) => {
    const token = getCookie(c, SESSION_COOKIE);
    const row = token === undefined ? undefined : findSession(db, token, now());
    if (row === undefined) return false;
    touchSession(db, row, userAgentOf(c), now());
    return true;
  };

  const fonts = loadFonts();
  const icons = loadIcons();
  const favicon = faviconSvg();
  const app = new Hono();

  // Keeps the request at hand, so the text of a page follows the visitor's language.
  app.use(contextStorage());
  app.use(detectLanguage());

  // Refuses form posts that do not come from this site.
  app.use(csrf());

  app.get("/static/style.css", (c) =>
    c.body(STYLE, 200, { "Content-Type": "text/css; charset=UTF-8" }),
  );

  for (const name of CLIENT_SCRIPTS) {
    const script = loadClientScript(name);
    app.get(`/static/${name}.js`, (c) =>
      c.body(script, 200, {
        "Content-Type": "text/javascript; charset=UTF-8",
      }),
    );
  }

  // The icon of the tab and of a home-screen shortcut, open to everyone, as the login page needs it.
  // Safari looks for /apple-touch-icon.png at the root when no link names it.
  app.get("/favicon.svg", async (c) =>
    c.body(await favicon, 200, {
      "Content-Type": "image/svg+xml; charset=UTF-8",
      "Cache-Control": "public, max-age=604800",
    }),
  );
  for (const [path, png] of icons) {
    app.get(path, (c) =>
      c.body(new Uint8Array(png), 200, {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=604800",
      }),
    );
  }

  // Only the listed files: the name never reaches the file system.
  app.get("/static/fonts/:file", (c) => {
    const font = fonts.get(c.req.param("file"));
    if (font === undefined) return c.notFound();
    return c.body(new Uint8Array(font), 200, {
      "Content-Type": "font/woff2",
      "Cache-Control": "public, max-age=604800",
    });
  });

  // For container probes: no login, no log line, and a read of the database
  // file, so a lost or locked file answers 503.
  app.get("/healthz", (c) => {
    try {
      db.select({ id: user.id }).from(user).get();
    } catch {
      return c.text("unavailable", 503);
    }
    return c.text("ok");
  });

  app.get("/", (c) => {
    const current = account();
    if (current === undefined) return c.redirect("/setup");
    if (!isLoggedIn(c)) return c.redirect("/login");
    return page(c, <HomePage ranking={ranking()} />);
  });

  app.get("/history", (c) => {
    if (account() === undefined) return c.redirect("/setup");
    if (!isLoggedIn(c)) return c.redirect("/login");
    return page(
      c,
      <HistoryPage
        view={history()}
        pane={historyPane(c.req.query("view"))}
        muscle={c.req.query("muscle")}
      />,
    );
  });

  // Pages that need the account and a login: anything else goes where it is missing.
  const signedIn: MiddlewareHandler = async (c, next) => {
    if (account() === undefined) return c.redirect("/setup", 303);
    if (!isLoggedIn(c)) return c.redirect("/login", 303);
    await next();
  };
  /** The import page, with what each reference file holds now. */
  const Import = (
    props: Omit<Parameters<typeof ImportPage>[0], "saved" | "hasWeights">,
  ) => (
    <ImportPage
      {...props}
      saved={savedCounts(loadReferenceParts(db))}
      hasWeights={loadBodyweights(db).length > 0}
    />
  );
  const importLimit = bodyLimit({
    maxSize: deps.importMaxBytes ?? IMPORT_MAX_BYTES,
    onError: (c) =>
      page(
        c,
        <Import
          result={{
            form: c.req.path.endsWith("/reference") ? "reference" : "workouts",
            ok: false,
            message: text().import.tooLarge,
          }}
        />,
        413,
      ),
  });
  app.get("/sessions", signedIn, (c) =>
    page(c, <SessionsPage view={sessionsView(c.req.query("month"))} />),
  );
  app.get("/sessions/:date", signedIn, (c) => {
    const view = sessionDayView(
      c.req.param("date"),
      c.req.query("edit") === "1",
    );
    return view === undefined
      ? c.notFound()
      : page(c, <SessionDayPage view={view} />);
  });
  // A change of marks: without `confirm`, the page that says what it would change; with
  // it, the change saved and the page it came from.
  app.post("/marks", signedIn, async (c) => {
    const body = await c.req.parseBody({ all: true });
    const back = markBack(field(body, "back"));
    const loaded = rankingData();
    if (loaded.state !== "ready") return c.redirect(back, 303);
    const changes = markChanges(loaded.views, parseMarkRequest(body));
    if (field(body, "confirm") === "1") {
      saveMarks(db, changes);
      return c.redirect(back, 303);
    }
    const fields = Object.entries(body).flatMap(([name, value]) =>
      name === "confirm"
        ? []
        : (Array.isArray(value) ? value : [value]).flatMap((v) =>
            typeof v === "string" ? [[name, v] as const] : [],
          ),
    );
    return page(
      c,
      <MarkConfirmPage
        preview={
          changes.length === 0
            ? undefined
            : previewMarks(db, loaded.views, changes)
        }
        fields={fields}
        back={back}
        nav={markNav(back)}
      />,
    );
  });
  app.get("/records", signedIn, (c) =>
    page(
      c,
      <RecordsPage
        view={records(c.req.query("by") === "muscle" ? "muscle" : "session")}
      />,
    ),
  );

  // Hono hands the name decoded. A name outside the catalog has no page.
  app.get("/exercise/:name", signedIn, (c) => {
    const view = exerciseView(c.req.param("name"), c.req.query("edit") === "1");
    return view === undefined
      ? c.notFound()
      : page(
          c,
          <ExercisePage
            view={view}
            chart={chartChoice(c.req.query("chart"))}
          />,
        );
  });

  // The assistant. An answer is written without the page that asked for it, which only
  // watches it (`Answers`); each address of a conversation shows its state now.
  const conversationTitle = ({ id, title }: Conversation): string => {
    if (title !== null) return title;
    const first = loadMessages(db, id)[0];
    return excerpt(first === undefined ? "" : messageText(first), UNTITLED_MAX);
  };

  /** A model typed or picked in a form; undefined when it has no usable name. */
  const modelName = (...typed: string[]): string | undefined => {
    const model = (typed.find((name) => name !== "") ?? "").trim();
    return model === "" || model.length > MODEL_NAME_MAX ? undefined : model;
  };

  const assistantPage = async (
    c: Context,
    conversation: Conversation | undefined,
    {
      status,
      refused,
      movedCard,
      chosen = modelName(c.req.query("model") ?? ""),
      picking,
    }: {
      status?: ContentfulStatusCode;
      refused?: AssistantView["refused"];
      movedCard?: number;
      /** The model of a conversation not started yet. */
      chosen?: string | undefined;
      picking?: AssistantView["picking"];
    } = {},
  ) => {
    const asked = c.req.query("list");
    let list: ListState =
      getCookie(c, CHAT_LIST_COOKIE) === "hidden" ? "hidden" : "default";
    if (asked === "open") {
      list = "open";
      deleteCookie(c, CHAT_LIST_COOKIE, { path: "/" });
    } else if (asked === "hidden") {
      list = "hidden";
      setCookie(c, CHAT_LIST_COOKIE, "hidden", {
        httpOnly: true,
        sameSite: "Lax",
        secure: usesHttps(c),
        path: "/",
        maxAge: 365 * 24 * 60 * 60,
      });
    }
    const access = loadAssistantAccess(db, secretBox);
    const model =
      (conversation === undefined ? chosen : conversation.model) ??
      access?.model;
    return page(
      c,
      <AssistantPage
        view={{
          conversations: listConversations(db).map((row) => ({
            id: row.id,
            title: conversationTitle(row),
            date: localIsoDate(new Date(row.updatedAt)),
          })),
          current: conversation && {
            id: conversation.id,
            title: conversationTitle(conversation),
            messages: loadMessages(db, conversation.id),
            live: answers.live(conversation.id),
            failure: answers.failure(conversation.id),
          },
          missing:
            access === undefined
              ? "access"
              : access.keyLost
                ? "key"
                : model === undefined
                  ? "model"
                  : undefined,
          provider: access?.provider,
          model,
          chosen: conversation === undefined ? chosen : undefined,
          picking:
            picking ??
            (c.req.query("models") === "open" && access && !access.keyLost
              ? { models: await modelsToPick(access) }
              : undefined),
          spending:
            conversation &&
            spendingOf(
              loadPaidRequests(db, conversation.id),
              loadKnownModels(db),
              model,
            ),
          spendingOpen: c.req.query("usage") === "open",
          list,
          sources: partSources(movedCard),
          deleting: Number(c.req.query("delete")),
          refused,
        }}
      />,
      status,
    );
  };

  const conversationOf = (c: Context) =>
    loadConversation(db, Number(c.req.param("id")));

  /** An address with a query only draws the page again: it moves no device. */
  const movesPlace = (c: Context) => Object.keys(c.req.query()).length === 0;

  app.get("/assistant", signedIn, (c) =>
    c.redirect(`/assistant/${String(openedConversation(db)?.id ?? "new")}`),
  );

  app.get("/assistant/new", signedIn, (c) => {
    if (movesPlace(c)) openConversation(db);
    return assistantPage(c, undefined);
  });

  app.get("/assistant/:id{[0-9]+}", signedIn, (c) => {
    const conversation = conversationOf(c);
    if (conversation === undefined) return c.redirect("/assistant/new");
    if (movesPlace(c)) openConversation(db, conversation.id);
    return assistantPage(c, conversation);
  });

  app.post("/assistant/ask", signedIn, async (c) => {
    const body = await c.req.parseBody();
    // A form sends its line breaks as CRLF, which the limit of the field does not count.
    const question = field(body, "question").replaceAll("\r\n", "\n").trim();
    const chosen = modelName(field(body, "model"));
    const settings = loadAssistantAccess(db, secretBox)?.model;
    const id = field(body, "conversation");
    const conversation =
      id === "" ? undefined : loadConversation(db, Number(id));
    const refuse = (
      why: NonNullable<AssistantView["refused"]>["why"],
      status: ContentfulStatusCode,
    ) =>
      assistantPage(c, conversation, {
        status,
        refused: { question, why },
        chosen,
      });
    if (id !== "" && conversation === undefined) return refuse("gone", 410);
    if (question === "") return refuse("empty", 400);
    if (question.length > QUESTION_MAX) return refuse("long", 400);
    if (conversation && answers.live(conversation.id)?.phase === "answer") {
      return refuse("busy", 409);
    }
    const message = {
      role: "user",
      parts: [{ type: "text", text: question }],
    } as const;
    let asked = conversation?.id;
    if (asked === undefined) {
      asked = startConversation(db, message, now(), chosen ?? settings);
    } else {
      // From its first question on, a conversation keeps its model.
      if (conversation?.model === null && settings !== undefined) {
        setConversationModel(db, asked, settings);
      }
      addMessage(db, asked, message, now());
      openConversation(db, asked);
    }
    answers.start(asked);
    return c.redirect(`/assistant/${String(asked)}`, 303);
  });

  app.post("/assistant/:id{[0-9]+}/retry", signedIn, (c) => {
    const conversation = conversationOf(c);
    if (conversation === undefined) return c.redirect("/assistant/new", 303);
    // Answered meanwhile, on another device for instance: the page shows it.
    if (loadMessages(db, conversation.id).at(-1)?.role === "user") {
      answers.start(conversation.id);
    }
    return c.redirect(`/assistant/${String(conversation.id)}`, 303);
  });

  const changeModel = async (
    c: Context,
    conversation: Conversation | undefined,
  ) => {
    const back = `/assistant/${String(conversation?.id ?? "new")}`;
    const access = loadAssistantAccess(db, secretBox);
    if (access === undefined) return c.redirect(back, 303);
    const body = await c.req.parseBody();
    const model = modelName(field(body, "listed"), field(body, "typed"));
    if (model === undefined) {
      const picking = { models: await modelsToPick(access), missing: true };
      return assistantPage(c, conversation, { status: 400, picking });
    }
    if (conversation === undefined) {
      const query = new URLSearchParams({ model });
      return c.redirect(`${back}?${query.toString()}`, 303);
    }
    setConversationModel(db, conversation.id, model);
    return c.redirect(back, 303);
  };

  app.post("/assistant/new/model", signedIn, (c) => changeModel(c, undefined));

  app.post("/assistant/:id{[0-9]+}/model", signedIn, (c) => {
    const conversation = conversationOf(c);
    if (conversation === undefined) return c.redirect("/assistant/new", 303);
    return changeModel(c, conversation);
  });

  app.post("/assistant/:id{[0-9]+}/stop", signedIn, async (c) => {
    const id = Number(c.req.param("id"));
    await answers.stop(id);
    return c.redirect(`/assistant/${String(id)}`, 303);
  });

  app.post(
    "/assistant/:id{[0-9]+}/cards/:card{[0-9]+}",
    signedIn,
    async (c) => {
      const body = await c.req.parseBody();
      const conversation = conversationOf(c);
      if (conversation === undefined) return c.redirect("/assistant/new", 303);
      const card = loadCard(db, Number(c.req.param("card")));
      const back = `/assistant/${String(conversation.id)}`;
      if (card?.conversation !== conversation.id) return c.redirect(back, 303);
      const answer = field(body, "answer");
      if (answer === "refuse") answerCard(db, card.id, "refused");
      if (answer === "undo") undoRefusal(db, card.id);
      if (
        answer === "approve" &&
        approveCard(db, card, field(body, "token")) === "moved"
      ) {
        return assistantPage(c, conversation, {
          status: 409,
          movedCard: card.id,
        });
      }
      return c.redirect(`${back}#card-${String(card.id)}`, 303);
    },
  );

  app.post("/assistant/:id{[0-9]+}/delete", signedIn, async (c) => {
    const id = Number(c.req.param("id"));
    const back = field(await c.req.parseBody(), "back");
    answers.drop(id);
    deleteConversation(db, id);
    return c.redirect(
      `/assistant/${/^\d+$/.test(back) ? back : "new"}?list=open`,
      303,
    );
  });

  // The text being written, sent whole at each change as the HTML the page would show,
  // each chart or card once before the text that holds its place, then `change` once the
  // page has something else to show.
  app.get("/assistant/:id{[0-9]+}/live", signedIn, (c) => {
    const id = Number(c.req.param("id"));
    const phase = c.req.query("phase");
    // nginx keeps an answer until its end otherwise.
    c.header("X-Accel-Buffering", "no");
    return streamSSE(c, async (stream) => {
      let wake = () => {};
      const stopWatching = answers.watch(id, () => {
        wake();
      });
      stream.onAbort(() => {
        wake();
      });
      let sent = "";
      const drawn = new Set<string>();
      try {
        while (!stream.aborted) {
          const live = answers.live(id);
          if (live?.phase !== phase) {
            await stream.writeSSE({ event: "change", data: "" });
            return;
          }
          // While the title is written, the page already shows the saved answer.
          const answer = live?.phase === "answer" ? live : undefined;
          const html =
            answer === undefined
              ? sent
              : renderToString(
                  <LiveText written={answer.written} reads={answer.reads} />,
                );
          for (const [i, part] of (answer?.written ?? []).entries()) {
            const name = livePart(i);
            if (part.type === "text" || drawn.has(name)) continue;
            drawn.add(name);
            await stream.writeSSE({
              event: "part",
              data: renderToString(
                <LivePart part={part} index={i} sources={partSources()} />,
              ),
            });
          }
          if (html !== sent) {
            sent = html;
            await stream.writeSSE({ event: "text", data: html });
            await stream.sleep(LIVE_PAUSE_MS);
            continue;
          }
          const woken = await new Promise<boolean>((resolve) => {
            const timer = setTimeout(() => {
              resolve(false);
            }, LIVE_SILENCE_MS);
            wake = () => {
              clearTimeout(timer);
              resolve(true);
            };
          });
          if (!woken) await stream.write(": \n\n");
        }
      } finally {
        stopWatching();
      }
    });
  });

  // Works without sets too: only the prefill needs them.
  app.get("/calculator", signedIn, (c) => {
    if (!referenceReady(db)) {
      return page(
        c,
        <CalculatorPage view={{ state: "no-reference" }} emblems={new Map()} />,
      );
    }
    const query = c.req.query();
    const remembered = getCookie(c, CALCULATOR_EXERCISE_COOKIE);
    const emblems = loadRankEmblems(db);
    const view = buildCalculator(
      loadRankingData(db),
      query["exercise"] === undefined && remembered !== undefined
        ? { ...query, exercise: remembered }
        : query,
      localIsoDate(now()),
      emblems,
    );
    // The live script's requests set it too, so a change of exercise is kept.
    if (view.state === "ready") {
      setCookie(c, CALCULATOR_EXERCISE_COOKIE, view.exercise.name, {
        httpOnly: true,
        sameSite: "Lax",
        secure: usesHttps(c),
        path: "/",
        maxAge: 365 * 24 * 60 * 60,
      });
    }
    return page(c, <CalculatorPage view={view} emblems={emblems} />);
  });

  const s = () => text().import;

  app.get("/data", signedIn, (c) => page(c, <Import />));
  // The page's old address, kept for bookmarks; temporary so it can be reused.
  app.get("/import", (c) => c.redirect("/data"));
  app.get("/export", signedIn, (c) =>
    page(c, <ExportPage view={exportView()} />),
  );
  app.get("/export/print", signedIn, (c) =>
    page(c, <ExportDocumentPage view={exportDocument(c)} />),
  );

  app.post("/data/workouts", signedIn, importLimit, async (c) => {
    const file = (await c.req.parseBody())["file"];
    if (!(file instanceof File) || file.size === 0) {
      return page(
        c,
        <Import
          result={{ form: "workouts", ok: false, message: s().noFile }}
        />,
        400,
      );
    }
    try {
      const report = importSets(
        db,
        parseWorkoutFile(file.name, await file.text()),
      );
      return await page(
        c,
        <Import
          result={{
            form: "workouts",
            ok: true,
            message: s().imported(
              report.added,
              report.updated,
              report.unchanged,
            ),
            details: [...report.unmapped]
              .sort(
                (a, b) =>
                  compareFrench(a.source, b.source) ||
                  compareFrench(a.name, b.name),
              )
              .map((u) => u.name),
            detailsTitle: s().unmapped,
            toCheck: report.marked.map((m) => ({
              text: s().markedChange(
                m.exercise,
                frenchDate(m.startedAt.slice(0, 10)),
                workoutTime(m.startedAt),
                m.counted,
                valuesText(m.before),
                valuesText(m.after),
              ),
              href: sessionPath(m.startedAt.slice(0, 10)),
            })),
          }}
        />,
      );
    } catch (error) {
      if (!(error instanceof ImportError)) throw error;
      return page(
        c,
        <Import
          result={{
            form: "workouts",
            ok: false,
            message: s().workoutsFailed,
            details: error.problems,
          }}
        />,
        400,
      );
    }
  });

  // The files replace all the reference data at once, as from the command line.
  app.post("/data/reference", signedIn, importLimit, async (c) => {
    const body = await c.req.parseBody({ all: true });
    const value = body["files"];
    // The live script asks first with `check`, which stores nothing, then sends
    // `confirm` once the person agreed; the box of the page without it sends `confirm` too.
    const checking = body["check"] === "1";
    const confirmed = body["confirm"] === "1";
    // "Apply" of the merge window: the files come back as text, with the switches.
    const applying = body["merge"] === "1";
    const files = (Array.isArray(value) ? value : [value]).filter(
      (f): f is File => f instanceof File && f.size > 0,
    );
    const fields = formFields(body);
    if (files.length === 0 && !applying) {
      return page(
        c,
        <Import
          result={{ form: "reference", ok: false, message: s().noFile }}
        />,
        400,
      );
    }
    const known = files.filter((f) => REFERENCE_NAMES.has(f.name));
    const texts = applying
      ? new Map(
          [...fields].flatMap(([name, text]) =>
            name.startsWith("file:") && REFERENCE_NAMES.has(name.slice(5))
              ? [[name.slice(5), text] as const]
              : [],
          ),
        )
      : new Map(
          await Promise.all(
            known.map(async (f) => [f.name, await f.text()] as const),
          ),
        );
    const unknown = applying
      ? fieldValues(body, "unknown")
      : files.filter((f) => !REFERENCE_NAMES.has(f.name)).map((f) => f.name);
    let update = checkReferenceUpdate(
      memorySource(texts),
      loadReferenceParts(db),
    );
    // Files loaded before are merged with the saved data and its hand edits.
    const merging = planReferenceMerge(db, update.accepted);
    let notes: ReferenceNote[] = [];
    // Files of a block conflict: one side was taken whole, to edit after if need be.
    const toEdit = new Set<string>(
      (merging?.changes ?? []).flatMap((change) =>
        change.kind === "block" && change.outcome === "conflict"
          ? change.files
          : [],
      ),
    );
    // Nothing to pick when the files sent already match the saved data: no window.
    if (merging?.changes.some((change) => change.outcome !== "same")) {
      const mergePage = (unresolved?: readonly string[]) => {
        const weights = update.bodyweights ?? [];
        const plan = planBodyweightMerge(loadBodyweights(db), weights);
        const uncovered = uncoveredSessions(sessionDates(db), plan.merged);
        return (
          <ReferenceMergePage
            merge={merging}
            texts={texts}
            unknown={unknown}
            weights={{
              added: plan.added,
              replaced: plan.replaced,
              ...(uncovered === undefined
                ? {}
                : { warning: text().bodyweight.uncovered(uncovered) }),
            }}
            {...(applying ? { sent: fields } : {})}
            {...(unresolved === undefined ? {} : { unresolved })}
          />
        );
      };
      if (!applying) return await page(c, mergePage());
      const picks = parseMergePicks(fields, merging);
      const result = applyMergeChoices(merging, picks.choices, picks.lines);
      if (!result.ok) {
        return await page(c, mergePage(result.unresolved), 400);
      }
      update = checkReferenceUpdate(
        memorySource(mergedTexts(texts, result.files)),
        loadReferenceParts(db),
      );
      notes = mergedNotes(merging, update.accepted);
    }
    const weights = update.bodyweights ?? [];
    const plan = planBodyweightMerge(loadBodyweights(db), weights);
    const uncovered = uncoveredSessions(sessionDates(db), plan.merged);
    const merge = {
      added: plan.added,
      replaced: plan.replaced,
      ...(uncovered === undefined
        ? {}
        : { warning: text().bodyweight.uncovered(uncovered) }),
    };
    if (checking) return await page(c, <Import check={merge} />);
    if (plan.replaced.length > 0 && !confirmed) {
      return await page(
        c,
        <Import
          result={{
            form: "reference",
            ok: false,
            message: s().bodyweights.conflict,
            merge: { added: [], replaced: plan.replaced },
            askReplace: true,
          }}
        />,
        409,
      );
    }
    const saving =
      Object.keys(update.accepted).length > 0 ||
      update.bodyweights !== undefined;
    const dropped = saving
      ? saveReferenceParts(db, update.accepted, weights, notes)
      : undefined;

    // One line per file sent: in the order of the tiles, then the unknown names.
    const counts = savedCounts(update.accepted);
    const outcomes = new Map<string, FileOutcome>();
    for (const file of Object.values(FILES)) {
      const problems = update.refused.get(file);
      const count = counts.get(file as StoredFile);
      if (problems !== undefined) {
        outcomes.set(file, { state: "refused", problems });
      } else if (count !== undefined) {
        const edit = toEdit.has(file) ? editPath(file) : undefined;
        outcomes.set(file, {
          state: "updated",
          detail: countText(file, count),
          ...(edit === undefined ? {} : { edit }),
        });
      } else if (file === FILES.profile && update.bodyweights !== undefined) {
        outcomes.set(file, {
          state: "updated",
          detail: s().reference.weightsDetail(
            plan.added.length,
            plan.replaced.length,
          ),
        });
      }
    }
    for (const name of unknown) {
      outcomes.set(name, {
        state: "refused",
        problems: [s().unexpected(name)],
      });
    }
    const refused = [...outcomes.values()].filter(
      (o) => o.state === "refused",
    ).length;
    return await page(
      c,
      <Import
        result={{
          form: "reference",
          ok: refused === 0,
          message: s().reference.summary(outcomes.size - refused, refused),
          files: outcomes,
          ...(dropped === undefined
            ? {}
            : { details: [s().edit.levels.dropped(dropped)] }),
          ...(merge.warning === undefined
            ? {}
            : { merge: { added: [], replaced: [], warning: merge.warning } }),
        }}
      />,
      saving ? 200 : 400,
    );
  });

  // One reference file as saved now, hand edits included, ready to be loaded back.
  app.get("/data/reference/:file", signedIn, (c) => {
    const name = c.req.param("file");
    const file = Object.values(FILES).find((f) => f === name);
    const parts = loadReferenceParts(db);
    const weights = loadBodyweights(db);
    if (
      file === undefined ||
      !isDownloadable(file, savedCounts(parts), weights.length > 0)
    ) {
      return c.notFound();
    }
    const content =
      file === FILES.profile
        ? profileText(weights)
        : cellsText(file, partCells(file, parts));
    const type = file.endsWith(".json") ? "application/json" : "text/csv";
    return c.body(content, 200, {
      "Content-Type": `${type}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${file}"`,
      "Cache-Control": "no-store",
    });
  });

  // Removing asks first. The thresholds and the anchors go together: both go.
  app.post("/data/reference/remove", signedIn, async (c) => {
    const body = await c.req.parseBody();
    const file = field(body, "file");
    const r = s().reference;
    if (!isRemovable(file)) {
      return page(
        c,
        <Import
          result={{ form: "reference", ok: false, message: r.notRemovable }}
        />,
        400,
      );
    }
    const pair = file !== FILES.exerciseNames;
    if (field(body, "confirm") !== "1") {
      return page(c, <Import confirmRemove={file} />);
    }
    const dropped = removeReferenceFile(db, file);
    return page(
      c,
      <Import
        result={{
          form: "reference",
          ok: true,
          message: pair ? r.removedPair : r.removed(file),
          ...(dropped === undefined
            ? {}
            : { details: [s().edit.levels.dropped(dropped)] }),
        }}
      />,
    );
  });

  /** The exercise form, with the muscles and standards it offers. */
  const exerciseForm = (
    c: Context,
    typed: ExerciseTyped,
    extra: {
      users?: ExerciseUsers | undefined;
      problem?: ExerciseProblem;
      refused?: readonly string[];
      inUse?: boolean;
    } = {},
    status?: ContentfulStatusCode,
  ) => {
    const parts = loadReferenceParts(db);
    const muscles = [
      ...new Set([...(parts.exercises?.values() ?? [])].map((e) => e.muscle)),
    ];
    const standards = [...(parts.standards?.keys() ?? [])];
    const drafts = [...loadStandardDrafts(db).keys()];
    return page(
      c,
      <ExerciseFormPage
        typed={typed}
        muscles={muscles}
        standards={standards}
        drafts={drafts}
        {...extra}
      />,
      status,
    );
  };

  app.get(EXERCISES_PATH, signedIn, (c) => {
    const f = s().edit.exercises;
    const saved = c.req.query("saved");
    const deleted = c.req.query("deleted");
    const notice =
      saved !== undefined
        ? f.saved(saved)
        : deleted !== undefined
          ? f.deleted(deleted)
          : undefined;
    const exercises: ReadonlyMap<string, Exercise> =
      loadReferenceParts(db).exercises ?? new Map();
    return page(
      c,
      <ExercisesPage exercises={[...exercises.values()]} notice={notice} />,
    );
  });

  app.get(`${EXERCISES_PATH}/new`, signedIn, (c) =>
    exerciseForm(c, NEW_EXERCISE),
  );

  app.get(`${EXERCISES_PATH}/edit`, signedIn, (c) => {
    const name = c.req.query("name") ?? "";
    const parts = loadReferenceParts(db);
    const exercise = parts.exercises?.get(name);
    if (exercise === undefined) return c.notFound();
    return exerciseForm(c, exerciseTyped(exercise), {
      users: exerciseUsers(db, parts, name),
    });
  });

  app.post(EXERCISES_PATH, signedIn, async (c) => {
    const body = await c.req.parseBody();
    const typed: ExerciseTyped = {
      original: field(body, "original"),
      name: field(body, "name"),
      muscle: field(body, "muscle"),
      newMuscle: field(body, "newMuscle"),
      standard: field(body, "standard"),
      measure: field(body, "measure"),
      mapping: field(body, "mapping"),
    };
    const f = s().edit.exercises;
    const parts = loadReferenceParts(db);
    const exercises: ReadonlyMap<string, Exercise> =
      parts.exercises ?? new Map();
    const { original } = typed;
    const saved = exercises.get(original);
    if (original !== "" && saved === undefined) {
      return exerciseForm(
        c,
        { ...typed, original: "" },
        { problem: { field: "name", message: f.problems.missing(original) } },
        409,
      );
    }
    const users =
      saved === undefined ? undefined : exerciseUsers(db, parts, original);
    // Sent by the form's script: the confirmation page if one is needed, else nothing,
    // and nothing saved either way.
    const check = field(body, "check") === "1";

    if (field(body, "intent") === "delete") {
      if (saved === undefined || users === undefined) {
        return c.redirect(EXERCISES_PATH, 303);
      }
      if (isUsed(users)) {
        return exerciseForm(
          c,
          exerciseTyped(saved),
          { users, inUse: true },
          409,
        );
      }
      if (field(body, "confirm") !== "1") {
        return page(c, <ExerciseDeletePage name={original} />);
      }
      if (check) return c.body(null, 204);
      const next = new Map(exercises);
      next.delete(original);
      saveHandEdit(db, { exercises: next });
      return c.redirect(
        `${EXERCISES_PATH}?deleted=${encodeURIComponent(original)}`,
        303,
      );
    }

    const exercise = readExercise(
      typed,
      parts,
      new Set(loadStandardDrafts(db).keys()),
    );
    if ("field" in exercise) {
      return exerciseForm(c, typed, { users, problem: exercise }, 400);
    }
    const renamed =
      users !== undefined && exercise.name !== original ? users : undefined;
    if (
      renamed !== undefined &&
      isUsed(renamed) &&
      field(body, "confirm") !== "1"
    ) {
      return page(
        c,
        <ExerciseRenamePage typed={typed} to={exercise.name} users={renamed} />,
      );
    }
    const changes = {
      exercises: withExercise(exercises, original, exercise),
      ...(renamed === undefined
        ? {}
        : renamedUsers(parts, renamed, original, exercise.name)),
    };
    const checked = checkReferenceParts(changes, parts);
    if (checked.refused.size > 0) {
      return exerciseForm(
        c,
        typed,
        { users, refused: [...checked.refused.values()].flat() },
        400,
      );
    }
    if (check) return c.body(null, 204);
    saveHandEdit(
      db,
      changes,
      renamed === undefined ? undefined : { from: original, to: exercise.name },
    );
    return c.redirect(
      `${EXERCISES_PATH}?saved=${encodeURIComponent(exercise.name)}`,
      303,
    );
  });

  /** The exercise-name form, with the sources and exercises it offers. */
  const exerciseNameForm = (
    c: Context,
    typed: ExerciseNameTyped,
    extra: {
      problem?: ExerciseNameProblem;
      refused?: readonly string[];
    } = {},
    status?: ContentfulStatusCode,
  ) => {
    const parts = loadReferenceParts(db);
    const sources = [
      ...setSources(db),
      ...(parts.exerciseNames ?? []).map((n) => n.source),
    ];
    return page(
      c,
      <ExerciseNameFormPage
        typed={typed}
        sources={sources}
        exercises={[...(parts.exercises?.keys() ?? [])]}
        {...extra}
      />,
      status,
    );
  };

  app.get(EXERCISE_NAMES_PATH, signedIn, (c) => {
    const f = s().edit.names;
    const saved = c.req.query("saved");
    const deleted = c.req.query("deleted");
    const notice =
      saved !== undefined
        ? f.saved(saved)
        : deleted !== undefined
          ? f.deleted(deleted)
          : undefined;
    return page(
      c,
      <ExerciseNamesPage
        names={loadReferenceParts(db).exerciseNames ?? []}
        unlinked={unlinkedNames(db)}
        notice={notice}
      />,
    );
  });

  app.get(`${EXERCISE_NAMES_PATH}/new`, signedIn, (c) =>
    exerciseNameForm(
      c,
      newExerciseName(c.req.query("source"), c.req.query("name")),
    ),
  );

  app.get(`${EXERCISE_NAMES_PATH}/edit`, signedIn, (c) => {
    const source = c.req.query("source") ?? "";
    const name = c.req.query("name") ?? "";
    const row = loadReferenceParts(db).exerciseNames?.find(
      (n) => n.source === source && n.name === name,
    );
    if (row === undefined) return c.notFound();
    return exerciseNameForm(c, exerciseNameTyped(row));
  });

  app.post(EXERCISE_NAMES_PATH, signedIn, async (c) => {
    const body = await c.req.parseBody();
    const typed: ExerciseNameTyped = {
      originalSource: field(body, "originalSource"),
      originalName: field(body, "originalName"),
      source: field(body, "source"),
      newSource: field(body, "newSource"),
      name: field(body, "name"),
      exercise: field(body, "exercise"),
    };
    const f = s().edit.names;
    const parts = loadReferenceParts(db);
    const names: readonly ExerciseName[] = parts.exerciseNames ?? [];
    const original = { source: typed.originalSource, name: typed.originalName };
    const saved = names.find(
      (n) => n.source === original.source && n.name === original.name,
    );
    if (typed.originalName !== "" && saved === undefined) {
      return exerciseNameForm(
        c,
        { ...typed, originalSource: "", originalName: "" },
        {
          problem: {
            field: "name",
            message: f.problems.missing(nameLabel(original)),
          },
        },
        409,
      );
    }
    // Sent by the form's script: the confirmation page if one is needed, else nothing,
    // and nothing saved either way.
    const check = field(body, "check") === "1";

    if (field(body, "intent") === "delete") {
      if (saved === undefined) return c.redirect(EXERCISE_NAMES_PATH, 303);
      if (field(body, "confirm") !== "1") {
        return page(
          c,
          <ExerciseNameDeletePage
            row={saved}
            sets={nameSetCount(db, saved.source, saved.name)}
          />,
        );
      }
      if (check) return c.body(null, 204);
      saveHandEdit(db, { exerciseNames: names.filter((n) => n !== saved) });
      return c.redirect(
        `${EXERCISE_NAMES_PATH}?deleted=${encodeURIComponent(nameLabel(saved))}`,
        303,
      );
    }

    const row = readExerciseName(typed, parts);
    if ("field" in row) {
      return exerciseNameForm(c, typed, { problem: row }, 400);
    }
    const changes = { exerciseNames: withExerciseName(names, typed, row) };
    const checked = checkReferenceParts(changes, parts);
    if (checked.refused.size > 0) {
      return exerciseNameForm(
        c,
        typed,
        { refused: [...checked.refused.values()].flat() },
        400,
      );
    }
    if (check) return c.body(null, 204);
    saveHandEdit(db, changes);
    return c.redirect(
      `${EXERCISE_NAMES_PATH}?saved=${encodeURIComponent(nameLabel(row))}`,
      303,
    );
  });

  /** The load-rule form, with the rules, exercises and equipment it offers. */
  const loadRuleForm = (
    c: Context,
    typed: LoadRuleTyped,
    extra: { problem?: LoadRuleProblem; refused?: readonly string[] } = {},
    status?: ContentfulStatusCode,
  ) => {
    const parts = loadReferenceParts(db);
    const rules = parts.loadRules ?? [];
    const equipment = [
      ...(parts.emptyWeights?.keys() ?? []),
      ...rules.flatMap((r) =>
        r.entry.kind === "add_empty_weight" ? [r.entry.equipment] : [],
      ),
    ];
    return page(
      c,
      <LoadRuleFormPage
        typed={typed}
        rules={rules}
        exercises={[...(parts.exercises?.keys() ?? [])]}
        equipment={equipment}
        {...extra}
      />,
      status,
    );
  };

  app.get(LOAD_RULES_PATH, signedIn, (c) => {
    const f = s().edit.rules;
    const saved = c.req.query("saved");
    const deleted = c.req.query("deleted");
    const notice =
      saved !== undefined
        ? f.saved(saved)
        : deleted !== undefined
          ? f.deleted(deleted)
          : c.req.query("stale") !== undefined
            ? f.stale
            : undefined;
    return page(
      c,
      <LoadRulesPage
        rules={loadReferenceParts(db).loadRules ?? []}
        notice={notice}
      />,
    );
  });

  app.get(`${LOAD_RULES_PATH}/new`, signedIn, (c) =>
    loadRuleForm(c, newLoadRule(loadReferenceParts(db).loadRules ?? [])),
  );

  app.get(`${LOAD_RULES_PATH}/edit`, signedIn, (c) => {
    const rules = loadReferenceParts(db).loadRules ?? [];
    const at = Number(c.req.query("at") ?? "");
    if (!Number.isInteger(at) || rules[at] === undefined) return c.notFound();
    return loadRuleForm(c, loadRuleTyped(rules, at));
  });

  app.post(LOAD_RULES_PATH, signedIn, async (c) => {
    const body = await c.req.parseBody();
    const typed: LoadRuleTyped = {
      at: field(body, "at"),
      key: field(body, "key"),
      exercise: field(body, "exercise"),
      from: field(body, "from"),
      until: field(body, "until"),
      entry: field(body, "entry"),
      equipment: field(body, "equipment"),
      newEquipment: field(body, "newEquipment"),
      comment: field(body, "comment"),
      after: field(body, "after"),
    };
    const f = s().edit.rules;
    const parts = loadReferenceParts(db);
    const rules = parts.loadRules ?? [];
    const intent = field(body, "intent");
    // The position must still hold the rule the page showed: another tab may have
    // moved or changed the rules since.
    const at = typed.at === "" ? undefined : ruleAt(rules, typed.at, typed.key);
    const saved = at === undefined ? undefined : rules[at];

    if (intent === "up" || intent === "down") {
      if (at === undefined)
        return c.redirect(`${LOAD_RULES_PATH}?stale=1`, 303);
      saveHandEdit(db, { loadRules: movedLoadRule(rules, at, intent) });
      return c.redirect(LOAD_RULES_PATH, 303);
    }
    if (typed.at !== "" && saved === undefined) {
      return loadRuleForm(
        c,
        { ...typed, at: "", key: "", after: newLoadRule(rules).after },
        { problem: { field: "exercise", message: f.problems.missing } },
        409,
      );
    }
    // Sent by the form's script: the confirmation page if one is needed, else nothing,
    // and nothing saved either way.
    const check = field(body, "check") === "1";

    if (intent === "delete") {
      if (at === undefined || saved === undefined) {
        return c.redirect(LOAD_RULES_PATH, 303);
      }
      if (field(body, "confirm") !== "1") {
        return page(
          c,
          <LoadRuleDeletePage rule={saved} at={at} ruleKey={typed.key} />,
        );
      }
      if (check) return c.body(null, 204);
      saveHandEdit(db, { loadRules: rules.filter((_, i) => i !== at) });
      return c.redirect(
        `${LOAD_RULES_PATH}?deleted=${encodeURIComponent(ruleLabel(saved))}`,
        303,
      );
    }

    const row = readLoadRule(typed, parts);
    if ("field" in row) return loadRuleForm(c, typed, { problem: row }, 400);
    const changes = { loadRules: withLoadRule(rules, typed, row) };
    const checked = checkReferenceParts(changes, parts);
    if (checked.refused.size > 0) {
      return loadRuleForm(
        c,
        typed,
        { refused: [...checked.refused.values()].flat() },
        400,
      );
    }
    if (check) return c.body(null, 204);
    saveHandEdit(db, changes);
    return c.redirect(
      `${LOAD_RULES_PATH}?saved=${encodeURIComponent(ruleLabel(row))}`,
      303,
    );
  });

  /** The empty-weight form, with the load rules using the saved equipment. */
  const emptyWeightForm = (
    c: Context,
    typed: EmptyWeightTyped,
    extra: {
      problem?: EmptyWeightProblem;
      refused?: readonly string[];
      inUse?: boolean;
    } = {},
    status?: ContentfulStatusCode,
  ) => {
    const rules = loadReferenceParts(db).loadRules ?? [];
    const users =
      typed.original === "" ? [] : equipmentUsers(rules, typed.original);
    return page(
      c,
      <EmptyWeightFormPage typed={typed} users={users} {...extra} />,
      status,
    );
  };

  app.get(EMPTY_WEIGHTS_PATH, signedIn, (c) => {
    const f = s().edit.weights;
    const saved = c.req.query("saved");
    const deleted = c.req.query("deleted");
    const notice =
      saved !== undefined
        ? f.saved(saved)
        : deleted !== undefined
          ? f.deleted(deleted)
          : undefined;
    const parts = loadReferenceParts(db);
    return page(
      c,
      <EmptyWeightsPage
        weights={parts.emptyWeights ?? new Map()}
        rules={parts.loadRules ?? []}
        notice={notice}
      />,
    );
  });

  app.get(`${EMPTY_WEIGHTS_PATH}/new`, signedIn, (c) =>
    emptyWeightForm(c, NEW_EMPTY_WEIGHT),
  );

  app.get(`${EMPTY_WEIGHTS_PATH}/edit`, signedIn, (c) => {
    const equipment = c.req.query("equipment") ?? "";
    const kg = loadReferenceParts(db).emptyWeights?.get(equipment);
    if (kg === undefined) return c.notFound();
    return emptyWeightForm(c, emptyWeightTyped(equipment, kg));
  });

  app.post(EMPTY_WEIGHTS_PATH, signedIn, async (c) => {
    const body = await c.req.parseBody();
    const typed: EmptyWeightTyped = {
      original: field(body, "original"),
      equipment: field(body, "equipment"),
      weight: field(body, "weight"),
    };
    const f = s().edit.weights;
    const parts = loadReferenceParts(db);
    const weights: ReadonlyMap<string, number> =
      parts.emptyWeights ?? new Map();
    const rules = parts.loadRules ?? [];
    const { original } = typed;
    const saved = weights.get(original);
    if (original !== "" && saved === undefined) {
      return emptyWeightForm(
        c,
        { ...typed, original: "" },
        {
          problem: {
            field: "equipment",
            message: f.problems.missing(original),
          },
        },
        409,
      );
    }
    const users = original === "" ? [] : equipmentUsers(rules, original);
    // Sent by the form's script: the confirmation page if one is needed, else nothing,
    // and nothing saved either way.
    const check = field(body, "check") === "1";

    if (field(body, "intent") === "delete") {
      if (saved === undefined) return c.redirect(EMPTY_WEIGHTS_PATH, 303);
      if (users.length > 0) {
        return emptyWeightForm(
          c,
          emptyWeightTyped(original, saved),
          { inUse: true },
          409,
        );
      }
      if (field(body, "confirm") !== "1") {
        return page(c, <EmptyWeightDeletePage equipment={original} />);
      }
      if (check) return c.body(null, 204);
      const next = new Map(weights);
      next.delete(original);
      saveHandEdit(db, { emptyWeights: next });
      return c.redirect(
        `${EMPTY_WEIGHTS_PATH}?deleted=${encodeURIComponent(original)}`,
        303,
      );
    }

    const row = readEmptyWeight(typed, weights);
    if ("field" in row) {
      return emptyWeightForm(c, typed, { problem: row }, 400);
    }
    const renamed = original !== "" && row.equipment !== original;
    if (renamed && users.length > 0 && field(body, "confirm") !== "1") {
      return page(
        c,
        <EmptyWeightRenamePage
          typed={typed}
          to={row.equipment}
          users={users}
        />,
      );
    }
    const changes = {
      emptyWeights: withEmptyWeight(weights, original, row),
      ...(renamed && users.length > 0
        ? { loadRules: renamedEquipment(rules, original, row.equipment) }
        : {}),
    };
    const checked = checkReferenceParts(changes, parts);
    if (checked.refused.size > 0) {
      return emptyWeightForm(
        c,
        typed,
        { refused: [...checked.refused.values()].flat() },
        400,
      );
    }
    if (check) return c.body(null, 204);
    saveHandEdit(db, changes);
    return c.redirect(
      `${EMPTY_WEIGHTS_PATH}?saved=${encodeURIComponent(row.equipment)}`,
      303,
    );
  });

  /** The saved data, its standards and the drafts kept apart. */
  const standardsState = () => {
    const parts = loadReferenceParts(db);
    const standards: ReadonlyMap<string, readonly StandardRow[]> =
      parts.standards ?? new Map();
    return { parts, standards, drafts: loadStandardDrafts(db) };
  };
  type StandardsState = ReturnType<typeof standardsState>;

  /** The rows of a standard or a draft, undefined when it does not exist. */
  const standardRows = (
    state: StandardsState,
    key: string,
    draft: boolean,
  ): readonly StandardRow[] | undefined =>
    draft ? state.drafts.get(key) : state.standards.get(key);

  /**
   * The exercises using a standard or a draft. A draft sharing its name with a
   * standard a file brought has none: the exercises point to the standard.
   */
  const standardUsersOf = (
    state: StandardsState,
    key: string,
    draft: boolean,
  ) =>
    draft && state.standards.has(key)
      ? []
      : standardUsers(state.parts.exercises, key);

  const isDraft = (value: string | undefined) => value === "1";

  /** The screen of one standard or draft, or 404. */
  const standardScreen = (
    c: Context,
    key: string,
    draft: boolean,
    extra: {
      notice?: string;
      problem?: StandardProblem;
      refused?: readonly string[];
      inUse?: boolean;
    } = {},
    status?: ContentfulStatusCode,
  ) => {
    const state = standardsState();
    const rows = standardRows(state, key, draft);
    if (rows === undefined) return c.notFound();
    return page(
      c,
      <StandardPage
        standard={key}
        rows={rows}
        draft={draft}
        users={standardUsersOf(state, key, draft)}
        {...extra}
      />,
      status,
    );
  };

  /** The screen with the refusals of the checks between files, or undefined. */
  const refusedStandard = (
    changes: ReferenceParts,
    parts: ReferenceParts,
    refusedPage: (refused: readonly string[]) => Response | Promise<Response>,
  ) => {
    const checked = checkReferenceParts(changes, parts, undefined, true);
    if (checked.refused.size === 0) return undefined;
    return refusedPage([...checked.refused.values()].flat());
  };

  app.get(STANDARDS_PATH, signedIn, (c) => {
    const f = s().edit.standards;
    const deleted = c.req.query("deleted");
    const state = standardsState();
    return page(
      c,
      <StandardsPage
        standards={state.standards}
        drafts={state.drafts}
        users={(key) => standardUsers(state.parts.exercises, key).length}
        pending={levelsState().progress}
        notice={deleted === undefined ? undefined : f.deleted(deleted)}
      />,
    );
  });

  app.get(`${STANDARDS_PATH}/new`, signedIn, (c) =>
    page(c, <StandardKeyFormPage typed={{ original: "", key: "" }} />),
  );

  app.get(`${STANDARDS_PATH}/standard`, signedIn, (c) => {
    const f = s().edit.standards;
    const key = c.req.query("key") ?? "";
    const draft = isDraft(c.req.query("draft"));
    const q = (name: string) => c.req.query(name);
    const bodyweight = (name: string) => numberText(Number(q(name)));
    const notice =
      q("created") !== undefined
        ? f.created(key)
        : q("renamed") !== undefined
          ? f.renamed(key)
          : q("completed") !== undefined
            ? f.completed(key)
            : q("saved") !== undefined
              ? f.rowSaved(bodyweight("saved"))
              : q("deleted") !== undefined
                ? f.rowDeleted(bodyweight("deleted"))
                : undefined;
    return standardScreen(
      c,
      key,
      draft,
      notice === undefined ? {} : { notice },
    );
  });

  app.get(`${STANDARDS_PATH}/rename`, signedIn, (c) => {
    const key = c.req.query("key") ?? "";
    const draft = isDraft(c.req.query("draft"));
    if (standardRows(standardsState(), key, draft) === undefined) {
      return c.notFound();
    }
    return page(
      c,
      <StandardKeyFormPage typed={{ original: key, key }} draft={draft} />,
    );
  });

  app.get(`${STANDARDS_PATH}/row/new`, signedIn, (c) => {
    const key = c.req.query("key") ?? "";
    const draft = isDraft(c.req.query("draft"));
    const state = standardsState();
    if (standardRows(state, key, draft) === undefined) return c.notFound();
    return page(
      c,
      <StandardRowFormPage
        typed={newStandardRow(key, levelCount(state.parts) ?? 0)}
        draft={draft}
      />,
    );
  });

  app.get(`${STANDARDS_PATH}/row`, signedIn, (c) => {
    const key = c.req.query("key") ?? "";
    const draft = isDraft(c.req.query("draft"));
    const rows = standardRows(standardsState(), key, draft);
    const row = rows && rowOf(rows, c.req.query("bodyweight") ?? "");
    if (row === undefined) return c.notFound();
    return page(
      c,
      <StandardRowFormPage typed={standardRowTyped(key, row)} draft={draft} />,
    );
  });

  // The name form (a new draft or a rename) and the delete of a whole standard.
  app.post(STANDARDS_PATH, signedIn, async (c) => {
    const body = await c.req.parseBody();
    const typed: StandardKeyTyped = {
      original: field(body, "original"),
      key: field(body, "key"),
    };
    const draft = isDraft(field(body, "draft"));
    const f = s().edit.standards;
    const state = standardsState();
    const { parts, standards, drafts } = state;
    const { original } = typed;
    // Sent by the form's script: the confirmation page if one is needed, else nothing,
    // and nothing saved either way.
    const check = field(body, "check") === "1";
    const rows = standardRows(state, original, draft);
    if (original !== "" && rows === undefined) {
      return page(
        c,
        <StandardKeyFormPage
          typed={{ ...typed, original: "" }}
          problem={{ field: "key", message: f.problems.missing(original) }}
        />,
        409,
      );
    }
    const users =
      original === "" ? [] : standardUsersOf(state, original, draft);

    if (field(body, "intent") === "delete") {
      if (rows === undefined) return c.redirect(STANDARDS_PATH, 303);
      if (users.length > 0) {
        return standardScreen(c, original, draft, { inUse: true }, 409);
      }
      if (field(body, "confirm") !== "1") {
        return page(
          c,
          <StandardDeletePage
            standard={original}
            draft={draft}
            rows={rows.length}
          />,
        );
      }
      if (!draft) {
        const next = new Map(standards);
        next.delete(original);
        const refused = refusedStandard({ standards: next }, parts, (r) =>
          standardScreen(c, original, draft, { refused: r }, 400),
        );
        if (refused) return refused;
        if (check) return c.body(null, 204);
        saveHandEdit(db, { standards: next }, undefined, (tx) => {
          deletePendingValues(tx, original, false);
        });
      } else {
        if (check) return c.body(null, 204);
        db.transaction((tx) => {
          deleteStandardDraft(tx, original);
          deletePendingValues(tx, original, true);
        });
      }
      return c.redirect(
        `${STANDARDS_PATH}?deleted=${encodeURIComponent(original)}`,
        303,
      );
    }

    const taken = new Set([...standards.keys(), ...drafts.keys()]);
    const key = readStandardKey(typed, taken);
    if (typeof key !== "string") {
      return page(
        c,
        <StandardKeyFormPage typed={typed} draft={draft} problem={key} />,
        400,
      );
    }
    if (rows === undefined) {
      if (check) return c.body(null, 204);
      saveStandardDraft(db, key, []);
      return c.redirect(`${standardPath(key, true)}&created=1`, 303);
    }
    if (key === original) return c.redirect(standardPath(key, draft), 303);
    if (users.length > 0 && field(body, "confirm") !== "1") {
      return page(
        c,
        <StandardRenamePage
          typed={typed}
          draft={draft}
          to={key}
          users={users}
        />,
      );
    }
    const changes: ReferenceParts = {
      ...(draft
        ? {}
        : { standards: renamedStandard(standards, original, key) }),
      ...(users.length > 0 && parts.exercises
        ? {
            exercises: exercisesRenamedStandard(parts.exercises, original, key),
          }
        : {}),
    };
    const refused = refusedStandard(changes, parts, (r) =>
      page(
        c,
        <StandardKeyFormPage typed={typed} draft={draft} refused={r} />,
        400,
      ),
    );
    if (refused) return refused;
    if (check) return c.body(null, 204);
    const moved = { standard: key, draft };
    if (Object.keys(changes).length === 0) {
      db.transaction((tx) => {
        writeStandardDraft(tx, key, rows, original);
        movePendingStandard(tx, { standard: original, draft }, moved);
      });
    } else {
      saveHandEdit(db, changes, undefined, (tx) => {
        if (draft) writeStandardDraft(tx, key, rows, original);
        movePendingStandard(tx, { standard: original, draft }, moved);
      });
    }
    return c.redirect(`${standardPath(key, draft)}&renamed=1`, 303);
  });

  // One row of a standard or a draft: save or delete.
  app.post(`${STANDARDS_PATH}/row`, signedIn, async (c) => {
    // `level` repeats, one value per level.
    const body = await c.req.parseBody({ all: true });
    const typed: StandardRowTyped = {
      standard: field(body, "standard"),
      original: field(body, "original"),
      bodyweight: field(body, "bodyweight"),
      levels: fieldValues(body, "level"),
    };
    const draft = isDraft(field(body, "draft"));
    const f = s().edit.standards;
    const state = standardsState();
    const { parts, standards } = state;
    const key = typed.standard;
    const { original } = typed;
    const check = field(body, "check") === "1";
    const rows = standardRows(state, key, draft);
    if (rows === undefined) return c.redirect(STANDARDS_PATH, 303);
    const rowForm = (
      t: StandardRowTyped,
      extra: { problem?: StandardProblem; refused?: readonly string[] },
      status: ContentfulStatusCode,
    ) =>
      page(
        c,
        <StandardRowFormPage typed={t} draft={draft} {...extra} />,
        status,
      );
    if (original !== "" && rowOf(rows, original) === undefined) {
      return rowForm(
        { ...typed, original: "" },
        {
          problem: {
            field: "bodyweight",
            message: f.problems.rowMissing(numberText(Number(original))),
          },
        },
        409,
      );
    }
    const back = standardPath(key, draft);

    if (field(body, "intent") === "delete") {
      const saved = rowOf(rows, original);
      if (saved === undefined) return c.redirect(back, 303);
      if (!draft && rows.length <= 2) {
        return rowForm(
          standardRowTyped(key, saved),
          { problem: { field: "bodyweight", message: f.problems.lastRows } },
          409,
        );
      }
      if (field(body, "confirm") !== "1") {
        return page(
          c,
          <StandardRowDeletePage
            standard={key}
            draft={draft}
            original={original}
          />,
        );
      }
      const next = withoutStandardRow(rows, original);
      if (draft) {
        if (check) return c.body(null, 204);
        db.transaction((tx) => {
          writeStandardDraft(tx, key, next);
          deletePendingValues(tx, key, true, saved.bodyweight);
        });
      } else {
        const changes = { standards: withStandard(standards, key, next) };
        const refused = refusedStandard(changes, parts, (r) =>
          rowForm(standardRowTyped(key, saved), { refused: r }, 400),
        );
        if (refused) return refused;
        if (check) return c.body(null, 204);
        saveHandEdit(db, changes, undefined, (tx) => {
          deletePendingValues(tx, key, false, saved.bodyweight);
        });
      }
      return c.redirect(`${back}&deleted=${encodeURIComponent(original)}`, 303);
    }

    const row = readStandardRow(typed, rows);
    if ("field" in row) return rowForm(typed, { problem: row }, 400);
    const next = withStandardRow(rows, original, row);
    const saved = `saved=${encodeURIComponent(String(row.bodyweight))}`;
    // The new level's value follows a row whose body weight changed.
    const moveRow = (tx: Tx) => {
      if (original !== "") {
        movePendingRow(tx, key, draft, Number(original), row.bodyweight);
      }
    };
    if (draft && next.length < 2) {
      if (check) return c.body(null, 204);
      db.transaction((tx) => {
        writeStandardDraft(tx, key, next);
        moveRow(tx);
      });
      return c.redirect(`${back}&${saved}`, 303);
    }
    // A draft reaching two rows becomes a standard, unless a file brought that name.
    if (draft && standards.has(key)) {
      return rowForm(
        typed,
        {
          problem: { field: "bodyweight", message: f.problems.draftTaken(key) },
        },
        409,
      );
    }
    const changes = { standards: withStandard(standards, key, next) };
    const refused = refusedStandard(changes, parts, (r) =>
      rowForm(typed, { refused: r }, 400),
    );
    if (refused) return refused;
    if (check) return c.body(null, 204);
    if (draft) {
      saveHandEdit(db, changes, undefined, (tx) => {
        deleteStandardDraft(tx, key);
        moveRow(tx);
        movePendingStandard(
          tx,
          { standard: key, draft: true },
          { standard: key, draft: false },
        );
      });
      return c.redirect(`${standardPath(key, false)}&completed=1`, 303);
    }
    saveHandEdit(db, changes, undefined, moveRow);
    return c.redirect(`${back}&${saved}`, 303);
  });

  /** The state of "Level percentiles": the saved anchors, the rows, the new level. */
  const levelsState = () => {
    const state = standardsState();
    const anchors = state.parts.percentileAnchors ?? [];
    // 0 with no anchors saved: the screen then starts from nothing.
    const levels = Math.max(anchors.length - 1, 0);
    const pending = loadPendingLevel(db);
    const rows = levelRows(state.standards, state.drafts);
    const progress: PendingProgress | undefined = pending && {
      level: pending.levels + 1,
      filled: rows.filter((r) => pending.values.has(pendingRowKey(r))).length,
      total: rows.length,
    };
    return {
      ...state,
      anchors,
      levels,
      pending,
      rows,
      progress,
      ranksNeeded: needsRanks(state.parts.scale?.scale, levels),
    };
  };
  type LevelsState = ReturnType<typeof levelsState>;

  /** The percentiles screen, with the values as typed or as saved. */
  const percentilesScreen = (
    c: Context,
    st: LevelsState,
    extra: {
      typed?: readonly string[];
      notice?: string | undefined;
      problem?: LevelProblem;
      refused?: readonly string[];
    } = {},
    status?: ContentfulStatusCode,
  ) =>
    page(
      c,
      <PercentilesPage
        start={st.anchors.length === 0}
        typed={
          extra.typed ??
          (st.anchors.length === 0 ? ["", "", ""] : st.anchors.map(numberText))
        }
        pending={st.progress}
        notice={extra.notice}
        problem={extra.problem}
        refused={extra.refused}
      />,
      status,
    );

  /** Writes every draft again with `drafts`' rows, in their order. */
  const writeDrafts = (
    tx: Tx,
    drafts: ReadonlyMap<string, readonly StandardRow[]>,
  ) => {
    for (const [key, rows] of drafts) writeStandardDraft(tx, key, rows);
  };

  app.get(PERCENTILES_PATH, signedIn, (c) => {
    const f = s().edit.levels;
    const q = (name: string) => c.req.query(name);
    const n = (name: string) => Number(q(name));
    const notice =
      q("saved") !== undefined
        ? f.saved
        : q("added") !== undefined
          ? f.added(n("added"))
          : q("deleted") !== undefined
            ? f.deleted(n("deleted"))
            : q("cancelled") !== undefined
              ? f.cancelled(n("cancelled"))
              : undefined;
    return percentilesScreen(c, levelsState(), { notice });
  });

  // The list of percentiles, and the delete of the top level.
  app.post(PERCENTILES_PATH, signedIn, async (c) => {
    const body = await c.req.parseBody({ all: true });
    const f = s().edit.levels;
    const st = levelsState();
    const check = field(body, "check") === "1";
    const typed = fieldValues(body, "anchor");
    const intent = field(body, "intent");
    // With no anchors saved, the form starts from "Zero" and two levels, and may add more.
    const start = st.anchors.length === 0;
    const stale = () =>
      percentilesScreen(
        c,
        st,
        { problem: { field: "", message: f.problems.stale } },
        409,
      );
    // The page was opened before the number of levels changed.
    if (field(body, "levels") !== String(st.levels)) return stale();

    // Without the script, "+ Add a level" sends the page back with one more field.
    if (intent === "addLevel") {
      return start
        ? percentilesScreen(c, st, { typed: [...typed, ""] })
        : stale();
    }

    if (intent === "deleteLevel") {
      if (st.progress !== undefined) {
        return percentilesScreen(
          c,
          st,
          {
            problem: {
              field: "",
              message: f.problems.pending(st.progress.level),
            },
          },
          409,
        );
      }
      if (st.levels <= 2) {
        return percentilesScreen(
          c,
          st,
          { problem: { field: "", message: f.lastLevels } },
          409,
        );
      }
      const next = withTopLevelDeleted(st.parts, st.drafts, st.levels);
      if (field(body, "confirm") !== "1") {
        return page(
          c,
          <LevelDeletePage
            level={st.levels}
            percentile={st.anchors.at(-1) ?? 0}
            rows={st.rows.length}
            ranks={next.ranks}
          />,
        );
      }
      const refused = refusedStandard(next.changes, st.parts, (r) =>
        percentilesScreen(c, st, { refused: r }, 400),
      );
      if (refused) return refused;
      if (check) return c.body(null, 204);
      saveHandEdit(db, next.changes, undefined, (tx) => {
        writeDrafts(tx, next.drafts);
      });
      return c.redirect(
        `${PERCENTILES_PATH}?deleted=${String(st.levels)}`,
        303,
      );
    }

    if (start ? typed.length < 3 : typed.length !== st.anchors.length) {
      return stale();
    }
    const anchors = readAnchors(typed);
    if ("field" in anchors) {
      return percentilesScreen(c, st, { typed, problem: anchors }, 400);
    }
    const changes = { percentileAnchors: anchors };
    const refused = refusedStandard(changes, st.parts, (r) =>
      percentilesScreen(c, st, { typed, refused: r }, 400),
    );
    if (refused) return refused;
    if (check) return c.body(null, 204);
    saveHandEdit(db, changes);
    return c.redirect(`${PERCENTILES_PATH}?saved=1`, 303);
  });

  /** The new level's screen, with the values as typed or as saved. */
  const pendingScreen = (
    c: Context,
    st: LevelsState,
    extra: {
      typed?: PendingTyped;
      notice?: string | undefined;
      problem?: LevelProblem;
      refused?: readonly string[];
    } = {},
    status?: ContentfulStatusCode,
  ) =>
    page(
      c,
      <PendingLevelPage
        level={st.levels + 1}
        saved={st.pending !== undefined}
        typed={extra.typed ?? pendingTyped(st.pending)}
        rows={st.rows}
        ranksNeeded={st.ranksNeeded}
        progress={st.progress}
        notice={extra.notice}
        problem={extra.problem}
        refused={extra.refused}
      />,
      status,
    );

  app.get(PENDING_LEVEL_PATH, signedIn, (c) => {
    const st = levelsState();
    if (st.anchors.length === 0) return c.redirect(PERCENTILES_PATH, 303);
    return pendingScreen(c, st, {
      notice:
        c.req.query("saved") === undefined
          ? undefined
          : s().edit.levels.pending.saved,
    });
  });

  // The new level: keep what is filled, switch once complete, or cancel it.
  app.post(PENDING_LEVEL_PATH, signedIn, async (c) => {
    // `row`, `value` and `rank` repeat.
    const body = await c.req.parseBody({ all: true });
    const f = s().edit.levels;
    const st = levelsState();
    const check = field(body, "check") === "1";
    if (st.anchors.length === 0) return c.redirect(PERCENTILES_PATH, 303);
    const level = st.levels + 1;
    const keys = fieldValues(body, "row");
    const values = fieldValues(body, "value");
    const typed: PendingTyped = {
      percentile: field(body, "percentile"),
      values: new Map(keys.map((key, i) => [key, values[i] ?? ""])),
      ranks: fieldValues(body, "rank"),
    };
    if (
      field(body, "levels") !== String(st.levels) ||
      (st.pending !== undefined && st.pending.levels !== st.levels)
    ) {
      return pendingScreen(
        c,
        st,
        { problem: { field: "", message: f.problems.stale } },
        409,
      );
    }
    const intent = field(body, "intent");

    if (intent === "cancel") {
      if (st.progress === undefined) return c.redirect(PERCENTILES_PATH, 303);
      if (field(body, "confirm") !== "1") {
        return page(
          c,
          <PendingCancelPage level={level} filled={st.progress.filled} />,
        );
      }
      if (check) return c.body(null, 204);
      db.transaction((tx) => {
        deletePendingLevel(tx);
      });
      return c.redirect(`${PERCENTILES_PATH}?cancelled=${String(level)}`, 303);
    }

    // Without the script, "+ Add a rank" sends the page back with one more field.
    if (intent === "addRank") {
      const ranks = typed.ranks.length > 0 ? typed.ranks : [""];
      return pendingScreen(c, st, {
        typed: { ...typed, ranks: [...ranks, ""] },
      });
    }

    const read = readPendingLevel(
      typed,
      st.rows,
      scaleNames(st.parts.scale?.scale),
    );
    if ("field" in read) {
      return pendingScreen(c, st, { typed, problem: read }, 400);
    }
    if (!pendingComplete(read, st.rows, st.ranksNeeded)) {
      if (check) return c.body(null, 204);
      db.transaction((tx) => {
        writePendingLevel(tx, { levels: st.levels, ...read });
      });
      return c.redirect(`${PENDING_LEVEL_PATH}?saved=1`, 303);
    }
    // Complete: the ranking switches to the new level everywhere at once.
    const next = withLevelAdded(st.parts, st.drafts, read, st.ranksNeeded);
    const refused = refusedStandard(next.changes, st.parts, (r) =>
      pendingScreen(c, st, { typed, refused: r }, 400),
    );
    if (refused) return refused;
    if (check) return c.body(null, 204);
    saveHandEdit(db, next.changes, undefined, (tx) => {
      writeDrafts(tx, next.drafts);
      deletePendingLevel(tx);
    });
    return c.redirect(`${PERCENTILES_PATH}?added=${String(level)}`, 303);
  });

  /** "Rank scale", with the level percentiles its ceiling may take. */
  const scaleScreen = (
    c: Context,
    extra: {
      notice?: string | undefined;
      problem?: RankProblem;
      ceiling?: { choice: string; other: string };
    } = {},
    status?: ContentfulStatusCode,
  ) => {
    const parts = loadReferenceParts(db);
    return page(
      c,
      <ScalePage
        part={parts.scale}
        anchors={parts.percentileAnchors ?? []}
        {...extra}
      />,
      status,
    );
  };

  const rankForm = (
    c: Context,
    typed: RankTyped,
    problem?: RankProblem,
    status?: ContentfulStatusCode,
  ) => {
    const part = loadReferenceParts(db).scale;
    if (part === undefined) return c.redirect(SCALE_PATH, 303);
    return page(
      c,
      <RankFormPage part={part} typed={typed} problem={problem} />,
      status,
    );
  };

  app.get(SCALE_PATH, signedIn, (c) => {
    const f = s().edit.scale;
    const saved = c.req.query("saved");
    const deleted = c.req.query("deleted");
    const notice =
      c.req.query("switched") !== undefined
        ? f.switch.switched
        : c.req.query("created") !== undefined
          ? f.start.created
          : c.req.query("ceiling") !== undefined
            ? f.ceilingSaved
            : saved !== undefined
              ? f.saved(saved)
              : deleted !== undefined
                ? f.deleted(deleted)
                : undefined;
    return scaleScreen(c, { notice });
  });

  /** "Start from scratch", for as many zones as the standards have levels. */
  const startScreen = (
    c: Context,
    typed?: StartTyped,
    problem?: RankProblem,
    status?: ContentfulStatusCode,
  ) => {
    const levels = levelCount(loadReferenceParts(db));
    return page(
      c,
      <StartScalePage
        typed={typed ?? startTyped(levels ?? 0)}
        levels={levels}
        problem={problem}
      />,
      status,
    );
  };

  app.get(SCALE_START_PATH, signedIn, (c) => {
    if (loadReferenceParts(db).scale !== undefined) {
      return c.redirect(SCALE_PATH, 303);
    }
    return startScreen(c);
  });

  /** "Change the type", with the values as typed or as first offered. */
  const switchScreen = (
    c: Context,
    part: NonNullable<ReferenceParts["scale"]>,
    typed?: SwitchTyped,
    problem?: RankProblem,
    status?: ContentfulStatusCode,
  ) => {
    const levels = levelCount(loadReferenceParts(db));
    return page(
      c,
      <SwitchScalePage
        part={part}
        typed={typed ?? switchTyped(part, levels ?? 0)}
        levels={levels}
        problem={problem}
      />,
      status,
    );
  };

  app.get(SCALE_SWITCH_PATH, signedIn, (c) => {
    const part = loadReferenceParts(db).scale;
    if (part === undefined) return c.redirect(SCALE_PATH, 303);
    return switchScreen(c, part);
  });

  app.get(`${SCALE_PATH}/new`, signedIn, (c) => {
    const part = loadReferenceParts(db).scale;
    if (part === undefined) return c.redirect(SCALE_PATH, 303);
    return rankForm(c, newRankTyped(part.scale));
  });

  app.get(`${SCALE_PATH}/edit`, signedIn, (c) => {
    const part = loadReferenceParts(db).scale;
    const name = c.req.query("name") ?? "";
    if (part === undefined) return c.redirect(SCALE_PATH, 303);
    if (!listOrder(part.scale).includes(name)) return c.notFound();
    return rankForm(c, rankTyped(part, name));
  });

  // The ceiling, the moves of "↑" "↓", and the rank form.
  app.post(SCALE_PATH, signedIn, async (c) => {
    const body = await c.req.parseBody({ all: true });
    const f = s().edit.scale;
    const part = loadReferenceParts(db).scale;
    const intent = field(body, "intent");
    // With no scale saved: "Start from the example" and "Start from scratch".
    if (intent === "example" || intent === "start") {
      if (part !== undefined) return c.redirect(SCALE_PATH, 303);
      if (intent === "example") {
        saveHandEdit(db, { scale: exampleScale() });
        return c.redirect(`${SCALE_PATH}?created=1`, 303);
      }
      const levels = levelCount(loadReferenceParts(db));
      const typed: StartTyped = {
        basis: field(body, "basis"),
        first: field(body, "first"),
        top: field(body, "top"),
        zones: Array.from({ length: levels ?? 0 }, (_, i) =>
          field(body, `zone-${String(i)}`),
        ),
      };
      const started = startScale(typed, levels);
      if ("field" in started) return startScreen(c, typed, started, 400);
      saveHandEdit(db, { scale: started });
      return c.redirect(`${SCALE_PATH}?created=1`, 303);
    }
    if (part === undefined) return c.redirect(SCALE_PATH, 303);
    const scale = part.scale;

    if (intent === "switch") {
      const typed: SwitchTyped = {
        ranks: fieldValues(body, "rank"),
        values: fieldValues(body, "value"),
      };
      const next = switchedScale(
        part,
        typed,
        levelCount(loadReferenceParts(db)),
      );
      if ("field" in next) return switchScreen(c, part, typed, next, 400);
      const split = splitFamily(next);
      if (split !== undefined && split !== splitFamily(part)) {
        return switchScreen(
          c,
          part,
          typed,
          { field: "zone", message: f.problems.familySplit(split) },
          400,
        );
      }
      if (field(body, "confirm") !== "1") {
        return page(
          c,
          <SwitchConfirmPage before={scale} after={next.scale} typed={typed} />,
        );
      }
      saveHandEdit(db, { scale: next });
      return c.redirect(`${SCALE_PATH}?switched=1`, 303);
    }
    const lastInZone = (zone: number) =>
      f.problems.lastInZone(f.zoneName(zone));

    if (intent === "ceiling") {
      if (scale.basis !== "percentile") return c.redirect(SCALE_PATH, 303);
      const typed = {
        choice: field(body, "ceiling"),
        other: field(body, "otherCeiling"),
      };
      const ceiling = readCeiling(typed.choice, typed.other);
      if (ceiling !== null && typeof ceiling === "object") {
        return scaleScreen(c, { problem: ceiling, ceiling: typed }, 400);
      }
      saveHandEdit(db, { scale: { ...part, scale: { ...scale, ceiling } } });
      return c.redirect(`${SCALE_PATH}?ceiling=1#ceiling`, 303);
    }

    if (intent === "up" || intent === "down") {
      const name = field(body, "name");
      // Another tab may have renamed or deleted the rank since.
      if (!listOrder(scale).includes(name)) {
        return scaleScreen(
          c,
          { problem: { field: "after", message: f.stale } },
          409,
        );
      }
      const next = movedRank(part, name, intent);
      const split = splitFamily(next);
      if (split !== undefined && split !== splitFamily(part)) {
        return scaleScreen(
          c,
          {
            problem: {
              field: "family",
              message: f.problems.familySplit(split),
            },
          },
          409,
        );
      }
      saveHandEdit(db, { scale: next });
      return c.redirect(SCALE_PATH, 303);
    }

    const typed: RankTyped = {
      original: field(body, "original"),
      name: field(body, "name"),
      share: field(body, "share"),
      zone: field(body, "zone"),
      color: field(body, "color"),
      otherColor: field(body, "otherColor"),
      dots: field(body, "dots"),
      family: field(body, "family"),
      newFamily: field(body, "newFamily"),
      after: field(body, "after"),
    };
    if (typed.original !== "" && !listOrder(scale).includes(typed.original)) {
      return rankForm(
        c,
        { ...typed, original: "" },
        { field: "name", message: f.problems.missing },
        409,
      );
    }
    if (intent === "delete") {
      const name = typed.original;
      if (name === "") return c.redirect(SCALE_PATH, 303);
      const next = withoutRank(part, name);
      const empty = emptyZone(next.scale);
      const kept =
        name === topRank(scale)
          ? f.problems.topKept
          : scale.basis === "percentile" && scale.ranks.length <= 1
            ? f.problems.lastRank
            : empty !== undefined && scale.basis === "level"
              ? lastInZone(empty)
              : undefined;
      if (kept !== undefined) {
        return rankForm(c, typed, { field: "name", message: kept }, 409);
      }
      if (field(body, "confirm") !== "1") {
        const ranking = rankingData();
        const holders =
          ranking.state === "ready"
            ? rankHolders(ranking.data, name, next.scale)
            : [];
        return page(c, <RankDeletePage name={name} holders={holders} />);
      }
      saveHandEdit(db, { scale: next });
      return c.redirect(
        `${SCALE_PATH}?deleted=${encodeURIComponent(name)}`,
        303,
      );
    }

    const rank = readRank(typed, part);
    if ("field" in rank) return rankForm(c, typed, rank, 400);
    const next = withRank(part, typed, rank);
    // Moving the last rank of a zone to another one would leave a gap without a rank.
    const empty = emptyZone(next.scale);
    if (empty !== undefined) {
      return rankForm(
        c,
        typed,
        { field: "zone", message: lastInZone(empty) },
        400,
      );
    }
    const split = splitFamily(next);
    if (split !== undefined && split !== splitFamily(part)) {
      return rankForm(
        c,
        typed,
        { field: "family", message: f.problems.familySplit(split) },
        400,
      );
    }
    if (field(body, "check") === "1") return c.body(null, 204);
    saveHandEdit(db, { scale: next });
    return c.redirect(
      `${SCALE_PATH}?saved=${encodeURIComponent(rank.name)}`,
      303,
    );
  });

  app.get("/setup", (c) => {
    if (account() !== undefined) return c.notFound();
    return page(c, <SetupCodePage />);
  });

  const refuseCode = (c: Context) => {
    log(c, "setup_code_invalid");
    return page(c, <SetupCodePage error={text().setup.codeInvalid} />, 403);
  };

  // Step 1: the code alone. A valid code opens the account form, which carries it
  // along and is checked again when submitted.
  app.post("/setup", async (c) => {
    if (account() !== undefined) return c.notFound();
    const code = field(await c.req.parseBody(), "code");
    if (!setupCode.matches(code)) return refuseCode(c);
    return page(
      c,
      <SetupAccountPage code={code} minLength={PASSWORD_MIN_LENGTH} />,
    );
  });

  // Step 2: username and password.
  app.post("/setup/account", async (c) => {
    if (account() !== undefined) return c.notFound();
    const body = await c.req.parseBody();
    const code = field(body, "code");
    const username = field(body, "username").trim();
    const password = field(body, "password");
    const confirm = field(body, "confirm");
    const refuse = (error: string, errorField: AccountField) =>
      page(
        c,
        <SetupAccountPage
          code={code}
          minLength={PASSWORD_MIN_LENGTH}
          error={error}
          errorField={errorField}
          username={username}
        />,
        400,
      );

    if (!setupCode.matches(code)) return refuseCode(c);
    if (username === "")
      return refuse(text().setup.usernameRequired, "username");
    const problem = passwordProblem(password, confirm);
    if (problem !== undefined) return refuse(problem.error, problem.field);

    const passwordHash = await hashPassword(password, deps.passwordParams);
    // The table holds one row: a second setup racing this one ends up here.
    const created = db
      .insert(user)
      .values({
        id: 1,
        username,
        passwordHash,
        createdAt: localMinute(now()),
      })
      .onConflictDoNothing()
      .run();
    if (created.changes === 0) return c.notFound();

    log(c, "setup_completed");
    startSession(c);
    return c.redirect("/", 303);
  });

  app.get("/login", (c) => {
    if (account() === undefined) return c.redirect("/setup");
    if (isLoggedIn(c)) return c.redirect("/");
    return page(c, <LoginPage />);
  });

  app.post("/login", async (c) => {
    const current = account();
    if (current === undefined) return c.redirect("/setup", 303);

    // Taken before the slow check, so requests sent together cannot all get one.
    const wait = throttle.take();
    if (wait > 0) {
      log(c, "login_throttled");
      return page(c, <LoginPage error={text().login.throttled(wait)} />, 429, {
        "Retry-After": String(wait),
      });
    }

    const body = await c.req.parseBody();
    const username = field(body, "username").trim();
    // The password is always checked, so the answer takes the same time whether or not
    // the username was right.
    const passwordOk = await verifyPassword(
      field(body, "password"),
      current.passwordHash,
    );
    const usernameOk =
      username.toLowerCase() === current.username.toLowerCase();

    if (!(passwordOk && usernameOk)) {
      log(c, "login_failed");
      return page(
        c,
        <LoginPage error={text().login.invalid} invalid username={username} />,
        401,
      );
    }

    throttle.recordSuccess();
    log(c, "login_succeeded");
    startSession(c);
    return c.redirect("/", 303);
  });

  // Password reset: a code printed in the logs, then a new password (docs/hosting.md).
  // Only for a visitor who is not logged in, once the account exists.
  const resetGuard: MiddlewareHandler = async (c, next) => {
    const status = c.req.method === "GET" ? 302 : 303;
    if (account() === undefined) return c.redirect("/setup", status);
    if (isLoggedIn(c)) return c.redirect("/", status);
    await next();
  };
  // "/reset/*" also matches "/reset" itself.
  app.use("/reset/*", resetGuard);

  const requestPage = (c: Context, error?: string) =>
    page(
      c,
      <ResetRequestPage minutes={RESET_CODE_MINUTES} error={error} />,
      error === undefined ? undefined : 403,
    );

  /** Logs a refused code and answers with the page that fits its state. */
  const refuseResetCode = (
    c: Context,
    check: Exclude<ResetCheck, { status: "ok" }>,
  ) => {
    const s = text().reset;
    log(c, "reset_code_invalid");
    if (check.status === "wrong" && check.triesLeft > 0) {
      return page(
        c,
        <ResetCodePage
          minutes={RESET_CODE_MINUTES}
          error={s.wrong(check.triesLeft)}
        />,
        403,
      );
    }
    if (check.status === "wrong") log(c, "reset_code_cancelled");
    return requestPage(
      c,
      check.status === "wrong" ? s.cancelled : s[check.status],
    );
  };

  app.get("/reset", (c) => requestPage(c));

  // A valid code is kept, not printed again, and keeps its expiry.
  app.post("/reset/request", (c) => {
    const request = resetCode.request();
    log(c, "reset_requested");
    if (request.created) {
      write(
        `${now().toISOString()} reset_code ${request.value} (valid until ${request.expiresAt.toISOString()}, enter it on /reset)`,
      );
    }
    return page(c, <ResetCodePage minutes={RESET_CODE_MINUTES} />);
  });

  app.post("/reset", async (c) => {
    const code = field(await c.req.parseBody(), "code");
    const check = resetCode.check(code);
    if (check.status !== "ok") return refuseResetCode(c, check);
    return page(
      c,
      <ResetPasswordPage
        code={code}
        username={account()?.username ?? ""}
        minLength={PASSWORD_MIN_LENGTH}
      />,
    );
  });

  app.post("/reset/password", async (c) => {
    const current = account();
    if (current === undefined) return c.redirect("/setup", 303);
    const body = await c.req.parseBody();
    const code = field(body, "code");
    const check = resetCode.check(code);
    if (check.status !== "ok") return refuseResetCode(c, check);

    const problem = passwordProblem(
      field(body, "password"),
      field(body, "confirm"),
    );
    if (problem !== undefined) {
      return page(
        c,
        <ResetPasswordPage
          code={code}
          username={current.username}
          minLength={PASSWORD_MIN_LENGTH}
          error={problem.error}
          errorField={problem.field}
        />,
        400,
      );
    }

    const passwordHash = await hashPassword(
      field(body, "password"),
      deps.passwordParams,
    );
    // Checked again: the hash takes time, and another request may have used the code.
    const recheck = resetCode.check(code);
    if (recheck.status !== "ok") return refuseResetCode(c, recheck);
    resetCode.consume();
    db.update(user).set({ passwordHash }).where(eq(user.id, current.id)).run();
    // Every login ends, in case someone else had one, and the login wait is lifted.
    deleteAllSessions(db);
    throttle.recordSuccess();
    log(c, "reset_completed");
    startSession(c);
    return c.redirect("/", 303);
  });

  /** The models the settings show rates for: those used, and that of new conversations. */
  const ratedModels = (): RatedModel[] => {
    const known = loadKnownModels(db);
    const used = usedModels(db);
    const chosen = loadAssistantAccess(db, secretBox)?.model;
    if (chosen !== undefined && !used.has(chosen)) {
      used.set(chosen, { priced: false });
    }
    return [...used].map(([model, { priced }]) => ({
      model,
      priced,
      rates: known.get(model)?.rates,
    }));
  };

  // Settings page: the username and the password, each confirmed by the current password
  // (docs/hosting.md).
  const settingsPage = (
    c: Context,
    props: {
      error?: SettingsError;
      saved?: SettingsSaved | undefined;
      typedUsername?: string;
      logoutOthers?: boolean;
      eraseChoice?: EraseChoice;
      weightOutcome?: BodyweightOutcome | undefined;
      fill?: string | undefined;
      devicesOutcome?: DevicesOutcome | undefined;
      assistant?: Omit<AssistantSection, "access" | "models">;
    } = {},
    status?: ContentfulStatusCode,
  ) => {
    const { weightOutcome, fill, devicesOutcome, assistant, ...rest } = props;
    const weights = loadBodyweights(db);
    const loaded = rankingData();
    const muscles =
      loaded.state === "ready"
        ? switchableMuscles(loaded.views.all)
            .sort(compareFrench)
            .map((muscle) => ({
              muscle,
              out: loaded.views.marks.muscles.has(muscle),
            }))
        : undefined;
    return page(
      c,
      <SettingsPage
        username={account()?.username ?? ""}
        minLength={PASSWORD_MIN_LENGTH}
        bodyweights={{
          weights,
          undated: undatedBodyweight(db),
          uncovered: uncoveredSessions(sessionDates(db), weights),
          today: localIsoDate(now()),
          fill: fill !== undefined && isIsoDate(fill) ? fill : undefined,
          outcome: weightOutcome,
        }}
        devices={{
          sessions: listSessions(db, now()),
          currentId: sessionIdOf(getCookie(c, SESSION_COOKIE) ?? ""),
          now: now(),
          outcome: devicesOutcome,
        }}
        assistant={{
          access: loadAssistantAccess(db, secretBox),
          models: ratedModels(),
          ...assistant,
        }}
        muscles={muscles}
        {...rest}
      />,
      status,
    );
  };

  /**
   * Checks the current password against this session's tries. A wrong one answers with
   * the tries left, and the last one ends the session; `undefined` means it was right.
   */
  const checkCurrent = async (
    c: Context,
    typed: string,
    refused: Omit<SettingsError, "message" | "field"> & {
      readonly typedUsername?: string;
      readonly logoutOthers?: boolean;
      readonly eraseChoice?: EraseChoice;
    },
  ): Promise<Response | undefined> => {
    const token = getCookie(c, SESSION_COOKIE) ?? "";
    const current = account();
    if (current === undefined) return c.redirect("/setup", 303);
    const left = passwordTries.take(token);
    if (left !== undefined) {
      if (await verifyPassword(typed, current.passwordHash)) {
        passwordTries.clear(token);
        return undefined;
      }
      log(c, "account_password_invalid");
    }
    if (left !== undefined && left > 0) {
      const { form, ...rest } = refused;
      return settingsPage(
        c,
        {
          error: {
            form,
            message: text().settings.wrong(left),
            field: "current",
          },
          ...rest,
        },
        403,
      );
    }
    // Out of tries: the request that took the last one logs the end, once.
    deleteSession(db, token);
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    if (left === 0) log(c, "account_session_ended");
    return page(c, <LoginPage error={text().settings.sessionEnded} />, 403);
  };

  const SAVED: ReadonlySet<string> = new Set<SettingsSaved>([
    "username",
    "password",
    "password-others",
    "restored",
    "erased-workouts",
    "erased-bodyweights",
    "erased-data",
  ]);

  /**
   * The list shown to pick a model, asked from the provider each time. What it says of
   * their context is kept, so that a conversation shows it without asking again.
   */
  const modelsToPick = async (
    access: AssistantAccess,
  ): Promise<NonNullable<AssistantSection["picking"]>["models"]> => {
    try {
      const models = await connect(access).listModels(
        AbortSignal.timeout(MODEL_LIST_TIMEOUT_MS),
      );
      saveModelContexts(db, models);
      return models;
    } catch (error) {
      if (error instanceof AssistantError) return error;
      throw error;
    }
  };

  app.get("/settings", signedIn, async (c) => {
    const saved = c.req.query("saved");
    const assistant = c.req.query("assistant");
    const access = loadAssistantAccess(db, secretBox);
    const outcome = (["saved", "deleted", "model"] as const).find(
      (kind) => kind === assistant,
    );
    const rates = c.req.query("rates") ?? c.req.query("rates-saved");
    return settingsPage(c, {
      assistant: {
        outcome: outcome === undefined ? undefined : { kind: outcome },
        rates:
          rates === undefined
            ? undefined
            : { model: rates, saved: c.req.query("rates") === undefined },
        // A new access without a default model goes on with the choice of one.
        picking:
          access !== undefined &&
          !access.keyLost &&
          (assistant === "models" ||
            (assistant === "saved" && access.model === undefined))
            ? { models: await modelsToPick(access) }
            : undefined,
      },
      saved:
        saved !== undefined && SAVED.has(saved)
          ? (saved as SettingsSaved)
          : undefined,
      weightOutcome: weightSaved(
        c.req.query("weight"),
        c.req.query("date"),
        c.req.query("kg"),
      ),
      fill: c.req.query("fill"),
      devicesOutcome: DEVICES_OUTCOMES.find(
        (outcome) => outcome === c.req.query("devices"),
      ),
    });
  });

  // Body weights: each change is kept with its date, and ranks read them by date
  // (docs/methods.md, "Body weight"). They need no password: they are no login detail.
  const weightSavedText = () =>
    ({
      added: text().settings.bodyweight.added,
      edited: text().settings.bodyweight.edited,
      deleted: text().settings.bodyweight.deleted,
      dated: text().settings.bodyweight.dated,
    }) as const;
  type WeightSaved = keyof ReturnType<typeof weightSavedText>;

  /** The message of a saved weight form, from the address it redirected to. */
  const weightSaved = (
    kind: string | undefined,
    date: string | undefined,
    kg: string | undefined,
  ): BodyweightOutcome | undefined => {
    if (kind === undefined || !Object.hasOwn(weightSavedText(), kind)) return;
    const weight = parseBodyweight(kg ?? "");
    if (date === undefined || !isIsoDate(date) || weight === "weight_invalid") {
      return;
    }
    const message = weightSavedText()[kind as WeightSaved](
      date,
      kgText(weight),
    );
    return { kind: "saved", message };
  };
  const savedWeight = (
    c: Context,
    kind: WeightSaved,
    date: string,
    kg: number,
  ) =>
    c.redirect(
      `/settings?${new URLSearchParams({ weight: kind, date, kg: String(kg) }).toString()}`,
      303,
    );

  const problemText = (): Record<BodyweightProblem, string> => ({
    date_invalid: text().settings.bodyweight.dateInvalid,
    date_future: text().settings.bodyweight.dateFuture,
    weight_invalid: text().settings.bodyweight.weightInvalid,
  });
  const refuseWeight = (
    c: Context,
    status: ContentfulStatusCode,
    refusal: {
      form: BodyweightForm;
      field: "date" | "weight";
      message: string;
      row?: string;
      typed?: { date: string; weight: string };
    },
  ) =>
    settingsPage(c, { weightOutcome: { kind: "error", ...refusal } }, status);

  app.post("/settings/bodyweights", signedIn, async (c) => {
    const body = await c.req.parseBody();
    const typed = {
      date: field(body, "date"),
      weight: field(body, "bodyweight"),
    };
    const parsed = parseBodyweightDate(typed.date, localIsoDate(now()));
    if ("problem" in parsed) {
      return refuseWeight(c, 400, {
        form: "add",
        field: "date",
        message: problemText()[parsed.problem],
        typed,
      });
    }
    const { date } = parsed;
    const bodyweight = parseBodyweight(typed.weight);
    if (bodyweight === "weight_invalid") {
      return refuseWeight(c, 400, {
        form: "add",
        field: "weight",
        message: problemText()[bodyweight],
        typed,
      });
    }
    if (!addBodyweight(db, { date, bodyweight })) {
      return refuseWeight(c, 409, {
        form: "add",
        field: "date",
        message: text().settings.bodyweight.taken(
          date,
          kgText(bodyweightOn(db, date) ?? bodyweight),
        ),
        typed,
      });
    }
    return savedWeight(c, "added", date, bodyweight);
  });

  app.post("/settings/bodyweights/:date", signedIn, async (c) => {
    const date = c.req.param("date");
    const body = await c.req.parseBody();
    if (!isIsoDate(date)) return c.notFound();
    const missing = () =>
      refuseWeight(c, 404, {
        form: "row",
        field: "weight",
        message: text().settings.bodyweight.missing(date),
      });
    if (field(body, "intent") === "delete") {
      const deleted = deleteBodyweight(db, date);
      return deleted === undefined
        ? missing()
        : savedWeight(c, "deleted", date, deleted);
    }
    const typed = { date, weight: field(body, "bodyweight") };
    const bodyweight = parseBodyweight(typed.weight);
    if (bodyweight === "weight_invalid") {
      return refuseWeight(c, 400, {
        form: "row",
        field: "weight",
        row: date,
        message: problemText()[bodyweight],
        typed,
      });
    }
    return editBodyweight(db, { date, bodyweight })
      ? savedWeight(c, "edited", date, bodyweight)
      : missing();
  });

  app.post("/settings/undated-bodyweight", signedIn, async (c) => {
    const body = await c.req.parseBody();
    const typed = { date: field(body, "date"), weight: "" };
    const parsed = parseBodyweightDate(typed.date, localIsoDate(now()));
    if ("problem" in parsed) {
      return refuseWeight(c, 400, {
        form: "undated",
        field: "date",
        message: problemText()[parsed.problem],
        typed,
      });
    }
    const { date } = parsed;
    const result = dateUndatedBodyweight(db, date);
    switch (result.kind) {
      case "dated":
        return savedWeight(c, "dated", date, result.bodyweight);
      case "none":
        return refuseWeight(c, 409, {
          form: "undated",
          field: "date",
          message: text().settings.bodyweight.noUndated,
        });
      case "taken":
        return refuseWeight(c, 409, {
          form: "undated",
          field: "date",
          message: text().settings.bodyweight.taken(
            date,
            kgText(result.stored),
          ),
          typed,
        });
    }
  });

  app.post("/settings/username", signedIn, async (c) => {
    const body = await c.req.parseBody();
    const username = field(body, "username").trim();
    // An empty name is refused before the password is checked, so it costs no try.
    if (username === "") {
      return settingsPage(
        c,
        {
          error: {
            form: "username",
            message: text().setup.usernameRequired,
            field: "username",
          },
          typedUsername: username,
        },
        400,
      );
    }
    const refused = await checkCurrent(c, field(body, "current"), {
      form: "username",
      typedUsername: username,
    });
    if (refused !== undefined) return refused;
    // The table holds the single account, created with id 1.
    db.update(user).set({ username }).where(eq(user.id, 1)).run();
    log(c, "account_username_changed");
    return c.redirect("/settings?saved=username", 303);
  });

  // The access to the AI asks for no password: whoever is logged in could use the
  // assistant anyway, and the saved key is never shown nor sent to another address.
  app.post("/settings/assistant", signedIn, async (c) => {
    const form = readAccessForm(
      formFields(await c.req.parseBody()),
      loadAssistantAccess(db, secretBox),
    );
    if (form.status === "refused") {
      return settingsPage(c, { assistant: { refused: form } }, 400);
    }
    saveAssistantAccess(db, secretBox, form.access);
    log(c, "assistant_access_saved");
    return c.redirect("/settings?assistant=saved", 303);
  });

  app.post("/settings/assistant/model", signedIn, async (c) => {
    const access = loadAssistantAccess(db, secretBox);
    if (access === undefined) return c.redirect("/settings", 303);
    const body = await c.req.parseBody();
    const model = modelName(field(body, "listed"), field(body, "typed"));
    if (model === undefined) {
      const models = await modelsToPick(access);
      return settingsPage(
        c,
        { assistant: { picking: { models, missing: true } } },
        400,
      );
    }
    saveAssistantModel(db, model);
    return c.redirect("/settings?assistant=model", 303);
  });

  app.post("/settings/assistant/rates", signedIn, async (c) => {
    const body = await c.req.parseBody();
    const model = modelName(field(body, "model"));
    if (model === undefined) return c.redirect("/settings", 303);
    const typed = {
      model,
      input: field(body, "input"),
      output: field(body, "output"),
    };
    const read = readRates(typed);
    if (typeof read === "string") {
      const refused = { typed, field: read };
      return settingsPage(c, { assistant: { rates: { model, refused } } }, 400);
    }
    saveModelRates(db, model, read.rates);
    const query = new URLSearchParams({ "rates-saved": model });
    return c.redirect(`/settings?${query.toString()}`, 303);
  });

  app.post("/settings/assistant/test", signedIn, async (c) => {
    const access = loadAssistantAccess(db, secretBox);
    if (access?.model === undefined) return c.redirect("/settings", 303);
    let outcome: AssistantOutcome;
    try {
      const kind = await tryModel(
        connect(access),
        access.model,
        AbortSignal.timeout(MODEL_TEST_TIMEOUT_MS),
      );
      outcome = { kind };
    } catch (error) {
      if (!(error instanceof AssistantError)) throw error;
      outcome = { kind: "failed", problem: error };
    }
    return settingsPage(c, { assistant: { outcome } });
  });

  app.post("/settings/assistant/delete", signedIn, (c) => {
    deleteAssistantAccess(db);
    log(c, "assistant_access_deleted");
    return c.redirect("/settings?assistant=deleted", 303);
  });

  // Logging a device out asks for no password: the owner can always log in again.
  app.post("/settings/devices/logout", signedIn, async (c) => {
    const id = field(await c.req.parseBody(), "id");
    const token = getCookie(c, SESSION_COOKIE) ?? "";
    // The current line has no button; a form naming it anyway logs out, as /logout.
    if (id === sessionIdOf(token)) {
      deleteSession(db, token);
      deleteCookie(c, SESSION_COOKIE, { path: "/" });
      return c.redirect("/login", 303);
    }
    const ended = deleteSessionById(db, id);
    if (ended) log(c, "account_device_logged_out");
    return c.redirect(
      `/settings?devices=${ended ? "logged-out" : "gone"}`,
      303,
    );
  });

  app.post("/settings/devices/logout-others", signedIn, (c) => {
    deleteOtherSessions(db, getCookie(c, SESSION_COOKIE) ?? "");
    log(c, "account_other_devices_logged_out");
    return c.redirect("/settings?devices=logged-out-others", 303);
  });

  app.post("/settings/password", signedIn, async (c) => {
    const body = await c.req.parseBody();
    const password = field(body, "password");
    const logoutOthers = field(body, "logout") === "on";
    // The new password is checked first: a typo in it costs no try.
    const problem = passwordProblem(password, field(body, "confirm"));
    if (problem !== undefined) {
      return settingsPage(
        c,
        {
          error: {
            form: "password",
            message: problem.error,
            field: problem.field,
          },
          logoutOthers,
        },
        400,
      );
    }
    const refused = await checkCurrent(c, field(body, "current"), {
      form: "password",
      logoutOthers,
    });
    if (refused !== undefined) return refused;
    const passwordHash = await hashPassword(password, deps.passwordParams);
    db.update(user).set({ passwordHash }).where(eq(user.id, 1)).run();
    log(c, "account_password_changed");
    if (logoutOthers) {
      // Every session ends, then this browser gets a new one.
      deleteAllSessions(db);
      startSession(c);
    }
    return c.redirect(
      `/settings?saved=${logoutOthers ? "password-others" : "password"}`,
      303,
    );
  });

  // A copy of the database without the account, named by the day it was made.
  app.get("/settings/backup", signedIn, (c) => {
    const file = makeBackup(db);
    log(c, "backup_downloaded");
    return c.body(new Uint8Array(file), 200, {
      "Content-Type": "application/vnd.sqlite3",
      "Content-Disposition": `attachment; filename="liftrank-${localIsoDate(now())}.db"`,
      "Cache-Control": "no-store",
    });
  });

  const restoreRefused = (
    c: Context,
    message: string,
    field: SettingsErrorField,
  ) => settingsPage(c, { error: { form: "restore", message, field } }, 400);

  const restoreLimit = bodyLimit({
    maxSize: deps.importMaxBytes ?? IMPORT_MAX_BYTES,
    onError: (c) =>
      restoreRefused(
        c,
        text().settings.backup.tooLarge(
          Math.floor((deps.importMaxBytes ?? IMPORT_MAX_BYTES) / 1024 / 1024),
        ),
        "file",
      ),
  });

  // A missing file is refused before the password is checked, so it costs no try. The
  // file is checked after it: nothing changes when it is refused.
  app.post("/settings/restore", signedIn, restoreLimit, async (c) => {
    const body = await c.req.parseBody();
    const file = body["file"];
    if (!(file instanceof File) || file.size === 0) {
      return restoreRefused(c, text().settings.backup.noFile, "file");
    }
    const refused = await checkCurrent(c, field(body, "current"), {
      form: "restore",
    });
    if (refused !== undefined) return refused;
    try {
      restoreBackup(db, new Uint8Array(await file.arrayBuffer()));
      answers.dropAll();
    } catch (error) {
      if (!(error instanceof RestoreError)) throw error;
      return restoreRefused(
        c,
        text().settings.backup.refused[error.reason],
        "file",
      );
    }
    log(c, "data_restored");
    return c.redirect("/settings?saved=restored", 303);
  });

  // Named "erase", because "reset" is the password reset (`/reset`). A missing choice is
  // refused before the password is checked, so it costs no try.
  app.post("/settings/erase", signedIn, async (c) => {
    const body = await c.req.parseBody();
    const choice = field(body, "choice");
    if (!isEraseChoice(choice)) {
      return settingsPage(
        c,
        {
          error: {
            form: "erase",
            message: text().settings.erase.noChoice,
            field: "choice",
          },
        },
        400,
      );
    }
    const refused = await checkCurrent(c, field(body, "current"), {
      form: "erase",
      eraseChoice: choice,
    });
    if (refused !== undefined) return refused;
    eraseData(db, choice);
    answers.dropAll();
    if (choice !== "everything") {
      log(c, `data_erased choice=${choice}`);
      return c.redirect(`/settings?saved=erased-${choice}`, 303);
    }
    // The account is gone with its sessions, so the site is back at the first visit,
    // with a new code: the startup one may still sit in older logs.
    log(c, "account_erased");
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    write(
      `${now().toISOString()} setup_code ${setupCode.renew()} (valid until the server restarts, enter it on /setup)`,
    );
    return c.redirect("/setup", 303);
  });

  // The theme is a preference of the browser, so it needs no login.
  app.post("/theme", async (c) => {
    const body = await c.req.parseBody();
    const theme = parseTheme(field(body, "theme"));
    if (theme === "system") {
      deleteCookie(c, THEME_COOKIE, { path: "/" });
    } else {
      setCookie(c, THEME_COOKIE, theme, {
        httpOnly: true,
        sameSite: "Lax",
        secure: usesHttps(c),
        path: "/",
        maxAge: 365 * 24 * 60 * 60,
      });
    }
    return c.redirect(backPage(body), 303);
  });

  // The language is a preference of the browser too. "Auto" removes the cookie,
  // so the browser's languages decide again.
  app.post("/language", async (c) => {
    const body = await c.req.parseBody();
    const choice = parseLanguageChoice(field(body, "language"));
    if (choice === "auto") {
      deleteCookie(c, LANGUAGE_COOKIE, { path: "/" });
    } else {
      setCookie(c, LANGUAGE_COOKIE, choice, {
        httpOnly: true,
        sameSite: "Lax",
        secure: usesHttps(c),
        path: "/",
        maxAge: 365 * 24 * 60 * 60,
      });
    }
    return c.redirect(backPage(body), 303);
  });

  app.post("/logout", (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token !== undefined) deleteSession(db, token);
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.redirect("/login", 303);
  });

  app.notFound((c) =>
    page(
      c,
      <MessagePage
        code={404}
        title={text().notFound.title}
        message={text().notFound.message}
      />,
      404,
    ),
  );

  app.onError((error, c) => {
    // Errors raised on purpose, such as the 403 from the cross-site check.
    if (error instanceof HTTPException) return error.getResponse();
    logFault(error);
    return page(
      c,
      <MessagePage
        code={500}
        title={text().error.title}
        message={text().error.message}
      />,
      500,
    );
  });

  return app;
}
