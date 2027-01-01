// Every text shown to the user, in English. Same shape as the French text of
// `strings.ts`, which the type checker enforces.

import {
  WINDOW_DAYS,
  type LoadEntry,
  type MappingStatus,
  type UnrankedReason,
} from "../ranking/index.ts";
import type { UncoveredSessions } from "./bodyweight-notice.ts";
import type { Strings } from "./language.ts";

const minutes = (seconds: number) => {
  const count = Math.max(1, Math.ceil(seconds / 60));
  return count === 1 ? "1 minute" : `${String(count)} minutes`;
};

/** "1 Point", "79 Points": the capital P is part of the vocabulary. */
const points = (count: number) =>
  `${String(count)} ${count === 1 ? "Point" : "Points"}`;

const mappingNames: Record<MappingStatus, string> = {
  exact: "exact",
  close: "close",
  to_verify: "to verify",
  to_confirm: "to confirm",
  none: "none",
};

/** "1 set", "0 sets": English takes the singular for 1 only. */
const plural = (n: number, one: string, many: string) =>
  `${String(n)} ${n === 1 ? one : many}`;

/** "Step 1 / 2", above the title of a form in several steps. */
const step = (current: number, total: number) =>
  `Step ${String(current)} / ${String(total)}`;

/** `YYYY-MM-DD` written `DD/MM/YYYY`, the British order. */
const day = (iso: string) => iso.split("-").reverse().join("/");

/** "a, b and c". */
const list = (items: readonly string[]) =>
  items.length < 2
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1) ?? ""}`;

export const en: Strings = {
  appName: "Liftrank",
  nav: {
    label: "Main navigation",
    ranking: "Ranking",
    history: "Progress",
    sessions: "Sessions",
    records: "Records",
    calculator: "Calculate",
    import: "Data",
    assistant: "Assistant",
    settings: "Settings",
    logout: "Log out",
  },
  showTyped: "Show what is typed",
  theme: {
    label: "Theme",
    system: "Device",
    light: "Light",
    dark: "Dark",
  },
  language: {
    label: "Language",
    auto: "Auto",
    fr: "Français",
    en: "English",
  },
  login: {
    title: "Log in",
    username: "Username",
    password: "Password", // betterleaks:allow
    submit: "Log in",
    invalid: "Wrong username or password.",
    throttled: (seconds: number) =>
      `Too many failed attempts. Try again in ${minutes(seconds)}.`,
    forgot: "Forgot your password?",
  },
  setup: {
    title: "First visit",
    step,
    codeIntro:
      "Enter the setup code shown in the server log to create the only account of this instance.",
    accountIntro:
      "Code accepted. Choose the username and password of the only account of this instance.",
    code: "Setup code",
    codeSubmit: "Continue",
    username: "Username",
    password: "Password", // betterleaks:allow
    confirm: "Confirm the password",
    passwordHint: (min: number) => `At least ${String(min)} characters`,
    submit: "Create the account",
    codeInvalid: "Wrong setup code.",
    usernameRequired: "The username is required.",
    passwordTooShort: (min: number) =>
      `The password must have at least ${String(min)} characters.`,
    passwordTooLong: (max: number) =>
      `The password must not exceed ${String(max)} characters.`,
    mismatch: "The passwords do not match.",
  },
  reset: {
    title: "Forgot password",
    step,
    back: "Back to login",
    requestIntro: (minutes: number) =>
      `A reset code will be shown in the server log. It proves that you run this instance and stays valid for ${String(minutes)} minutes.`,
    requestSubmit: "Show a code",
    codeIntro: (minutes: number) =>
      `Enter the code shown in the server log. It stays valid for ${String(minutes)} minutes after it was created.`,
    code: "Reset code",
    codeSubmit: "Continue",
    passwordIntro:
      "Code accepted. Choose the new password: every logged-in device will be logged out.",
    account: (username: string) => `Account: ${username}`,
    password: "New password", // betterleaks:allow
    confirm: "Confirm the password",
    passwordHint: (min: number) => `At least ${String(min)} characters`,
    submit: "Change the password",
    wrong: (triesLeft: number) =>
      `Wrong code. ${plural(triesLeft, "try", "tries")} left.`,
    expired: "This code has expired. Ask for a new one.",
    cancelled: "Too many tries: this code is cancelled. Ask for a new one.",
    none: "No code in progress. Ask for one.",
  },
  assistant: {
    errors: {
      key_refused:
        "The provider refuses the key: it is wrong, expired, or lacks the rights it needs.",
      no_credit:
        "There is no credit left with the provider, or the spending limit is reached.",
      unknown_model:
        "The provider does not know this model, or the key gives no access to it.",
      too_many_requests:
        "Too many requests in a short time. Try again in a minute.",
      unreachable: "The Liftrank server cannot reach the provider.",
      unreadable: "The provider's answer is incomplete or unreadable.",
      unreadableAddress:
        "The answer received is not the one of an AI provider. The address may lack /v1 at its end.",
      provider_down: "The provider has a problem of its own. Try again later.",
      too_slow:
        "No answer in time. A model installed at home can take a while to start: try again.",
      stopped: "Answer stopped.",
      rejected: (detail: string) =>
        `The provider refuses the request: ${detail}`,
    },
    list: "Conversations",
    show: "Show the list",
    hide: "Hide the list",
    create: "New conversation",
    none: "No conversation yet.",
    delete: "Delete",
    deleteAsk: (title: string) => `Delete “${title}”?`,
    welcome: {
      ask: "Ask a question about your training.",
      does: "The assistant answers questions about your training: it explains your ranks, compares your exercises and sums up your sessions. It can also suggest corrections, which are saved only if you approve them.",
      needs:
        "It needs an API key, a code created on the site of an AI provider, which charges for each use. A model installed at home works too.",
      add: "Add an API key",
    },
    missing: {
      access: "Add an API key to ask a question.",
      key: "The saved API key can no longer be read. Type it again to ask a question.",
      model: "Choose a model to ask a question.",
    },
    openSettings: "Open the settings",
    model: {
      label: "Model",
      change: (model: string) => `Model: ${model}. Change the model`,
      loading: "Loading the models…",
      scope:
        "For the next answers of this conversation. The others keep their model.",
      choose: "Choose",
    },
    usage: {
      context: "Context",
      tokens: (tokens: string) => `${tokens} tokens`,
      of: (tokens: string, limit: string) => `${tokens} tokens of ${limit}`,
      show: (summary: string) => `${summary}. Show the details`,
      hide: (summary: string) => `${summary}. Hide the details`,
      contextHint: "What the AI read and wrote for its last answer",
      billed: "Billed tokens",
      billedHint: "Since the start of the conversation",
      sentReceived: (sent: string, received: string) =>
        `${sent} sent, ${received} received`,
      priceTitle: "Price",
      given: "Given by the provider",
      estimated: "Worked out from your rates",
      mixed: "Given by the provider, or worked out from your rates",
      noRates: (models: string) => `No rates for ${models}`,
      addRates: "Add the rates",
      price: {
        about: (price: string) => `about ${price}`,
        under: (price: string) => `under ${price}`,
        over: (price: string) => `over ${price}`,
      },
    },
    question: "Your question",
    placeholder: "Ask a question about your data",
    send: "Send",
    stop: "Stop the answer",
    refused: {
      empty: "Type a question.",
      long: (max: number) =>
        `Question too long: ${String(max)} characters at most.`,
      busy: "Wait for the end of the current answer, or stop it.",
      gone: "This conversation was deleted. Send the question to start a new one.",
    },
    offline: "The Liftrank server does not answer. Try again in a moment.",
    answer: "Answer from the assistant",
    writing: "The assistant is writing…",
    written: "Answer finished.",
    unanswered: "The question was left without an answer.",
    refresh: "Show the rest",
    cut: {
      length: "Answer cut short: it reached the maximum length.",
      refusal: "The provider interrupted this answer, under its own rules.",
    },
    interrupted: "The answer was interrupted.",
    read: {
      label: (list: string) => `Data read: ${list}.`,
      period: (from: string | undefined, to: string | undefined) =>
        from === undefined
          ? to === undefined
            ? ""
            : ` up to ${day(to)}`
          : to === undefined
            ? ` since ${day(from)}`
            : from === to
              ? ` of ${day(from)}`
              : ` from ${day(from)} to ${day(to)}`,
      ranks: "current ranks",
      exercise: (name: string) => name,
      needs: (name: string) => `rank goals of ${name}`,
      sessions: "sessions",
      session: (date: string) => `session of ${day(date)}`,
      bodyweights: "body weights",
      records: (name: string | undefined) =>
        name === undefined ? "records" : `records of ${name}`,
      counts: (name: string | undefined) =>
        name === undefined ? "totals" : `totals of ${name}`,
      catalog: "list of exercises",
      unknown: "unknown exercise names",
    },
    chart: {
      rank: (name: string | undefined) =>
        name === undefined ? "Overall rank" : `Rank · ${name}`,
      performance: (name: string) => `Performance · ${name}`,
      needs: (name: string) => `What each rank takes · ${name}`,
      gone: "This chart can no longer be shown: its data has changed.",
    },
    card: {
      proposed: "To approve",
      approved: "Approved",
      refused: "Refused",
      outdated: "Out of date",
      approve: "Approve",
      refuse: "Refuse",
      undoRefusal: "Undo the refusal",
      title: {
        marks: "Take sets out of the ranking",
        bodyweight: "Add a body weight",
        exercise_name: "Link a name to an exercise",
      },
      facts: {
        exercise: "Exercise",
        session: "Session",
        sets: "Sets",
        setsOf: (exercise: string, sets: readonly string[]) =>
          `${exercise}: ${sets.join(", ")}`,
        date: "Date",
        weight: "Weight",
        lastWeight: "Last recorded weight",
        weightOn: (kg: string, date: string) => `${kg} kg, on ${date}`,
        name: "Name in your sessions",
        linkTo: "Proposed exercise",
        setCount: "Sets concerned",
      },
      effect: "Effect on your current ranks",
      more: (count: number) =>
        count === 1 ? "Show 1 more rank" : `Show ${String(count)} more ranks`,
      note: {
        marks:
          "Nothing is deleted: the sets stay visible and can be put back at any time.",
        bodyweight: "You can change it later in the settings.",
        exercise_name:
          "Check that it is the same movement: all these sets will count for this exercise.",
      },
      moved:
        "Your data has changed since this card was shown, so nothing was saved. Here is the card up to date.",
      done: {
        marks: (count: number, exercise: string | undefined, date: string) =>
          `${plural(count, "set", "sets")}${exercise === undefined ? "" : ` of ${exercise}`} on ${date} taken out of the ranking.`,
        bodyweight: (date: string, kg: string) =>
          `Weight of ${date} added: ${kg} kg.`,
        exercise_name: (name: string, exercise: string) =>
          `${name} linked to ${exercise}.`,
      },
      unchanged: (title: string) => `${title}: nothing has changed.`,
      impossible: (title: string) =>
        `${title}: this change is no longer possible, because your data has changed. Nothing was saved.`,
    },
    retry: "Try again",
  },
  settings: {
    title: "Settings",
    current: "Current password",
    wrong: (triesLeft: number) =>
      `Wrong password. ${plural(triesLeft, "try", "tries")} left.`,
    sessionEnded:
      "Too many wrong passwords: this session is closed. Log in again.",
    groups: {
      training: "Training",
      display: "Display",
      assistant: "Assistant",
      account: "Account",
      data: "Backup and export",
    },
    edit: "Change",
    cancel: "Cancel",
    username: {
      title: "Username",
      field: "New username",
      submit: "Change the username",
      saved: "Username saved.",
    },
    password: {
      title: "Password", // betterleaks:allow
      field: "New password",
      hint: (min: number) => `At least ${String(min)} characters`,
      confirm: "Confirm the password",
      logoutOthers: "Log out the other devices",
      submit: "Change the password",
      saved: "Password saved.",
      savedOthers: "Password saved. The other devices are logged out.",
    },
    /** The logins of the account, one line per browser. */
    assistant: {
      title: "Access to the AI",
      hint: "The assistant answers your questions about your training with the AI of your choice. It needs an API key: a code created on the provider's site, which bills each use.",
      access: "Provider",
      provider: "Which provider?",
      providers: {
        anthropic: { label: "Anthropic", hint: "The Claude models." },
        openai: { label: "OpenAI", hint: "The GPT models." },
        compatible: {
          label: "Another provider",
          hint: "Mistral, OpenRouter, a model at home with Ollama… It has to be compatible with OpenAI's API.",
        },
      },
      address: "Address",
      addressHint:
        "The one of the provider's API. It often ends with /v1, such as http://192.168.1.20:11434/v1.",
      key: "API key",
      keyHint: "It is saved encrypted and never shown again.",
      keepHint: (end: string | undefined) =>
        `Leave empty to keep the saved key${end === undefined ? "" : ` (…\u2060${end})`}. Changing the provider or the address asks for it again.`,
      noKeyNeeded: "This provider needs no key",
      sent: "Your questions, and the data needed to answer them (sessions, ranks, body weights), are sent to this provider. Never your username, your password or your devices.",
      save: "Save",
      keySaved: (end: string | undefined) =>
        end === undefined ? "key saved" : `key …\u2060${end}`,
      noKey: "no key",
      keyLost: "key to type again",
      keyLostWhy:
        "The saved key can no longer be read: the server's secret file changed or is gone. Type the key again.",
      model: "Model",
      models: "Models of the provider",
      noModel: "No model chosen",
      otherModel: "Another model…",
      modelName: "Name of the model",
      modelNameHint: "Written as the provider writes it.",
      noList: "The list of models could not be read.",
      emptyList: "The provider offers no model for now.",
      modelScope:
        "For new conversations. Those already started keep their model, which you can change beside the question field.",
      saveModel: "Save",
      loading: "Loading…",
      test: "Test",
      testing: "Testing…",
      rates: {
        title: "Rates",
        hint: "To estimate the price of the conversations when the provider does not give it.",
        none: "No rates",
        given: "Price given by the provider",
        value: (sent: string, received: string) =>
          `${sent} sent · ${received} received, per million tokens`,
        formHint:
          "Price in dollars of a million tokens, on the provider's pricing page. A token is a piece of a word.",
        clearHint: "Empty both fields to remove the rates.",
        sent: "Tokens sent",
        received: "Tokens received",
        save: "Save",
        saved: "Rates saved.",
        removed: "Rates removed.",
        invalid: "Type a number from 0 to 10,000 in each field.",
      },
      delete: "Delete the key",
      problems: {
        provider: "Choose a provider.",
        address:
          "Invalid address: it starts with http:// or https://, without a password or a “?”.",
        keyMissing: "Type the API key.",
        keyInvalid: "Invalid key: it holds no space and no accented letter.",
        model: "Give the name of a model.",
      },
      outcomes: {
        saved: "Access saved.",
        deleted: "Key deleted. The conversations can still be read.",
        model: (model: string) => `Model chosen: ${model}.`,
        works: (model: string) => `${model} answers, and can read your data.`,
        noTools: (model: string) =>
          `${model} answers, but cannot read your data. Choose another model.`,
      },
    },
    devices: {
      title: "Logged-in devices",
      current: "This device",
      unknownBrowser: "Unknown browser",
      unknownSystem: "unknown system",
      unrecorded: "Browser not recorded",
      raw: "Sent by the browser",
      dates: (created: string, expires: string) =>
        `Logged in on ${created} · expires on ${expires}`,
      seen: (minutes: number) => {
        if (minutes < 1) return "active just now";
        if (minutes < 60) return `active ${String(minutes)} min ago`;
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `active ${String(hours)} h ago`;
        return `active ${plural(Math.floor(hours / 24), "day", "days")} ago`;
      },
      notSeen: "no activity since the update",
      logout: "Log out",
      logoutOthers: "Log out the other devices",
      none: "No other device logged in.",
      loggedOut: "Device logged out.",
      loggedOutOthers: "The other devices are logged out.",
      gone: "That device was already logged out.",
    },
    /** The weights the ranking reads, each from its date to the next one. */
    bodyweight: {
      title: "Body weight",
      date: "Date",
      weight: "Weight (kg)",
      add: "Add",
      save: "Save",
      delete: "Delete",
      list: "Saved weights",
      /** Name of a row's weight field, read by screen readers. */
      rowWeight: (date: string) => `Weight on ${day(date)} (kg)`,
      empty: "No weight saved.",
      fill: "Add a weight on this date",
      undated: (kg: string) =>
        `A weight without a date (${kg} kg) does not count: give it a date.`,
      undatedSubmit: "Date this weight",
      added: (date: string, kg: string) =>
        `Weight on ${day(date)} added: ${kg} kg.`,
      edited: (date: string, kg: string) =>
        `Weight on ${day(date)} saved: ${kg} kg.`,
      deleted: (date: string, kg: string) =>
        `Weight on ${day(date)} deleted (${kg} kg).`,
      dated: (date: string, kg: string) =>
        `Undated weight dated ${day(date)}: ${kg} kg.`,
      taken: (date: string, kg: string) =>
        `A weight already exists on ${day(date)} (${kg} kg): change it in the list.`,
      missing: (date: string) => `No weight saved on ${day(date)}.`,
      noUndated: "No undated weight to date.",
      dateInvalid: "Invalid date.",
      dateFuture: "The date cannot be in the future.",
      weightInvalid:
        "The weight must be between 1 and 500 kg, to the nearest tenth.",
    },
    /** The card that leads to the export page. */
    export: {
      title: "Export my performances",
      hint: "A document to save as PDF: your sessions, records and performances, without any rank.",
      open: "Prepare an export",
    },
    /** The card that erases data, each choice holding the one before it. */
    backup: {
      title: "Backup",
      hint: "A copy of all your data, except the account and the API key, in a file to keep somewhere safe.",
      download: "Download a backup",
      restoreTitle: "Restore a backup",
      restoreWarning:
        "Your current data will be erased. Download a backup first.",
      restoreHint:
        "It is replaced with the file's. The account and the signed-in devices stay.",
      file: "Backup file",
      submit: "Restore",
      busy: "Restoring…",
      noFile: "Choose a backup file.",
      tooLarge: (mb: number) => `File too large: ${String(mb)} MB at most.`,
      refused: {
        "not-liftrank": "This file is not a Liftrank backup.",
        damaged: "Damaged file. Nothing changed.",
        newer: "Backup made by a newer version: update Liftrank.",
        rules: "Backup refused: some data breaks the rules. Nothing changed.",
      },
      restored: "Backup restored.",
    },
    erase: {
      title: "Danger zone",
      hint: "What is erased does not come back.",
      legend: "What should be erased?",
      choices: {
        workouts: {
          label: "Erase the sessions",
          hint: "The imported sessions, what is taken out of the ranking and the conversations with the assistant. The scale, the exercises and the body weights stay.",
        },
        bodyweights: {
          label: "Erase the sessions and the body weights",
          hint: "The sessions, what is taken out of the ranking, the conversations with the assistant and every body weight.",
        },
        data: {
          label: "Erase all the data",
          hint: "Everything but the account and the API key: the reference files will need importing again.",
        },
        everything: {
          label: "Erase everything, account included",
          hint: "The site goes back to the first visit. A new code shows in the server logs.",
        },
      },
      submit: "Erase",
      noChoice: "Choose what to erase.",
      erased: {
        workouts: "Sessions erased.",
        bodyweights: "Sessions and body weights erased.",
        data: "All the data is erased. The account stays.",
      },
    },
  },
  /** The export page and the document it prepares, which never shows a rank. */
  export: {
    title: "Export my performances",
    eyebrow: "Settings",
    back: "Back to settings",
    parts: {
      legend: "Content",
      bests: "Best performances",
      evolution: "Performance over time",
      sessions: "Sessions",
      records: "Records",
      bodyweight: "Body weight",
    },
    /** Under "Sessions", when some sets are taken out of the ranking. */
    removed: "Include the sets taken out of the ranking",
    /** Under "Performance over time". */
    charts: "Charts",
    tables: "Tables",
    period: {
      legend: "Period",
      "1m": "1 month",
      "3m": "3 months",
      "1y": "1 year",
      all: "All",
      custom: "Custom",
      from: "From",
      to: "To",
    },
    exercises: {
      legend: "Exercises",
      hint: "Untick a muscle to leave out all its exercises, or open it to pick some.",
      /** The group of exercises the catalog does not know. */
      other: "Other exercises",
      count: (n: number) => plural(n, "exercise", "exercises"),
    },
    name: {
      label: "Name shown",
      hint: "Optional: left empty, the document carries no name.",
    },
    submit: "Prepare the document",
    /** The printable page: the document, and above it what only the screen shows. */
    doc: {
      title: "Performances",
      /** With the name typed on the export page. */
      titleWith: (name: string) => `Performances · ${name}`,
      edit: "Change the choices",
      print: "Print / PDF",
      printHint: "In the print window, choose “Save as PDF”.",
      all: "All sessions",
      between: (from: string, to: string) => `From ${from} to ${to}`,
      since: (from: string) => `Since ${from}`,
      until: (to: string) => `Until ${to}`,
      noParts: "No part ticked: change the choices to tick one.",
      empty: "Nothing in this period.",
      /** In place of a chart, for an exercise done once in the period. */
      single: (date: string) => `A single session in this period, on ${date}.`,
      exercise: "Exercise",
      best: "Best performance",
      date: "Date",
      performance: "Performance",
      record: "Record",
      previous: "Before",
      /** The best before a record: "75 kg (estimated 1RM) on 03/11/2026". */
      previousValue: (value: string, date: string) => `${value} on ${date}`,
      weight: "Weight",
      kg: (kg: string) => `${kg} kg`,
    },
  },
  home: {
    title: "Ranking",
    // An empty state: a sentence, then a button to the Data page.
    noReference: {
      text: "The reference data (exercises, strength standards and rank scale) is not loaded yet.",
      action: "Load the reference data",
    },
    noSets: {
      text: "No session imported yet.",
      action: "Import sessions",
    },
    overallEyebrow: "Overall rank",
    /** Follows the points of the rank, as in "79 / 100 Points". */
    outOf: " / 100 Points",
    topRank: "Top rank",
    points,
    pointsUnit: "Points",
    progress: (count: number) => `${String(count)} Points out of 100`,
    /** "21 Points to Silver 2", with the points emphasised. */
    toNext: (missing: number, next: string) => ({
      points: points(missing),
      rest: ` to ${next}`,
    }),
    you: "You",
    allRanks: (total: number) => `See the ${String(total)} ranks`,
    strongest: "Strongest",
    weakest: "Needs work",
    /** "Platinum 1 · 30 pts", or the rank alone at the top of the scale. */
    sideRank: (rank: string, points?: number) =>
      points === undefined ? rank : `${rank} · ${String(points)} pts`,
    unlocked: (reached: number, total: number) =>
      `${String(reached)} / ${String(total)} unlocked`,
    review: "To check",
    noRanked: "No exercise is ranked yet.",
    asOf: (date: string, days: number) =>
      `As of ${date} · last ${String(days)} days`,
    overall: "Overall",
    muscles: "Muscles",
    exerciseCount: (count: number) =>
      count === 1 ? "1 exercise" : `${String(count)} exercises`,
    rank: (name: string, count: number) => `${name} - ${points(count)}`,
    units: { "1rm": "kg", reps: "reps" },
    /** 112 seconds read "1 min 52 s". */
    duration: (seconds: number) => {
      const total = Math.round(seconds);
      const min = Math.floor(total / 60);
      const sec = total % 60;
      if (min === 0) return `${String(sec)} s`;
      return sec === 0
        ? `${String(min)} min`
        : `${String(min)} min ${String(sec)} s`;
    },
    unranked: (count: number) => `Unranked (${String(count)})`,
    /** The exercise search; the script fills `{n}` in the count. */
    search: {
      label: "Search for an exercise",
      placeholder: "Search for an exercise…",
      clear: "Clear the search",
      one: "1 exercise",
      many: "{n} exercises",
      none: "No exercise found",
    },
    /** In a muscle card, for an exercise with no set in the window. */
    unrankedRow: "Unranked",
    outOfWindow: (days: number, date: string) =>
      `No set for ${String(days)} days · last one on ${date}`,
    /** The same, in the list of unranked exercises. */
    outOfWindowReason: (days: number, date: string) =>
      `no set for ${String(days)} days (last one on ${date})`,
    unknown: (count: number) => `Unknown exercises (${String(count)})`,
    // The link to the exercise names screen sits between the two parts.
    unknownHint: {
      before:
        "These exercises are linked to no known exercise, so they are not ranked. To rank them, link them in ",
      link: "Exercise names",
      after: ", on the Data page.",
    },
    reason: (reason: UnrankedReason, incomplete = false): string => {
      switch (reason.code) {
        case "duration_missing":
          return "duration missing";
        case "reps_missing":
          return "reps missing";
        case "load_missing":
          return "load missing";
        case "load_not_comparable":
          return reason.comment === null
            ? "load not comparable"
            : `load not comparable (${reason.comment})`;
        case "unknown_empty_weight":
          return `unknown empty weight for ${reason.equipment}`;
        case "added_load_unsupported":
          return "added load cannot be converted on this instance";
        case "bodyweight_unknown_on_set_date":
          return "no body weight known on that day";
        case "bodyweight_unknown_on_rank_date":
          return "no body weight known on this date";
        case "mapping_uncertain":
          return `match with the standard: ${mappingNames[reason.mapping]}`;
        case "no_standard":
          return incomplete ? "incomplete standard" : "no strength standard";
      }
    },
  },
  history: {
    title: "Rank progress",
    /** Under the charts, when the current ranks use a weight entered since. */
    weightGap: (
      chartKg: string,
      chartDate: string,
      latestKg: string,
      latestDate: string,
    ) =>
      `The chart ranks each session with that day's weight (${chartKg} kg on ${chartDate}). The current ranks use the latest weight, ${latestKg} kg on ${latestDate}.`,
    chartLabel: (name: string, count: number, from: string, to: string) =>
      `${name}: ${from}, then ${to} after ${String(count)} session${count === 1 ? "" : "s"}.`,
    singleLabel: (name: string, rank: string) =>
      `${name}: ${rank}, a single session.`,
    /** Points mark on the axis of a chart showing a single rank. */
    mark: (n: number) => `${String(n)} pts`,
    since: (date: string) => `Since ${date}`,
    sinceSession: (date: string) => `Since the session of ${date}`,
    /** "+20 Points", "−5 Points" or "Stable". */
    change: (n: number) =>
      n === 0 ? "Stable" : `${n > 0 ? "+" : "−"}${points(Math.abs(n))}`,
    single: (date: string) =>
      `A single session so far, on ${date}. The line will appear after the next one.`,
    /** A muscle's exercises under its chart: the change at the exercise's last session. */
    trend: {
      /** "+32 pts", "−5 pts" or "=". */
      change: (n: number) =>
        n === 0 ? "=" : `${n > 0 ? "+" : "−"}${String(Math.abs(n))} pts`,
      sessions: (after: string, before: string) =>
        `Session of ${after} vs ${before}`,
      single: "Only one session",
    },
    /** The "Compare" part: every muscle on one chart, or one muscle and its exercises. */
    compare: {
      pane: "Compare",
      /** Rank and points in the chart box: "Silver 2 · 23 pts". */
      score: "{rank} · {points} pts",
      chartAll: "Every muscle and the overall rank",
      chartMuscle: (muscle: string) => `${muscle} and its exercises`,
      /** "+389 pts since 03/11": the change at the exercise's last session. */
      since: (change: string, date: string) => `${change} since ${date}`,
      /** Above the rows of a muscle's exercises, by the device's main input. */
      hint: {
        mouse:
          "Point at an exercise to see it on the chart, click to open its page",
        touch:
          "Tap an exercise to see it on the chart, then again to open its page",
      },
      /** Last line of the chart box, by the input in use. */
      open: {
        exercise: {
          mouse: "Click to open the exercise",
          touch: "Tap again to open the exercise",
          key: "Enter to open the exercise",
        },
        muscle: {
          mouse: "Click to show its exercises",
          touch: "Tap again to show its exercises",
          key: "Enter to show its exercises",
        },
      },
    },
    /** The "Ahead" part: the rank if the next session comes later. */
    future: {
      show: "Show",
      history: "History",
      future: "Ahead",
      eyebrow: "If the next session breaks no record",
      legend: `Solid line: the last ${String(WINDOW_DAYS)} days. Dotted line: your overall rank depending on the date of your next session.`,
      /** First line of the session box on a dashed step. */
      tipDate: (date: string) => `Next session on ${date}`,
      tipNone: "If it breaks no record",
      listTitle: "If your next session is…",
      listHint: "Overall rank if it breaks no record, and what moves it.",
      /** Dates written short: "29 Nov". */
      before: (date: string) => `before ${date}`,
      on: (date: string) => `on ${date}`,
      span: (from: string, to: string) => `from ${from} to ${to}`,
      from: (date: string) => `from ${date} on`,
      unranked: "Unranked",
    },
    /** Text of the session box, filled in the browser: `{n}`, `{rank}`… are holes. */
    tip: {
      sets: ["{n} set", "{n} sets"],
      exercises: ["{n} exercise", "{n} exercises"],
      score: "{rank} · {points}",
      exercise: "{name} · {sets}",
      gain: "+{n} pts",
      loss: "−{n} pts",
      same: "Stable",
      rankUp: "Rank up · +{n} pts",
      rankDown: "Rank down · −{n} pts",
      first: "First session",
      none: "No exercise for this muscle",
      more: ["+ {n} other", "+ {n} others"],
      withShare: "{line} · {share}",
      fresh: "new",
      causes: {
        left: `left the ${String(WINDOW_DAYS)} days`,
        worse: `best set left the ${String(WINDOW_DAYS)} days`,
        weight: "new body weight",
        better: "better set",
      },
      open: {
        mouse: "Click to open the session",
        touch: "Tap again to open the session",
        key: "Enter to open the session",
      },
    },
  },
  sessions: {
    title: "Sessions",
    previous: "Previous month",
    next: "Next month",
    empty: "No session this month.",
    /** Column heads of the calendar, Monday first: letter and full name. */
    weekdays: [
      ["M", "Monday"],
      ["T", "Tuesday"],
      ["W", "Wednesday"],
      ["T", "Thursday"],
      ["F", "Friday"],
      ["S", "Saturday"],
      ["S", "Sunday"],
    ],
    /** "2 sessions · 10:12 and 18:30", for a day with several workouts. */
    workouts: (count: number, times: readonly string[]) =>
      times.length === 0
        ? `${String(count)} sessions`
        : `${String(count)} sessions · ${list(times)}`,
    records: (count: number) => plural(count, "record", "records"),
    exercises: (count: number) => plural(count, "exercise", "exercises"),
    sets: (count: number) => plural(count, "set", "sets"),
    /** The overall change since the previous session, worded as in the chart box. */
    change: (points: number | undefined, move: "up" | "down" | "same") => {
      if (points === undefined) return "First session";
      const text = `${points < 0 ? "−" : "+"}${String(Math.abs(points))} pts`;
      if (move === "up") return `Rank up · ${text}`;
      if (move === "down") return `Rank down · ${text}`;
      return points === 0 ? "Stable" : text;
    },
    /** The change written in a calendar day: "+12", "−5", "0". */
    dayChange: (points: number) =>
      points === 0
        ? "0"
        : `${points < 0 ? "−" : "+"}${String(Math.abs(points))}`,
    /** Whether the day still counts toward the current ranks (`DayKeep`). */
    keep: {
      /** `deadline` written short: "18 Dec". */
      until: (deadline: string) => `Come back before ${deadline} to keep it`,
      next: "Counts until your next session",
      out: "No longer counts",
    },
    /** In a calendar day without an overall rank. */
    noRank: "–",
    unranked: "Unranked",
    /** Under an exercise of a day page that no mapping links to a known exercise. */
    unknownExercise: "Unranked · unknown exercise",
    /** After an exercise's points on a day page: what they count for. */
    shareOverall: "overall",
    shareMuscle: "muscle",
    /** Read aloud for a calendar day with a session. */
    dayLabel: (rank: string | undefined, change: string) =>
      rank === undefined ? `session, unranked` : `session, ${rank}, ${change}`,
    back: "Back to sessions",
    muscles: "Muscles",
    exercisesTitle: "Exercises",
    others: "Other changes",
    /** Heading of each workout, on a day with several. */
    workout: (time: string | undefined) =>
      time === undefined ? "Session without a time" : `Session at ${time}`,
    record: (value: string, previous: string) =>
      `Record: ${value} (before ${previous})`,
    /** Taking sets and workouts out of the ranking, or putting them back. */
    edit: {
      start: "Edit the ranking",
      hint: "Untick a set or a session to take it out of the ranking, tick it to put it back. Nothing is deleted.",
      workout: "Count this session",
      set: "Count this set",
      cancel: "Cancel",
      save: "Save",
    },
  },
  records: {
    title: "Records",
    intro:
      "A record beats the best performance of every earlier session of the same exercise. The rank “before” is the one of the previous session.",
    none: "No record yet: it takes a session that beats an earlier session of the same exercise.",
    latestNone: (date: string) => `No record at the last session, on ${date}.`,
    latest: (shown: number) =>
      `The ${String(shown)} latest sessions with a record.`,
    before: (value: string, date: string) => `before: ${value} on ${date}`,
    groupBy: "Group by",
    bySession: "Session",
    byMuscle: "Muscle",
    latestTitle: "Latest session with a record",
    previous: "Earlier records",
    count: (n: number) => `${String(n)} record${n === 1 ? "" : "s"}`,
    newRank: "New rank",
    noRank: "No rank",
    /** Read by screen readers in place of the arrow. */
    rankBefore: "Rank before:",
    rankAfter: ", after:",
  },
  exercise: {
    /** The arrow back to the previous page, or to the ranking without one. */
    back: "Back",
    current: "Current rank",
    unranked: "Unranked",
    stronger: (percent: number) => `Stronger than ~${String(percent)}%`,
    best: "Best performance",
    on: (date: string) => `on ${date}`,
    /** Follows a load, which is an estimated one-repetition maximum. */
    estimated: "(estimated 1RM)",
    notInWindow: (days: number) =>
      `No set in the last ${String(days)} days, so no rank for now.`,
    /** Under it: the rank at the exercise's last session, as its chart gives it. */
    lastRank: (date: string, rank: string) =>
      `Last rank, as of ${date}: ${rank}`,
    sessions: "Sessions",
    /** Heading of the chart of the performance each rank needs. */
    needed: "What each rank takes",
    /** Beside the current performance on that chart: "Bronze 3 · 4", the rank alone at the top. */
    neededRank: (rank: string, points?: number) =>
      points === undefined ? rank : `${rank} · ${String(points)}`,
    /** Under that chart: "Next rank: Silver 1 at 12.3 kg". */
    nextRank: (rank: string, value: string) => `Next rank: ${rank} at ${value}`,
    /** In the box of a column of that chart. */
    neededFrom: (value: string) => `From ${value}`,
    reached: "Reached",
    toGo: (value: string) => `+${value}`,
    /** Name of that chart, read by screen readers. */
    neededLabel: (name: string, first: string, top: string, value: string) =>
      `${name}: performance each rank takes, from ${first} to ${top}${value === "" ? "" : ` (${value})`}`,
    /** The two links above the charts of a ranked exercise. */
    chartSwitch: {
      label: "Chart",
      rank: "Rank",
      performance: "Performance",
    },
    /** Read by screen readers after the set that gives the session its rank. */
    bestSet: "(best set)",
    /** The box shown over a set: the rank it gives alone, then its estimated maximum. */
    setBox: {
      eyebrow: "Rank of this set",
      estimate: {
        "1rm": (kg: string) => `Estimated 1RM: ${kg} kg`,
        reps: (reps: string) => `Estimated max: ${reps} reps`,
      },
      /** Last line of the box, when the set opens the calculator: one per input. */
      open: {
        mouse: "Click to open the calculator",
        touch: "Tap again to open the calculator",
        key: "Enter to open the calculator",
      },
    },
    latest: (shown: number) => `The ${String(shown)} most recent.`,
    noSessions: "No set saved for this exercise.",
    editHint:
      "Untick a set to take it out of the ranking, tick it to put it back. Nothing is deleted.",
    calculate: "Calculate for this exercise",
    reps: (n: number) => (n === 1 ? "1 rep" : `${String(n)} reps`),
    rir: (n: string) => `RIR ${n}`,
    emptySet: "Set without values",
    /** Beside a load the ranking counts differently, such as plates plus the bar. */
    entered: (load: string) => `(${load} kg entered)`,
    /** Name of the performance chart, read by screen readers. */
    performanceLabel: (
      name: string,
      count: number,
      first: string,
      last: string,
    ) => `${name}: ${String(count)} sessions, from ${first} to ${last}`,
    /** Change since the previous session in the box of the performance chart. */
    gain: (value: string) => `+${value}`,
    loss: (value: string) => `−${value}`,
  },
  /** Sets, workouts, exercises and muscles taken out of the ranking, or put back. */
  marks: {
    unranked: "Unranked",
    /** A workout taken out. */
    unrankedWorkout: "Unranked",
    /** What a thing taken out would be worth: "Silver 1 · 40 pts if counted". */
    ifCounted: (rank: string, points?: number) =>
      `${points === undefined ? rank : `${rank} · ${String(points)} pts`} if counted`,
    /** The same, after "Unranked" on one line. */
    unrankedIfCounted: (rank: string, points?: number) =>
      `Unranked · ${points === undefined ? rank : `${rank} · ${String(points)} pts`} if counted`,
    /** The reason in the list of unranked exercises. */
    removed: "taken out of the ranking",
    /** Beside a set. */
    setOut: "Taken out by hand",
    setBack: "Put back by hand",
    setByWorkout: (time: string | undefined) =>
      time === undefined
        ? "Taken out with the session"
        : `Taken out with the session at ${time}`,
    setByExercise: "Taken out with the exercise",
    setByMuscle: (muscle: string) => `Taken out with the muscle ${muscle}`,
    /** Beside an exercise. */
    exerciseOut: "Taken out by hand",
    exerciseBack: "Put back by hand",
    exerciseByMuscle: (muscle: string) => `Taken out with the muscle ${muscle}`,
    exerciseBySets: "Sets taken out",
    /** Beside a muscle. */
    muscleOut: "Taken out by hand",
    muscleByExercises: "Exercises taken out",
    /** Beside a workout taken out. */
    workoutOut: "Taken out of the ranking",
    /** The card of the settings with one switch per muscle. */
    settings: {
      title: "Ranking",
      hint: "Taking a muscle out takes it out of the ranking with all its exercises, without deleting anything. Sets and exercises are taken out from their own page.",
      counted: "Counted",
      out: "Out",
      /** Read by screen readers on the switch. */
      label: (muscle: string) => `Count the muscle ${muscle}`,
    },
    /** The button of an exercise page. */
    takeOut: "Take out of the ranking",
    putBack: "Put back in the ranking",
    /** The confirmation shown before a change of marks is saved. */
    preview: {
      title: "Confirm the change",
      asked: "What you change",
      workout: (date: string, time: string | undefined, back: boolean) =>
        `Session of ${date}${time === undefined ? "" : ` at ${time}`}: ${back ? "put back in the ranking" : "taken out of the ranking"}`,
      exercise: (name: string, effect: "out" | "back" | "withMuscle") =>
        `Exercise ${name}: ${effect === "out" ? "taken out of the ranking" : effect === "back" ? "put back in the ranking" : "taken out with its muscle"}`,
      muscle: (name: string, back: boolean) =>
        `Muscle ${name}: ${back ? "put back in the ranking" : "taken out of the ranking"}, with all its exercises`,
      set: (
        exercise: string,
        date: string,
        text: string,
        effect: "out" | "back",
      ) =>
        `${exercise}, set ${text} of ${date}: ${effect === "out" ? "taken out of the ranking" : "put back in the ranking"}`,
      out: "Sets that will no longer count",
      back: "Sets that will count again",
      group: (exercise: string, count: number, dates: readonly string[]) =>
        `${exercise}: ${plural(count, "set", "sets")} (${dates.length > 3 ? `${dates.slice(0, 3).join(", ")} and ${plural(dates.length - 3, "other date", "other dates")}` : dates.join(", ")})`,
      noSet:
        "No set changes state: what they followed already gives this result.",
      why: "A set taken out no longer counts for any rank, as if it had never been saved. It stays visible, greyed out, and can be put back at any time.",
      cleared: (count: number) =>
        `${plural(count, "item", "items")} put back by hand below will follow this change again: taking out or putting back a session, an exercise or a muscle cancels what had been put back by hand inside it. What had been taken out by hand stays out.`,
      current: "Current ranks",
      currentSame: "The current ranks do not change.",
      onlyOld: (days: number) =>
        `The sets concerned are more than ${String(days)} days old: only the last ${String(days)} days count for the current ranks. Only the history changes.`,
      othersSame: "The other current ranks do not change.",
      history: "History of the overall rank",
      historySame: "The history does not change.",
      historyWhy: (days: number) =>
        `The rank of each date is computed from the sets of the ${String(days)} days before it, so one set can change several dates.`,
      historyMore: (count: number) =>
        `And ${plural(count, "other date", "other dates")}.`,
      noPoint: "no point on that day",
      overall: "Overall rank",
      nothing: "Nothing changes: everything is already in this state.",
      confirm: "Confirm",
      cancel: "Cancel",
    },
  },
  calculator: {
    title: "Calculate a rank",
    intro:
      "The rank a set would give today, with the same calculations as the ranking.",
    exercise: "Exercise",
    mode: "Input",
    modes: { sets: "Load × reps", e1rm: "e1RM" },
    labels: {
      load: "Load (kg)",
      added: "Added weight (kg)",
      reps: "Reps",
      effort: "Effort",
      e1rm: "e1RM (kg)",
      duration: "Duration (seconds)",
      bodyweight: "Body weight (kg)",
    },
    unit: "Effort unit",
    units: { rir: "RIR", rpe: "RPE" },
    /** Names of the − and + buttons beside each field, read by screen readers. */
    stepDown: {
      load: "Decrease the load",
      added: "Decrease the added weight",
      reps: "Decrease the reps",
      effort: "Decrease the effort",
      e1rm: "Decrease the e1RM",
      duration: "Decrease the duration",
      bodyweight: "Decrease the body weight",
    },
    stepUp: {
      load: "Increase the load",
      added: "Increase the added weight",
      reps: "Increase the reps",
      effort: "Increase the effort",
      e1rm: "Increase the e1RM",
      duration: "Increase the duration",
      bodyweight: "Increase the body weight",
    },
    hints: {
      added: (kg: string, equipment: string) =>
        `${kg} kg of ${equipment} are added to the load.`,
      noAdded: "Empty or 0: no added weight.",
      rir: "Reps in reserve, from 0 to 10. Empty: to failure (RIR 0).",
      rpe: "From 0 to 10, RPE = 10 − RIR. Empty: to failure (RPE 10).",
      e1rm: "Comparable total load, computed by the site from a set: not a tested max.",
      bodyweight: (kg: string) => `The one in the profile: ${kg} kg.`,
      noBodyweight: "No weight saved in the settings.",
    },
    submit: "Calculate",
    errorTitle: "Check these fields:",
    errors: {
      required: (field: string) => `${field}: required.`,
      number: (field: string) => `${field}: a number, such as 82.5.`,
      range: (field: string, min: string, max: string) =>
        `${field}: between ${min} and ${max}.`,
      whole: (field: string) => `${field}: a whole number.`,
      half: (field: string) => `${field}: in steps of 0.5.`,
    },
    /** Under a field whose out-of-range value was set back to a limit. */
    clamped: (value: string, bound: "min" | "max") =>
      `Set back to ${value}, the ${bound === "max" ? "maximum" : "minimum"}.`,
    /** Under the effort field, when the typed effort ranks as the cap (RIR 4, RPE 6). */
    capped: {
      rir: (cap: string) =>
        `Counts as RIR ${cap}: above it, the ranking makes no difference.`,
      rpe: (cap: string) =>
        `Counts as RPE ${cap}: below it, the ranking makes no difference.`,
    },
    eyebrow: "Rank of this set",
    next: (rank: string, at: string, missing: string) => ({
      label: "Next tier: ",
      rank,
      rest: ` at ${at} (+${missing})`,
    }),
    best: (date: string) => `Your best set of ${date}.`,
    restore: (date: string) => `Back to your best set of ${date}`,
    bestConverted: (date: string, logged: string, today: string) =>
      `Your best set of ${date}: ${logged} kg entered then, which is ${today} kg under today's load rule.`,
    bodyweightChanged: (kg: string) =>
      `Different from the profile: the site's ranking uses ${kg} kg.`,
    tiers: "Tiers of this exercise",
    /** Spoken name of a row of the tiers, which puts its value in the form. */
    tryTier: (rank: string, value: string) => `Try ${rank}: ${value}`,
    /** Last line of the box of a chart column that fills the field: one per input. */
    pressTier: {
      mouse: "Click to try this tier",
      touch: "Tap again to try this tier",
      key: "Enter to try this tier",
    },
    notes: {
      title: "How it is calculated",
      epley:
        "Estimated 1RM = load × (1 + (reps + RIR) / 30), the Epley formula. Empty RIR: 0, to failure.",
      comparison:
        "It is for comparing, not for knowing your true max: beyond about 10 reps, it overestimates more and more.",
      reps: "Estimated max = reps + RIR. Empty RIR: 0, to failure.",
      rirCap: (max: number) =>
        `A RIR above ${String(max)} counts as ${String(max)}.`,
      added:
        "With added weight: the Epley formula is applied to the body weight plus the added weight, then brought back to reps at body weight.",
      time: "Seconds held until the position breaks. A fixed duration counts as a minimum.",
      percentile:
        "Stronger than ~X%: estimated share of lifters this performance beats, from the thresholds loaded on this site.",
    },
    tiersFor: {
      sets: (reps: number, effort: string) =>
        `Minimum load for ${plural(reps, "rep", "reps")} at ${effort}, rounded up to the next 0.5 kg.`,
      e1rm: "Minimum e1RM, rounded up to the next 0.5 kg.",
      reps: (effort: string, added: string | undefined) =>
        added === undefined
          ? `Minimum reps at ${effort}.`
          : `Minimum reps with ${added} kg of added weight, at ${effort}.`,
      time: "Minimum duration.",
    },
    unreachable: "Out of reach",
    noExercises:
      "No exercise can be ranked: the instance's strength standards are missing.",
  },
  import: {
    title: "Data",
    workouts: {
      title: "Sessions",
      help: "A Hevy CSV export, or a CSV file in the Liftrank format, one row per set. A new file can overlap the previous one: only new or changed sets change.",
      file: "CSV file (Hevy or Liftrank)",
      drop: "Drop a CSV file here",
      dropHint: "A Hevy export or a Liftrank file",
      choose: "Choose a file",
      takeOut: (file: string) => `Take ${file} out of the upload`,
      submit: "Import the sessions",
    },
    reference: {
      title: "Reference data",
      help: "Each file holds one part of the reference data. Send one or several: each one replaces only its own part, the others stay as they are.",
      files: "CSV and JSON files",
      drop: "Drop files here",
      dropHint: "From any folder, in as many picks as needed",
      choose: "Choose files",
      submit: "Load the files",
      submitOne: "Load 1 file",
      submitMany: "Load {n} files",
      required: "Required",
      optional: "Optional",
      picked: "New",
      waiting: "Waiting to be sent",
      takeOut: (file: string) => `Take ${file} out of the upload`,
      notLoaded: "Not loaded",
      missing: "Not loaded: the ranking needs it",
      updated: "Updated",
      refused: "Refused",
      refusedKept: "Refused, the saved one stays.",
      refusedNone: "Refused.",
      unknownPicked: "{names}: not a reference file name, left out.",
      dismiss: "Close",
      remove: "Remove",
      settings: "Settings",
      download: "Download",
      profileNote: "Adds to the weights of the Settings page",
      pairNote: (other: string) => `Goes with ${other}`,
      parts: {
        exercises: {
          title: "Exercises",
          count: (n: number) => plural(n, "exercise", "exercises"),
        },
        exerciseNames: {
          title: "Exercise names",
          count: (n: number) => plural(n, "name", "names"),
        },
        loadRules: {
          title: "Load rules",
          count: (n: number) => plural(n, "rule", "rules"),
        },
        emptyWeights: {
          title: "Empty weights",
          count: (n: number) =>
            plural(n, "piece of equipment", "pieces of equipment"),
        },
        standards: {
          title: "Strength standards",
          count: (n: number) => plural(n, "standard", "standards"),
        },
        percentileAnchors: {
          title: "Level percentiles",
          count: (n: number) => plural(n, "value", "values"),
        },
        scale: {
          title: "Rank scale",
          count: (n: number) => plural(n, "rank", "ranks"),
        },
        profile: { title: "Body weights" },
      },
      summary: (loaded: number, refused: number) =>
        refused === 0
          ? `${plural(loaded, "file loaded", "files loaded")}.`
          : `${plural(loaded, "file loaded", "files loaded")}, ${String(refused)} refused. Nothing else changed.`,
      weightsDetail: (added: number, replaced: number) =>
        `${plural(added, "weight added", "weights added")}, ${String(replaced)} replaced`,
      fileLoaded: (file: string, detail: string) => `${file}: ${detail}`,
      /** Beside a file whose conflict took one side whole, after "Apply". */
      editAfter: (file: string) => `Edit ${file}`,
      fileRefused: (file: string, kept: boolean) =>
        `${file}: refused${kept ? ", the saved one stays" : ""}.`,
      confirmPair:
        "thresholds.csv and percentile-anchors.json go together: both will be removed, and no exercise will be ranked any more.",
      confirmRemove: "Remove both",
      confirmNames:
        "exercise-names.csv will be removed: no name from your sessions will be linked to an exercise any more, and no set will be ranked.",
      confirmRemoveOne: "Remove",
      cancel: "Cancel",
      removed: (file: string) => `${file} removed.`,
      removedPair: "thresholds.csv and percentile-anchors.json removed.",
      notRemovable: "This file cannot be removed here.",
    },
    /** Above the sets with a ranking mark whose values the import changed. */
    toCheck:
      "To check: these sets have a ranking mark and the import changed their values. The mark stays on the set; open the session to keep it or change it.",
    /** "Bench Press (Barbell), 03/03/2026 at 18:30: stays unranked, changed from 60 kg × 5 to 100 kg × 5". */
    markedChange: (
      exercise: string,
      date: string,
      time: string | undefined,
      counted: boolean,
      before: string,
      after: string,
    ) =>
      `${exercise}, ${date}${time === undefined ? "" : ` at ${time}`}: ${counted ? "stays put back by hand" : "stays unranked"}, changed from ${before} to ${after}`,
    imported: (added: number, updated: number, unchanged: number) =>
      `Import done: ${plural(added, "set added", "sets added")}, ${String(updated)} changed, ${String(unchanged)} already up to date.`,
    unmapped:
      "Unknown exercises, left out of the ranking until a row of exercise-names.csv links them:",
    seeRanking: "See the ranking",
    /** The label of a pressed import button until the answer comes. */
    busy: "Importing…",
    workoutsFailed: "The file could not be imported. Nothing changed. Details:",
    noFile: "Choose at least one file.",
    tooLarge: "Upload too large: 32 MB at most.",
    unexpected: (name: string) => `${name}: unexpected file name`,
    bodyweights: {
      title: "Body weights of profile.json",
      added: "Added:",
      replaced: "Replace a weight already saved:",
      line: (date: string, kg: string) => `${day(date)}: ${kg} kg`,
      replacedLine: (date: string, from: string, to: string) =>
        `${day(date)}: ${from} kg → ${to} kg`,
      confirm: "Confirm the import",
      cancel: "Cancel",
      conflict:
        "These weights would replace weights already saved. Nothing changed. To replace them, tick “Replace these weights” and choose the files again:",
      replace: "Replace these weights",
    },
    /** The merge of files loaded before with the saved data and its hand edits. */
    merge: {
      title: "Merge the files",
      intro:
        "These files were loaded before. Each change is set to its automatic result; change it if needed. Nothing is saved before “Apply”.",
      missing: "Choose a side for each marked point.",
      file: "File",
      yours: "Your data",
      lines: "Line by line",
      last: (value: string) => `Last file loaded: ${value}`,
      conflict: "Conflict: both sides changed.",
      blockHint: "To mix both, pick a side, then edit it after “Apply”.",
      same: (value: string) => `Same value on both sides: ${value}`,
      empty: "(empty)",
      noRow: "(no row)",
      keep: "Keep",
      identical: "Same on both sides",
      thresholdsAnchors:
        "Standards and percentiles (the number of levels changes)",
      weights: "Body weights",
      cancel: "Cancel",
      apply: "Apply",
      busy: "Saving…",
    },
    /** The screens that edit a reference file by hand, opened by "Edit". */
    edit: {
      back: "Data",
      modify: "Edit",
      add: "+ Add",
      save: "Save",
      cancel: "Cancel",
      delete: "Delete",
      busy: "Saving…",
      usedBy: "Used by",
      unused: "Nothing uses it.",
      refused: "Nothing was saved:",
      exercises: {
        title: "Exercises",
        empty: "No exercise. Add one, or load exercises.csv from “Data”.",
        newTitle: "New exercise",
        name: "Name",
        muscle: "Muscle",
        newMuscleOption: "+ New muscle",
        newMuscle: "New muscle",
        standard: "Standard",
        noStandard: "None",
        standardDraft: (key: string) => `${key} (draft)`,
        measure: "Measure",
        measures: {
          "1rm": "1RM",
          reps: "Reps",
          time: "Duration",
          cardio: "Cardio",
        },
        mapping: "Match",
        mappings: {
          exact: "Exact",
          close: "Close",
          to_verify: "To verify",
          to_confirm: "To confirm",
          none: "None",
        } satisfies Record<MappingStatus, string>,
        saved: (name: string) => `${name} saved.`,
        deleted: (name: string) => `${name} deleted.`,
        problems: {
          nameEmpty: "Give the exercise a name.",
          nameTaken: (name: string) => `An exercise is already called ${name}.`,
          muscleEmpty: "Pick a muscle, or type the new one.",
          standardUnknown: "Pick a standard from the list.",
          measureInvalid: "Pick a measure from the list.",
          mappingInvalid: "Pick a match from the list.",
          missing: (name: string) => `The exercise ${name} no longer exists.`,
        },
        users: {
          names: "Exercise names",
          loadRules: "Load rules",
          rule: (from: string, until: string | null) =>
            until === null
              ? `Since ${day(from)}`
              : `From ${day(from)} to ${day(until)}`,
          marked: "A ranking mark",
          sets: (n: number) => `${String(n)} ${n === 1 ? "set" : "sets"}`,
        },
        inUse:
          "This exercise is in use, so it was not deleted. First change what uses it:",
        rename: {
          title: "Rename the exercise",
          intro: (from: string, to: string) =>
            `${from} becomes ${to}. What uses it moves to the new name:`,
          added: (source: string, from: string, to: string, sets: string) =>
            `New exercise name ${source} · ${from} → ${to}, for ${sets} that write the old name`,
          confirm: "Rename",
        },
        remove: {
          title: "Delete the exercise",
          intro: (name: string) => `${name} will be deleted. Nothing uses it.`,
        },
      },
      names: {
        title: "Exercise names",
        empty: "No names. Add one, or load exercise-names.csv from “Data”.",
        unlinked: "To link",
        unlinkedHint:
          "These names come from your sessions and lead to no exercise: their sets are not ranked.",
        link: "Link",
        newTitle: "New name",
        source: "Source",
        otherSource: "Other",
        newSource: "New source",
        name: "Name in the app",
        exercise: "Exercise",
        sets: (n: number) => plural(n, "set", "sets"),
        saved: (label: string) => `${label} saved.`,
        deleted: (label: string) => `${label} deleted.`,
        problems: {
          sourceEmpty: "Pick a source, or type the new one.",
          nameEmpty: "Give the name as the app writes it.",
          taken: (label: string, exercise: string) =>
            `${label} already leads to ${exercise}.`,
          exerciseUnknown: "Pick an exercise from the list.",
          missing: (label: string) => `The name ${label} no longer exists.`,
        },
        remove: {
          title: "Delete the name",
          intro: (label: string) => `${label} will be deleted.`,
          sets: (n: number) =>
            n === 1
              ? "1 set is written under this name: it will lead to no exercise and will no longer be ranked."
              : `${String(n)} sets are written under this name: they will lead to no exercise and will no longer be ranked.`,
          noSets: "No set is written under this name.",
        },
      },
      rules: {
        title: "Load rules",
        empty: "No rules. Add one, or load load-rules.csv from “Data”.",
        hint: "For each set, the first rule in the list that covers its date counts.",
        newTitle: "New rule",
        exercise: "Exercise",
        from: "From",
        until: "To",
        untilHint: "Empty: the rule still holds today.",
        entry: "Entry",
        entries: {
          as_entered: "As entered",
          add_empty_weight: "Add the empty weight",
          not_comparable: "Not comparable",
        } satisfies Record<LoadEntry["kind"], string>,
        addsEmpty: (equipment: string) => `Add the empty weight (${equipment})`,
        notComparable: (comment: string | null) =>
          comment === null ? "Not comparable" : `Not comparable: ${comment}`,
        equipment: "Equipment",
        otherEquipment: "Other",
        newEquipment: "New equipment",
        comment: "Comment",
        after: "Place after",
        atStart: "First",
        up: "Move up",
        down: "Move down",
        label: (exercise: string, from: string, until: string | null) =>
          until === null
            ? `${exercise}, since ${day(from)}`
            : `${exercise}, from ${day(from)} to ${day(until)}`,
        saved: (label: string) => `Rule saved: ${label}.`,
        deleted: (label: string) => `Rule deleted: ${label}.`,
        stale: "The list changed in the meantime: nothing was moved.",
        problems: {
          exerciseUnknown: "Pick an exercise from the list.",
          fromInvalid: "Give the start date.",
          untilInvalid: "Give a valid end date, or leave it empty.",
          untilBeforeFrom: "The end cannot come before the start.",
          entryInvalid: "Pick an entry from the list.",
          equipmentEmpty: "Pick an equipment, or type the new one.",
          afterUnknown: "Pick a rule from the list.",
          missing:
            "This rule changed or no longer exists. Saving adds it as a new rule.",
        },
        remove: {
          title: "Delete the rule",
          intro: (label: string) => `The rule ${label} will be deleted.`,
          effect:
            "Sets on those dates will follow the next rule that covers them, or their load as entered.",
        },
      },
      weights: {
        title: "Empty weights",
        empty:
          "No empty weights. Add one, or load empty-weights.csv from “Data”.",
        newTitle: "New equipment",
        equipment: "Equipment",
        weight: "Empty weight (kg)",
        kg: (kg: string) => `${kg} kg`,
        rules: (n: number) => plural(n, "rule", "rules"),
        saved: (name: string) => `${name} saved.`,
        deleted: (name: string) => `${name} deleted.`,
        rule: "Load rule",
        inUse:
          "This equipment is in use, it was not deleted. First change what uses it:",
        problems: {
          equipmentEmpty: "Give the equipment a name.",
          taken: (name: string) => `The equipment ${name} already exists.`,
          weightInvalid: "Give the weight in kg, for example 20 or 7.5.",
          missing: (name: string) => `The equipment ${name} no longer exists.`,
        },
        rename: {
          title: "Rename the equipment",
          intro: (from: string, to: string) =>
            `${from} becomes ${to}. The load rules that use it move to the new name:`,
          confirm: "Rename",
        },
        remove: {
          title: "Delete the equipment",
          intro: (name: string) => `${name} will be deleted. No rule uses it.`,
        },
      },
      standards: {
        title: "Strength standards",
        empty: "No standards. Add one, or load thresholds.csv from “Data”.",
        newTitle: "New standard",
        key: "Standard name",
        keyHint:
          "The name exercises use for this standard, for example bench-press.",
        draft: "Draft",
        draftHint:
          "This standard counts in the ranking from two body weights on. Until then it stays a draft, outside the files.",
        rows: (n: number) => plural(n, "weight", "weights"),
        exercises: (n: number) => plural(n, "exercise", "exercises"),
        exercise: "Exercise",
        rename: "Rename",
        addRow: "+ Add a weight",
        deleteStandard: "Delete the standard",
        rowsTitle: "Thresholds by body weight",
        noRows: "No weight yet.",
        rowLine: (bodyweight: string, levels: readonly string[]) =>
          `${bodyweight} kg: ${levels.join(" · ")}`,
        bodyweight: "Body weight (kg)",
        level: (n: number) => `Level ${String(n)}`,
        levelsHint:
          "In the exercise's measure (kg, reps or seconds), from the lowest level to the highest.",
        noLevels:
          "The number of levels is not known yet: fill the level percentiles first, or load percentile-anchors.json from “Data”.",
        fillPercentiles: "Fill the percentiles",
        rowTitle: (key: string, bodyweight: string) =>
          `${key}, ${bodyweight} kg`,
        newRowTitle: (key: string) => `${key}, new weight`,
        created: (key: string) => `Draft ${key} created. Add its weights.`,
        renamed: (key: string) => `Standard renamed ${key}.`,
        rowSaved: (bodyweight: string) => `Weight ${bodyweight} kg saved.`,
        rowDeleted: (bodyweight: string) => `Weight ${bodyweight} kg deleted.`,
        completed: (key: string) =>
          `${key} has two weights: it now counts in the ranking.`,
        deleted: (key: string) => `${key} deleted.`,
        inUse:
          "This standard is in use, so it was not deleted. First change what uses it:",
        problems: {
          keyEmpty: "Give the standard a name.",
          taken: (key: string) => `The standard ${key} already exists.`,
          missing: (key: string) => `The standard ${key} no longer exists.`,
          rowMissing: (bodyweight: string) =>
            `The weight ${bodyweight} kg is no longer in this standard.`,
          bodyweightInvalid:
            "Give the body weight in kg, above 0, for example 80 or 82.5.",
          bodyweightTaken: (bodyweight: string) =>
            `This standard already has a row at ${bodyweight} kg.`,
          levelInvalid: (n: number) =>
            `Level ${String(n)}: give a number, 0 or more, for example 60 or 62.5.`,
          notRising: (n: number) =>
            `Level ${String(n)}: it must be greater than level ${String(n - 1)}.`,
          lastRows:
            "A complete standard keeps at least two weights. Add another weight first, or delete the whole standard.",
          draftTaken: (key: string) =>
            `A standard ${key} came with a file since this draft was created. Rename the draft to complete it.`,
        },
        renameForm: {
          title: (key: string) => `Rename ${key}`,
          confirmTitle: "Rename the standard",
          intro: (from: string, to: string) =>
            `${from} becomes ${to}. The exercises using it move to the new name:`,
          confirm: "Rename",
        },
        remove: {
          title: "Delete the standard",
          intro: (key: string, rows: number) =>
            `${key} and its ${plural(rows, "weight", "weights")} will be deleted. No exercise uses it.`,
        },
        removeRow: {
          title: "Delete the weight",
          intro: (key: string, bodyweight: string) =>
            `The ${bodyweight} kg row of ${key} will be deleted.`,
        },
      },
      levels: {
        title: "Level percentiles",
        hint: "The share of the population below each level of the standards, from 0 to 100. “Zero” is that of a performance of nothing.",
        start:
          "No percentiles. Fill “Zero” and at least two levels, or load thresholds.csv and percentile-anchors.json from “Data”.",
        zero: "Zero (%)",
        level: (n: number) => `Level ${String(n)} (%)`,
        saved: "Percentiles saved.",
        addLevel: "+ Add a level",
        deleteLevel: (n: number) => `Delete level ${String(n)}`,
        lastLevels:
          "Standards keep at least two levels: the last one cannot be deleted.",
        pendingLine: (n: number, filled: number, total: number) =>
          `Level ${String(n)} in progress: ${plural(filled, "row", "rows")} of ${String(total)} filled.`,
        fillLevel: (n: number) => `Fill level ${String(n)}`,
        added: (n: number) =>
          `Level ${String(n)} added: the ranking now has ${String(n)} levels.`,
        deleted: (n: number) => `Level ${String(n)} deleted.`,
        cancelled: (n: number) => `Level ${String(n)} cancelled.`,
        dropped: (n: number) =>
          `Level ${String(n)} in progress dropped: the file changes the number of levels.`,
        pending: {
          title: (n: number) => `New level ${String(n)}`,
          intro: (n: number) =>
            `The ranking keeps ${String(n - 1)} levels until level ${String(n)} is filled in every standard row. Filled values are kept: you can finish later.`,
          percentile: (n: number) => `Percentile of level ${String(n)} (%)`,
          rowsTitle: "Values by standard",
          rowsHint: (n: number) =>
            `In the exercise's measure (kg, reps or seconds), above level ${String(n - 1)}. An empty box waits.`,
          previous: (n: number, value: string) =>
            `Level ${String(n - 1)}: ${value}`,
          noRows: "No standard rows yet.",
          ranksTitle: (n: number) =>
            `Ranks between Level ${String(n - 1)} and Level ${String(n)}`,
          ranksHint:
            "From lowest to highest. Their colour, dots and family are then set in “Rank scale”.",
          rank: (i: number) => `Rank ${String(i)}`,
          addRank: "+ Add a rank",
          saved: "Values saved.",
          cancel: (n: number) => `Cancel level ${String(n)}`,
        },
        removeLevel: {
          title: (n: number) => `Delete level ${String(n)}`,
          intro: (n: number, percentile: string, rows: number) =>
            `Level ${String(n)} (${percentile} %) will be deleted, with its value in ${plural(rows, "standard row", "standard rows")}. The ranking will have ${String(n - 1)} levels.`,
          ranks: (names: readonly string[]) =>
            `The ranks of its gap will be deleted too: ${names.join(", ")}.`,
        },
        cancelLevel: {
          title: (n: number) => `Cancel level ${String(n)}`,
          intro: (n: number, filled: number) =>
            `Level ${String(n)} and ${plural(filled, "filled value", "filled values")} will be deleted. The ranking keeps ${String(n - 1)} levels.`,
        },
        problems: {
          percentile:
            "Give a percentage from 0 to 100, for example 95 or 97.5.",
          value: (row: string) =>
            `${row}: give a number, for example 160 or 162.5.`,
          notAbove: (row: string, last: string) =>
            `${row}: the value must be above ${last}, that of the level below.`,
          rankTaken: (name: string) =>
            `The rank ${name} is already in the scale.`,
          pending: (n: number) =>
            `Level ${String(n)} is in progress: fill it or cancel it first.`,
          stale:
            "The number of levels changed since this page was opened. Reload it.",
        },
      },
      scale: {
        title: "Rank scale",
        hint: "From the highest rank to the lowest. Tap a rank to change it.",
        noScale:
          "No scale. Start from the example or from scratch, or load scale.json from “Data”.",
        start: {
          example: "Start from the example",
          exampleHint:
            "Copies the example scale: 25 ranks by percentile, from Iron 1 to Titan.",
          scratch: "Start from scratch",
          title: "New scale",
          basis: "Type",
          percentile: "Percentiles",
          percentileHint: "Each rank covers a share of the population.",
          level: "Levels",
          levelHint:
            "The gap between two levels of the standards splits into ranks.",
          noLevels:
            "The number of levels is not known yet: fill the level percentiles first.",
          first: "First rank",
          firstHint:
            "It covers the whole population; the other ranks are then added one by one.",
          zonesHint:
            "One rank per zone to begin with; the others are then added one by one.",
          create: "Create the scale",
          created: "Scale created.",
        },
        ceiling: "Ceiling",
        ceilingHint:
          "The percentile that counts as the top of the scale: from there on, the rank is the highest.",
        noCeiling: "None (100%)",
        levelCeiling: (n: number, percentile: string) =>
          `Level ${String(n)} (${percentile}%)`,
        otherCeiling: "Other value",
        otherCeilingLabel: "Ceiling (%)",
        ceilingSaved: "Ceiling saved.",
        total: (total: string, exact: boolean) =>
          exact
            ? `Total: ${total}%`
            : `Total: ${total}%, brought back to 100% when ranking`,
        percent: (value: string) => `${value}%`,
        topRank: "Top rank",
        topHint:
          "The rank reached at the last level of the standards. It can be renamed, not deleted.",
        zone: "Zone",
        zoneName: (zone: number) =>
          zone === 0
            ? "Below level 1"
            : `Between Level ${String(zone)} and Level ${String(zone + 1)}`,
        atZoneTop: "First in the zone",
        switch: {
          button: "Change the type",
          title: "Change the type",
          toLevel:
            "The scale will go by levels: the shares go away, and each rank takes a zone between two levels of the standards.",
          toPercentile:
            "The scale will go by percentiles: the zones go away, and each rank takes a share of the population.",
          keep: "Names, colours, dots and families stay.",
          zonesHint:
            "One top rank only, and at least one rank per zone. Inside a zone, the ranks keep their order.",
          shareOf: (name: string) => `${name} (%)`,
          tooFew: (needed: number) =>
            `Going by levels needs at least ${String(needed)} ranks: one per zone, plus the top rank.`,
          next: "Continue",
          confirmIntro: "Each rank, before → after:",
          line: (name: string, before: string, after: string) =>
            `${name}: ${before} → ${after}`,
          confirm: "Change",
          switched: "Scale type changed.",
        },
        newTitle: "New rank",
        name: "Name",
        share: "Share (%)",
        shareHint: "The share of the population holding this rank.",
        color: "Colour",
        colorOf: (ranks: readonly string[]) => `Colour of ${ranks.join(", ")}`,
        otherColor: "Other colour",
        otherColorLabel: "Chosen colour",
        noColor: "None",
        dots: "Dots",
        autoDots: (n: number) => `Automatic (${String(n)})`,
        family: "Family",
        noFamily: "None",
        newFamilyOption: "+ New family",
        newFamily: "New family",
        after: "Place after",
        afterHint: "In the list's order, from the highest to the lowest.",
        atTop: "First (the highest)",
        preview: "Preview",
        up: (name: string) => `Move up: ${name}`,
        down: (name: string) => `Move down: ${name}`,
        saved: (name: string) => `${name} saved.`,
        deleted: (name: string) => `${name} deleted.`,
        remove: {
          title: "Delete the rank",
          intro: (name: string) => `${name} will be removed from the scale.`,
          holders: "These hold this rank at the last session (before → after):",
          none: "No muscle or exercise holds this rank today.",
          overall: "Overall rank",
          line: (label: string, before: string, after: string) =>
            `${label}: ${before} → ${after}`,
        },
        stale: "The scale changed in the meantime: nothing was moved.",
        problems: {
          zone: "Pick a zone from the list.",
          basis: "Pick a type of scale.",
          oneTop: "Pick a single top rank.",
          zoneEmpty: (zone: string) =>
            `“${zone}” has no rank: give it at least one.`,
          shareOf: (name: string) =>
            `${name}: give a share above 0, for example 4 or 2.5.`,
          changed: "The scale changed since this page was opened. Reload it.",
          afterZone: "Pick a rank of the same zone, or “First in the zone”.",
          lastInZone: (zone: string) =>
            `“${zone}” keeps at least one rank: add another first.`,
          topKept: "The top rank cannot be deleted: it can only be renamed.",
          lastRank:
            "The scale keeps at least one rank: add another before deleting this one.",
          name: "Give a name.",
          nameTaken: (name: string) =>
            `The rank ${name} is already in the scale.`,
          share: "Give a share above 0, for example 4 or 2.5.",
          color: "Pick a colour.",
          dots: "Pick a number of dots from the list.",
          family: "Give the new family a name.",
          familySplit: (family: string) =>
            `The ranks of the ${family} family must follow each other on the scale.`,
          after: "That rank is no longer in the scale: pick another one.",
          ceiling: "Give a percentage above 0, up to 100, for example 99.",
          missing:
            "This rank is no longer in the scale: it was renamed or deleted in the meantime.",
        },
      },
    },
  },
  bodyweight: {
    /** Why the history ranks nothing on some sessions. */
    uncovered: (u: UncoveredSessions) =>
      u.kind === "no_weight"
        ? "No body weight saved: no session is ranked."
        : u.from === u.to
          ? `Session of ${day(u.from)} unranked: no weight known before ${day(u.firstWeight)}.`
          : `Sessions from ${day(u.from)} to ${day(u.to)} unranked: no weight known before ${day(u.firstWeight)}.`,
  },
  notFound: {
    title: "Page not found",
    message: "This address matches no page.",
    back: "Back to the ranking",
  },
  error: {
    title: "Error",
    message: "Something went wrong.",
  },
};
