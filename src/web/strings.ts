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

export const strings = {
  appName: "Liftrank",
  nav: {
    label: "Navigation principale",
    ranking: "Classement",
    history: "Évolution",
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
    // An empty state: a sentence, then the command to run on its own line.
    noReference: {
      text: "Les données de référence (exercices, standards de force et échelle des rangs) ne sont pas encore chargées. Commande à lancer sur le serveur :",
      command: "pnpm rank reference <dossier>",
    },
    noSets: {
      text: "Aucune séance importée pour l'instant. Pour importer un export Hevy, lancez sur le serveur :",
      command: "pnpm rank import <fichier>",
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
    previous: "Précédent",
    next: "Prochain",
    you: "Toi",
    ladder: "Échelle des rangs",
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
