// Every text shown to the user. The interface is in French only.

import type { MappingStatus, UnrankedReason } from "../ranking/index.ts";

const minutes = (seconds: number) => {
  const count = Math.max(1, Math.ceil(seconds / 60));
  return count === 1 ? "1 minute" : `${String(count)} minutes`;
};

/** "1 Point", "79 Points": the capital P is part of the vocabulary. */
const points = (count: number) =>
  `${String(count)} ${count > 1 ? "Points" : "Point"}`;

const mappingNames: Record<MappingStatus, string> = {
  exact: "exacte",
  close: "proche",
  to_verify: "à vérifier",
  to_confirm: "à confirmer",
  none: "aucune",
};

/** "1 série", "2 séries": French takes the singular for 0 and 1. */
const plural = (n: number, one: string, many: string) =>
  `${String(n)} ${n < 2 ? one : many}`;

export const strings = {
  appName: "Liftrank",
  nav: {
    label: "Navigation principale",
    ranking: "Classement",
    history: "Évolution",
    records: "Records",
    import: "Importer",
    logout: "Se déconnecter",
  },
  theme: {
    label: "Thème",
    system: "Thème de l'appareil",
    light: "Thème clair",
    dark: "Thème sombre",
  },
  login: {
    title: "Connexion",
    username: "Nom d'utilisateur",
    password: "Mot de passe", // betterleaks:allow
    submit: "Se connecter",
    invalid: "Nom d'utilisateur ou mot de passe incorrect.",
    throttled: (seconds: number) =>
      `Trop d'échecs. Réessayez dans ${minutes(seconds)}.`,
  },
  setup: {
    title: "Première visite",
    step: (step: number, total: number) =>
      `Étape ${String(step)} / ${String(total)}`,
    codeIntro:
      "Entrez le code d'installation affiché dans le journal du serveur pour créer l'unique compte de cette instance.",
    accountIntro:
      "Code accepté. Choisissez le nom d'utilisateur et le mot de passe de l'unique compte de cette instance.",
    code: "Code d'installation",
    codeSubmit: "Continuer",
    username: "Nom d'utilisateur",
    password: "Mot de passe", // betterleaks:allow
    confirm: "Confirmer le mot de passe",
    passwordHint: (min: number) => `${String(min)} caractères minimum`,
    submit: "Créer le compte",
    codeInvalid: "Code d'installation incorrect.",
    usernameRequired: "Le nom d'utilisateur est obligatoire.",
    passwordTooShort: (min: number) =>
      `Le mot de passe doit contenir au moins ${String(min)} caractères.`,
    passwordTooLong: (max: number) =>
      `Le mot de passe ne doit pas dépasser ${String(max)} caractères.`,
    mismatch: "Les mots de passe ne correspondent pas.",
  },
  home: {
    title: "Classement",
    welcome: (username: string) => `Bienvenue, ${username}.`,
    // An empty state: a sentence, then a button to the import page.
    noReference: {
      text: "Les données de référence (exercices, standards de force et échelle des rangs) ne sont pas encore chargées.",
      action: "Charger les données de référence",
    },
    noSets: {
      text: "Aucune séance importée pour l'instant.",
      action: "Importer des séances",
    },
    overallEyebrow: "Rang global",
    /** Follows the points of the rank, as in "79 / 100 Points". */
    outOf: " / 100 Points",
    topRank: "Rang maximal",
    points,
    pointsUnit: "Points",
    progress: (count: number) => `${String(count)} Points sur 100`,
    /** "21 Points avant Silver 2", with the points emphasised. */
    toNext: (missing: number, next: string) => ({
      points: points(missing),
      rest: ` avant ${next}`,
    }),
    you: "Toi",
    allRanks: (total: number) => `Voir les ${String(total)} rangs`,
    strongest: "Point fort",
    weakest: "À travailler",
    /** "Platinum 1 · 30 pts", or the rank alone at the top of the scale. */
    sideRank: (rank: string, points?: number) =>
      points === undefined ? rank : `${rank} · ${String(points)} pts`,
    unlocked: (reached: number, total: number) =>
      `${String(reached)} / ${String(total)} débloqués`,
    review: "À vérifier",
    noRanked: "Aucun exercice n'est classé pour l'instant.",
    asOf: (date: string, days: number) =>
      `Au ${date} · ${String(days)} derniers jours`,
    overall: "Global",
    muscles: "Muscles",
    exerciseCount: (count: number) =>
      count === 1 ? "1 exercice" : `${String(count)} exercices`,
    rank: (name: string, count: number) => `${name} - ${points(count)}`,
    units: { "1rm": "kg", reps: "rép." },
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
    unranked: (count: number) => `Non classés (${String(count)})`,
    unknown: (count: number) => `Exercices inconnus (${String(count)})`,
    // The file name sits between the two parts, shown as code.
    unknownHint: {
      before:
        "Ces exercices ne sont reliés à aucun exercice connu, donc ils ne sont pas classés. Pour les classer, ajoutez-les au fichier ",
      file: "exercise-names.csv",
      after: " des données de référence.",
    },
    reason: (reason: UnrankedReason): string => {
      switch (reason.code) {
        case "duration_missing":
          return "durée manquante";
        case "reps_missing":
          return "répétitions manquantes";
        case "load_missing":
          return "charge manquante";
        case "load_not_comparable":
          return reason.comment === null
            ? "charge non comparable"
            : `charge non comparable (${reason.comment})`;
        case "unknown_empty_weight":
          return `poids à vide inconnu pour ${reason.equipment}`;
        case "added_load_unsupported":
          return "charge additionnelle non convertible sur cette instance";
        case "mapping_uncertain":
          return `correspondance avec le standard : ${mappingNames[reason.mapping]}`;
        case "no_standard":
          return "aucun standard de force";
      }
    },
  },
  history: {
    title: "Évolution des rangs",
    chartLabel: (name: string, count: number, from: string, to: string) =>
      `${name} : ${from}, puis ${to} après ${String(count)} séance${count > 1 ? "s" : ""}.`,
    singleLabel: (name: string, rank: string) =>
      `${name} : ${rank}, une seule séance.`,
    since: (date: string) => `Depuis le ${date}`,
    single: (date: string) =>
      `Une seule séance pour l'instant, au ${date}. La courbe apparaîtra après la prochaine.`,
    /** Text of the session box, filled in the browser: `{n}`, `{rank}`… are holes. */
    tip: {
      sets: ["{n} série", "{n} séries"],
      exercises: ["{n} exercice", "{n} exercices"],
      score: "{rank} · {points}",
      exercise: "{name} · {sets}",
      gain: "+{n} pts",
      loss: "−{n} pts",
      same: "Stable",
      rankUp: "Rang supérieur",
      rankDown: "Rang inférieur",
      first: "Première séance",
      none: "Aucun exercice de ce muscle",
      more: "+ {n} autres",
    },
  },
  records: {
    title: "Records",
    intro:
      "Un record bat la meilleure performance de toutes les séances précédentes du même exercice.",
    none: "Aucun record pour l'instant : il faut une séance qui bat une séance précédente du même exercice.",
    latestNone: (date: string) =>
      `Aucun record à la dernière séance, le ${date}.`,
    latest: (shown: number) =>
      `Les ${String(shown)} dernières séances avec un record.`,
    before: (value: string, date: string) => `avant : ${value} le ${date}`,
  },
  exercise: {
    current: "Rang actuel",
    unranked: "Non classé",
    best: "Meilleure performance",
    on: (date: string) => `le ${date}`,
    /** Follows a load, which is an estimated one-repetition maximum. */
    estimated: "(1RM estimé)",
    notInWindow: (days: number) =>
      `Aucune série dans les ${String(days)} derniers jours, donc pas de rang pour l'instant.`,
    sessions: "Séances",
    latest: (shown: number) => `Les ${String(shown)} plus récentes.`,
    noSessions: "Aucune série enregistrée pour cet exercice.",
    reps: (n: number) => `${String(n)} rép.`,
    rir: (n: string) => `RIR ${n}`,
    emptySet: "Série sans valeur",
    /** Beside a load the ranking counts differently, such as plates plus the bar. */
    entered: (load: string) => `(${load} kg saisi)`,
  },
  import: {
    title: "Importer",
    workouts: {
      title: "Séances",
      help: "Un export CSV de Hevy, ou un fichier CSV au format Liftrank, une ligne par série. Un nouveau fichier peut recouvrir le précédent : seules les séries nouvelles ou modifiées changent.",
      file: "Fichier CSV (Hevy ou Liftrank)",
      submit: "Importer les séances",
    },
    reference: {
      title: "Données de référence",
      help: "Les fichiers de l'instance, tous ensemble : exercises.csv, load-rules.csv, empty-weights.csv, scale.json et profile.json, plus exercise-names.csv, thresholds.csv et percentile-anchors.json si vous les avez. Ils remplacent toutes les données de référence d'un coup.",
      files: "Fichiers CSV et JSON",
      submit: "Charger les fichiers",
    },
    imported: (added: number, updated: number, unchanged: number) =>
      `Import terminé : ${plural(added, "série ajoutée", "séries ajoutées")}, ${plural(updated, "modifiée", "modifiées")}, ${plural(unchanged, "déjà à jour", "déjà à jour")}.`,
    unmapped:
      "Exercices inconnus, hors du classement tant qu'aucune ligne de exercise-names.csv ne les associe :",
    loaded: (exercises: number, names: number) =>
      `Données de référence chargées : ${plural(exercises, "exercice", "exercices")} et ${plural(names, "nom de source", "noms de source")}.`,
    seeRanking: "Voir le classement",
    workoutsFailed:
      "Le fichier n'a pas pu être importé. Rien n'a changé. Détails :",
    referenceFailed:
      "Les fichiers n'ont pas pu être chargés. Rien n'a changé. Détails :",
    noFile: "Choisissez au moins un fichier.",
    tooLarge: "Envoi trop volumineux : 32 Mo au maximum.",
    unexpected: (name: string) => `${name} : nom de fichier inattendu`,
  },
  notFound: {
    title: "Page introuvable",
    message: "Cette adresse ne correspond à aucune page.",
    back: "Retour au classement",
  },
  error: {
    title: "Erreur",
    message: "Une erreur est survenue.",
  },
} as const;
