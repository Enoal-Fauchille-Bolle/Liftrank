// Every text shown to the user, in French. The English text of `strings-en.ts` has
// the same shape.

import {
  WINDOW_DAYS,
  type LoadEntry,
  type MappingStatus,
  type UnrankedReason,
} from "../ranking/index.ts";
import type { UncoveredSessions } from "./bodyweight-notice.ts";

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

/** "Step 1 / 2", above the title of a form in several steps. */
const step = (current: number, total: number) =>
  `Étape ${String(current)} / ${String(total)}`;

/** `YYYY-MM-DD` written `DD/MM/YYYY`. */
const day = (iso: string) => iso.split("-").reverse().join("/");

export const fr = {
  appName: "Liftrank",
  nav: {
    label: "Navigation principale",
    ranking: "Classement",
    history: "Évolution",
    sessions: "Séances",
    records: "Records",
    calculator: "Calculer",
    import: "Données",
    assistant: "Assistant",
    settings: "Paramètres",
    logout: "Se déconnecter",
  },
  /** The eye of a password or key field. */
  showTyped: "Afficher ce qui est tapé",
  theme: {
    label: "Thème",
    system: "Appareil",
    light: "Clair",
    dark: "Sombre",
  },
  language: {
    label: "Langue",
    auto: "Auto",
    fr: "Français",
    en: "English",
  },
  login: {
    title: "Connexion",
    username: "Nom d'utilisateur",
    password: "Mot de passe", // betterleaks:allow
    submit: "Se connecter",
    invalid: "Nom d'utilisateur ou mot de passe incorrect.",
    throttled: (seconds: number) =>
      `Trop d'échecs. Réessayez dans ${minutes(seconds)}.`,
    forgot: "Mot de passe oublié ?",
  },
  setup: {
    title: "Première visite",
    step,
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
  reset: {
    title: "Mot de passe oublié",
    step,
    back: "Retour à la connexion",
    requestIntro: (minutes: number) =>
      `Un code de réinitialisation va être affiché dans le journal du serveur. Il prouve que vous gérez cette instance et reste valable ${String(minutes)} minutes.`,
    requestSubmit: "Afficher un code",
    codeIntro: (minutes: number) =>
      `Entrez le code affiché dans le journal du serveur. Il reste valable ${String(minutes)} minutes après sa création.`,
    code: "Code de réinitialisation",
    codeSubmit: "Continuer",
    passwordIntro:
      "Code accepté. Choisissez le nouveau mot de passe : tous les appareils connectés seront déconnectés.",
    account: (username: string) => `Compte : ${username}`,
    password: "Nouveau mot de passe", // betterleaks:allow
    confirm: "Confirmer le mot de passe",
    passwordHint: (min: number) => `${String(min)} caractères minimum`,
    submit: "Changer le mot de passe",
    wrong: (triesLeft: number) =>
      `Code incorrect. Il reste ${plural(triesLeft, "essai", "essais")}.`,
    expired: "Ce code a expiré. Demandez-en un nouveau.",
    cancelled: "Trop d'essais : ce code est annulé. Demandez-en un nouveau.",
    none: "Aucun code en cours. Demandez-en un.",
  },
  /** What the assistant says itself, in its page and in the settings. */
  assistant: {
    /** Why the provider did not answer. */
    errors: {
      key_refused:
        "Le fournisseur refuse la clé : elle est fausse, expirée, ou n'a pas les droits nécessaires.",
      no_credit:
        "Il n'y a plus de crédit chez le fournisseur, ou la limite de dépense est atteinte.",
      unknown_model:
        "Le fournisseur ne connaît pas ce modèle, ou la clé n'y donne pas accès.",
      too_many_requests:
        "Trop de demandes en peu de temps. Réessayez dans une minute.",
      unreachable:
        "Le serveur de Liftrank n'arrive pas à joindre le fournisseur.",
      unreadable: "La réponse du fournisseur est incomplète ou illisible.",
      unreadableAddress:
        "La réponse reçue n'est pas celle d'un fournisseur d'IA. Il manque peut-être /v1 à la fin de l'adresse.",
      provider_down:
        "Le fournisseur a un problème de son côté. Réessayez plus tard.",
      too_slow:
        "Pas de réponse à temps. Un modèle installé chez vous peut mettre du temps à démarrer : réessayez.",
      stopped: "Réponse arrêtée.",
      rejected: (detail: string) =>
        `Le fournisseur refuse la demande : ${detail}`,
    },
    /** The left column. */
    list: "Conversations",
    show: "Afficher la liste",
    hide: "Masquer la liste",
    create: "Nouvelle conversation",
    none: "Aucune conversation pour l'instant.",
    delete: "Supprimer",
    deleteAsk: (title: string) => `Supprimer « ${title} » ?`,
    welcome: {
      ask: "Posez une question sur votre entraînement.",
      does: "L'assistant répond à vos questions sur votre entraînement : il explique vos rangs, compare vos exercices et résume vos séances. Il peut aussi proposer des corrections, qui ne sont enregistrées que si vous les approuvez.",
      needs:
        "Il lui faut une clé API, un code créé sur le site d'un fournisseur d'IA, qui facture chaque utilisation. Un modèle installé chez vous convient aussi.",
      add: "Ajouter une clé API",
    },
    /** In place of the question field. */
    missing: {
      access: "Ajoutez une clé API pour poser une question.",
      key: "La clé API enregistrée ne peut plus être lue. Retapez-la pour poser une question.",
      model: "Choisissez un modèle pour poser une question.",
    },
    openSettings: "Ouvrir les paramètres",
    /** Beside the question field. */
    model: {
      label: "Modèle",
      change: (model: string) => `Modèle : ${model}. Changer de modèle`,
      /** The list is asked from the provider, which may take a while. */
      loading: "Chargement des modèles…",
      scope:
        "Pour les prochaines réponses de cette conversation. Les autres gardent leur modèle.",
      choose: "Choisir",
    },
    /** What the conversation takes: a button beside the model, and what it opens. */
    usage: {
      context: "Contexte",
      tokens: (tokens: string) => `${tokens} tokens`,
      of: (tokens: string, limit: string) => `${tokens} tokens sur ${limit}`,
      show: (summary: string) => `${summary}. Voir le détail`,
      hide: (summary: string) => `${summary}. Masquer le détail`,
      contextHint: "Ce que l'IA a lu et écrit pour sa dernière réponse",
      billed: "Tokens facturés",
      billedHint: "Depuis le début de la conversation",
      sentReceived: (sent: string, received: string) =>
        `${sent} envoyés, ${received} reçus`,
      priceTitle: "Prix",
      given: "Donné par le fournisseur",
      estimated: "Calculé avec vos tarifs",
      mixed: "Donné par le fournisseur, ou calculé avec vos tarifs",
      noRates: (models: string) => `Pas de tarif pour ${models}`,
      addRates: "Ajouter le tarif",
      price: {
        about: (price: string) => `environ ${price}`,
        under: (price: string) => `moins de ${price}`,
        over: (price: string) => `plus de ${price}`,
      },
    },
    question: "Votre question",
    placeholder: "Posez une question sur vos données",
    send: "Envoyer",
    stop: "Arrêter la réponse",
    /** Questions not taken, still in their field. */
    refused: {
      empty: "Tapez une question.",
      long: (max: number) =>
        `Question trop longue : ${String(max)} caractères au plus.`,
      busy: "Attendez la fin de la réponse en cours, ou arrêtez-la.",
      gone: "Cette conversation a été supprimée. Envoyez la question pour en commencer une nouvelle.",
    },
    offline: "Le serveur de Liftrank ne répond pas. Réessayez dans un instant.",
    answer: "Réponse de l'assistant",
    /** Read by screen readers as the answer comes. */
    writing: "L'assistant écrit…",
    written: "Réponse terminée.",
    unanswered: "La question est restée sans réponse.",
    /** Without a script. */
    refresh: "Afficher la suite",
    /** Under an answer that ends early. */
    cut: {
      length: "Réponse coupée : elle a atteint la longueur maximale.",
      refusal:
        "Le fournisseur a interrompu cette réponse, selon ses propres règles.",
    },
    interrupted: "La réponse a été interrompue.",
    /** Under an answer: what was sent to the provider to write it. */
    read: {
      label: (list: string) => `Données consultées : ${list}.`,
      period: (from: string | undefined, to: string | undefined) =>
        from === undefined
          ? to === undefined
            ? ""
            : ` jusqu'au ${day(to)}`
          : to === undefined
            ? ` depuis le ${day(from)}`
            : from === to
              ? ` du ${day(from)}`
              : ` du ${day(from)} au ${day(to)}`,
      ranks: "rangs actuels",
      exercise: (name: string) => name,
      needs: (name: string) => `objectifs de rang de ${name}`,
      sessions: "séances",
      session: (date: string) => `séance du ${day(date)}`,
      bodyweights: "poids de corps",
      records: (name: string | undefined) =>
        name === undefined ? "records" : `records de ${name}`,
      counts: (name: string | undefined) =>
        name === undefined ? "totaux" : `totaux de ${name}`,
      catalog: "liste des exercices",
      unknown: "noms d'exercices inconnus",
    },
    /** Above the charts of an answer. */
    chart: {
      rank: (name: string | undefined) =>
        name === undefined ? "Rang global" : `Rang · ${name}`,
      performance: (name: string) => `Performance · ${name}`,
      needs: (name: string) => `Ce qu'il faut pour chaque rang · ${name}`,
      gone: "Ce graphique ne peut plus être affiché : ses données ont changé.",
    },
    /** A change the assistant proposes. */
    card: {
      proposed: "À approuver",
      approved: "Approuvé",
      refused: "Refusé",
      outdated: "Périmé",
      approve: "Approuver",
      refuse: "Refuser",
      undoRefusal: "Annuler le refus",
      title: {
        marks: "Retirer des séries du classement",
        bodyweight: "Ajouter un poids de corps",
        exercise_name: "Associer un nom à un exercice",
      },
      facts: {
        exercise: "Exercice",
        session: "Séance",
        sets: "Séries",
        setsOf: (exercise: string, sets: readonly string[]) =>
          `${exercise} : ${sets.join(", ")}`,
        date: "Date",
        weight: "Poids",
        lastWeight: "Dernier poids enregistré",
        weightOn: (kg: string, date: string) => `${kg} kg, le ${date}`,
        name: "Nom dans vos séances",
        linkTo: "Exercice proposé",
        setCount: "Séries concernées",
      },
      effect: "Effet sur vos rangs actuels",
      more: (count: number) =>
        count === 1
          ? "Voir 1 autre rang"
          : `Voir ${String(count)} autres rangs`,
      note: {
        marks:
          "Rien n'est supprimé : les séries restent visibles et peuvent être remises à tout moment.",
        bodyweight: "Modifiable ensuite dans les paramètres.",
        exercise_name:
          "Vérifiez que c'est bien le même mouvement : toutes ces séries compteront pour cet exercice.",
      },
      moved:
        "Vos données ont changé depuis l'affichage de cette carte, donc rien n'a été enregistré. Voici la carte à jour.",
      /** One line once answered. */
      done: {
        marks: (count: number, exercise: string | undefined, date: string) =>
          `${plural(count, "série", "séries")}${exercise === undefined ? "" : ` de ${exercise}`} du ${date} ${count < 2 ? "retirée" : "retirées"} du classement.`,
        bodyweight: (date: string, kg: string) =>
          `Poids du ${date} ajouté : ${kg} kg.`,
        exercise_name: (name: string, exercise: string) =>
          `${name} associé à ${exercise}.`,
      },
      unchanged: (title: string) => `${title} : rien n'a changé.`,
      impossible: (title: string) =>
        `${title} : ce changement n'est plus possible, car vos données ont changé. Rien n'a été enregistré.`,
    },
    retry: "Réessayer",
  },
  settings: {
    title: "Paramètres",
    current: "Mot de passe actuel",
    wrong: (triesLeft: number) =>
      `Mot de passe incorrect. Il reste ${plural(triesLeft, "essai", "essais")}.`,
    sessionEnded:
      "Trop de mots de passe incorrects : cette session est fermée. Reconnectez-vous.",
    /** The headings that group the cards, in their order on the page. */
    groups: {
      training: "Entraînement",
      display: "Affichage",
      assistant: "Assistant",
      account: "Compte",
      data: "Sauvegarde et export",
    },
    /** The folded rows of the account card. */
    edit: "Modifier",
    cancel: "Annuler",
    username: {
      title: "Nom d'utilisateur",
      field: "Nouveau nom d'utilisateur",
      submit: "Changer le nom",
      saved: "Nom d'utilisateur enregistré.",
    },
    password: {
      title: "Mot de passe", // betterleaks:allow
      field: "Nouveau mot de passe",
      hint: (min: number) => `${String(min)} caractères minimum`,
      confirm: "Confirmer le mot de passe",
      logoutOthers: "Déconnecter les autres appareils",
      submit: "Changer le mot de passe",
      saved: "Mot de passe enregistré.",
      savedOthers:
        "Mot de passe enregistré. Les autres appareils sont déconnectés.",
    },
    /** The card that says how to reach the AI. */
    assistant: {
      title: "Accès à l'IA",
      hint: "L'assistant répond à vos questions sur votre entraînement avec l'IA de votre choix. Il lui faut une clé API : un code créé sur le site du fournisseur, qui facture chaque utilisation.",
      access: "Fournisseur",
      provider: "Quel fournisseur ?",
      providers: {
        anthropic: { label: "Anthropic", hint: "Les modèles Claude." },
        openai: { label: "OpenAI", hint: "Les modèles GPT." },
        compatible: {
          label: "Autre fournisseur",
          hint: "Mistral, OpenRouter, un modèle chez vous avec Ollama… Il doit être compatible avec l'API d'OpenAI.",
        },
      },
      address: "Adresse",
      addressHint:
        "Celle de l'API du fournisseur. Elle finit souvent par /v1, comme http://192.168.1.20:11434/v1.",
      key: "Clé API",
      keyHint: "Elle est enregistrée chiffrée et n'est plus jamais affichée.",
      keepHint: (end: string | undefined) =>
        `Laissez vide pour garder la clé enregistrée${end === undefined ? "" : ` (…\u2060${end})`}. Changer de fournisseur ou d'adresse demande de la retaper.`,
      noKeyNeeded: "Ce fournisseur n'a pas besoin de clé",
      /** What leaves the server, beside the key that lets it out. */
      sent: "Vos questions, et les données qu'il faut pour y répondre (séances, rangs, poids de corps), sont envoyées à ce fournisseur. Jamais votre nom d'utilisateur, votre mot de passe ni vos appareils.",
      save: "Enregistrer",
      keySaved: (end: string | undefined) =>
        end === undefined ? "clé enregistrée" : `clé …\u2060${end}`,
      noKey: "sans clé",
      keyLost: "clé à retaper",
      keyLostWhy:
        "La clé enregistrée ne peut plus être lue : le fichier secret du serveur a changé ou a disparu. Retapez-la.",
      model: "Modèle",
      models: "Modèles du fournisseur",
      noModel: "Aucun modèle choisi",
      otherModel: "Un autre modèle…",
      modelName: "Nom du modèle",
      modelNameHint: "Écrit comme chez le fournisseur.",
      noList: "La liste des modèles n'a pas pu être lue.",
      emptyList: "Le fournisseur ne propose aucun modèle pour l'instant.",
      modelScope:
        "Pour les nouvelles conversations. Celles déjà commencées gardent leur modèle, qui se change près du champ de question.",
      saveModel: "Enregistrer",
      /** The list of models is asked from the provider, which may take a while. */
      loading: "Chargement…",
      test: "Tester",
      testing: "Test en cours…",
      /** What a model costs, in dollars per million tokens. */
      rates: {
        title: "Tarifs",
        hint: "Pour estimer le prix des conversations quand le fournisseur ne le donne pas.",
        none: "Aucun tarif",
        given: "Prix donné par le fournisseur",
        value: (sent: string, received: string) =>
          `${sent} envoyés · ${received} reçus, par million de tokens`,
        formHint:
          "Prix en dollars d'un million de tokens, sur la page des tarifs du fournisseur. Un token est un morceau de mot.",
        clearHint: "Videz les deux champs pour retirer le tarif.",
        sent: "Tokens envoyés",
        received: "Tokens reçus",
        save: "Enregistrer",
        saved: "Tarif enregistré.",
        removed: "Tarif retiré.",
        invalid: "Tapez un nombre de 0 à 10 000 dans chaque champ.",
      },
      delete: "Supprimer la clé",
      problems: {
        provider: "Choisissez un fournisseur.",
        address:
          "Adresse invalide : elle commence par http:// ou https://, sans mot de passe ni « ? ».",
        keyMissing: "Tapez la clé API.",
        keyInvalid:
          "Clé invalide : elle ne contient ni espace ni lettre accentuée.",
        model: "Donnez le nom d'un modèle.",
      },
      outcomes: {
        saved: "Accès enregistré.",
        deleted: "Clé supprimée. Les conversations restent lisibles.",
        model: (model: string) => `Modèle choisi : ${model}.`,
        works: (model: string) =>
          `${model} répond, et peut consulter vos données.`,
        noTools: (model: string) =>
          `${model} répond, mais ne sait pas consulter vos données. Choisissez un autre modèle.`,
      },
    },
    /** The logins of the account, one line per browser. */
    devices: {
      title: "Appareils connectés",
      current: "Cet appareil",
      unknownBrowser: "Navigateur inconnu",
      unknownSystem: "système inconnu",
      unrecorded: "Navigateur non enregistré",
      raw: "Envoyé par le navigateur",
      dates: (created: string, expires: string) =>
        `Connecté le ${created} · expire le ${expires}`,
      seen: (minutes: number) => {
        if (minutes < 1) return "actif à l'instant";
        if (minutes < 60) return `actif il y a ${String(minutes)} min`;
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `actif il y a ${String(hours)} h`;
        return `actif il y a ${String(Math.floor(hours / 24))} j`;
      },
      notSeen: "aucune activité depuis la mise à jour",
      logout: "Déconnecter",
      logoutOthers: "Déconnecter les autres appareils",
      none: "Aucun autre appareil connecté.",
      loggedOut: "Appareil déconnecté.",
      loggedOutOthers: "Les autres appareils sont déconnectés.",
      gone: "Cet appareil était déjà déconnecté.",
    },
    /** The weights the ranking reads, each from its date to the next one. */
    bodyweight: {
      title: "Poids de corps",
      date: "Date",
      weight: "Poids (kg)",
      add: "Ajouter",
      save: "Enregistrer",
      delete: "Supprimer",
      list: "Poids enregistrés",
      /** Name of a row's weight field, read by screen readers. */
      rowWeight: (date: string) => `Poids du ${day(date)} (kg)`,
      empty: "Aucun poids enregistré.",
      fill: "Ajouter un poids à cette date",
      undated: (kg: string) =>
        `Un poids sans date (${kg} kg) ne compte pas : donnez-lui une date.`,
      undatedSubmit: "Dater ce poids",
      added: (date: string, kg: string) =>
        `Poids du ${day(date)} ajouté : ${kg} kg.`,
      edited: (date: string, kg: string) =>
        `Poids du ${day(date)} enregistré : ${kg} kg.`,
      deleted: (date: string, kg: string) =>
        `Poids du ${day(date)} supprimé (${kg} kg).`,
      dated: (date: string, kg: string) =>
        `Poids sans date daté du ${day(date)} : ${kg} kg.`,
      taken: (date: string, kg: string) =>
        `Un poids existe déjà le ${day(date)} (${kg} kg) : modifiez-le dans la liste.`,
      missing: (date: string) => `Aucun poids enregistré le ${day(date)}.`,
      noUndated: "Aucun poids sans date à dater.",
      dateInvalid: "Date invalide.",
      dateFuture: "La date ne peut pas être dans le futur.",
      weightInvalid:
        "Le poids doit être compris entre 1 et 500 kg, au dixième près.",
    },
    /** The card that leads to the export page. */
    export: {
      title: "Exporter mes performances",
      hint: "Un document à enregistrer en PDF : vos séances, records et performances, sans aucun rang.",
      open: "Préparer un export",
    },
    /** The card that downloads a copy of the database and puts one back. */
    backup: {
      title: "Sauvegarde",
      hint: "Une copie de toutes vos données, sauf le compte et la clé API, dans un fichier à garder en lieu sûr.",
      download: "Télécharger une sauvegarde",
      restoreTitle: "Restaurer une sauvegarde",
      restoreWarning:
        "Vos données actuelles seront effacées. Téléchargez d'abord une sauvegarde.",
      restoreHint:
        "Elles sont remplacées par celles du fichier. Le compte et les appareils connectés restent.",
      file: "Fichier de sauvegarde",
      submit: "Restaurer",
      busy: "Restauration en cours…",
      noFile: "Choisissez un fichier de sauvegarde.",
      tooLarge: (mb: number) => `Fichier trop gros : ${String(mb)} Mo au plus.`,
      refused: {
        "not-liftrank": "Ce fichier n'est pas une sauvegarde Liftrank.",
        damaged: "Fichier endommagé. Rien n'a changé.",
        newer:
          "Sauvegarde faite par une version plus récente : mettez Liftrank à jour.",
        rules:
          "Sauvegarde refusée : des données ne respectent pas les règles. Rien n'a changé.",
      },
      restored: "Sauvegarde restaurée.",
    },
    /** The card that erases data, each choice holding the one before it. */
    erase: {
      title: "Zone de danger",
      hint: "Ce qui est effacé ne revient pas.",
      legend: "Que faut-il effacer ?",
      choices: {
        workouts: {
          label: "Effacer les séances",
          hint: "Les séances importées, ce qui est retiré du classement et les conversations avec l'assistant. Le barème, les exercices et les poids de corps restent.",
        },
        bodyweights: {
          label: "Effacer les séances et les poids de corps",
          hint: "Les séances, ce qui est retiré du classement, les conversations avec l'assistant et tous les poids de corps.",
        },
        data: {
          label: "Effacer toutes les données",
          hint: "Tout sauf le compte et la clé API : il faudra réimporter les fichiers de référence.",
        },
        everything: {
          label: "Tout effacer, compte compris",
          hint: "Le site revient à la première visite. Un nouveau code s'affiche dans les journaux du serveur.",
        },
      },
      submit: "Effacer",
      noChoice: "Choisissez ce qu'il faut effacer.",
      erased: {
        workouts: "Séances effacées.",
        bodyweights: "Séances et poids de corps effacés.",
        data: "Toutes les données sont effacées. Le compte reste.",
      },
    },
  },
  /** The export page and the document it prepares, which never shows a rank. */
  export: {
    title: "Exporter mes performances",
    eyebrow: "Paramètres",
    back: "Retour aux paramètres",
    parts: {
      legend: "Contenu",
      bests: "Meilleures performances",
      evolution: "Évolution des performances",
      sessions: "Séances",
      records: "Records",
      bodyweight: "Poids de corps",
    },
    /** Under "Sessions", when some sets are taken out of the ranking. */
    removed: "Inclure les séries retirées du classement",
    /** Under "Performance over time". */
    charts: "Graphiques",
    tables: "Tableaux",
    period: {
      legend: "Période",
      "1m": "1 mois",
      "3m": "3 mois",
      "1y": "1 an",
      all: "Tout",
      custom: "Personnalisé",
      from: "Du",
      to: "Au",
    },
    exercises: {
      legend: "Exercices",
      hint: "Décochez un muscle pour retirer tous ses exercices, ou ouvrez-le pour en choisir.",
      /** The group of exercises the catalog does not know. */
      other: "Autres exercices",
      count: (n: number) => plural(n, "exercice", "exercices"),
    },
    name: {
      label: "Nom affiché",
      hint: "Facultatif : laissé vide, le document ne porte aucun nom.",
    },
    submit: "Préparer le document",
    /** The printable page: the document, and above it what only the screen shows. */
    doc: {
      title: "Performances",
      /** With the name typed on the export page. */
      titleWith: (name: string) => `Performances · ${name}`,
      edit: "Modifier les choix",
      print: "Imprimer / PDF",
      printHint:
        "Dans la fenêtre d'impression, choisissez « Enregistrer au format PDF ».",
      all: "Toutes les séances",
      between: (from: string, to: string) => `Du ${from} au ${to}`,
      since: (from: string) => `Depuis le ${from}`,
      until: (to: string) => `Jusqu'au ${to}`,
      noParts: "Aucune partie cochée : modifiez les choix pour en cocher une.",
      empty: "Rien sur cette période.",
      /** In place of a chart, for an exercise done once in the period. */
      single: (date: string) =>
        `Une seule séance sur cette période, le ${date}.`,
      exercise: "Exercice",
      best: "Meilleure performance",
      date: "Date",
      performance: "Performance",
      record: "Record",
      previous: "Avant",
      /** The best before a record: "75 kg (estimated 1RM) on 03/11/2026". */
      previousValue: (value: string, date: string) => `${value} le ${date}`,
      weight: "Poids",
      kg: (kg: string) => `${kg} kg`,
    },
  },
  home: {
    title: "Classement",
    // An empty state: a sentence, then a button to the Data page.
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
    /** "21 Points to Silver 2", with the points emphasised. */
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
    /** The exercise search; the script fills `{n}` in the count. */
    search: {
      label: "Chercher un exercice",
      placeholder: "Chercher un exercice…",
      clear: "Effacer la recherche",
      one: "1 exercice",
      many: "{n} exercices",
      none: "Aucun exercice trouvé",
    },
    /** In a muscle card, for an exercise with no set in the window. */
    unrankedRow: "Non classé",
    outOfWindow: (days: number, date: string) =>
      `Aucune série depuis ${String(days)} jours · dernière le ${date}`,
    /** The same, in the list of unranked exercises. */
    outOfWindowReason: (days: number, date: string) =>
      `aucune série depuis ${String(days)} jours (dernière le ${date})`,
    unknown: (count: number) => `Exercices inconnus (${String(count)})`,
    // The link to the exercise names screen sits between the two parts.
    unknownHint: {
      before:
        "Ces exercices ne sont reliés à aucun exercice connu, donc ils ne sont pas classés. Pour les classer, associez-les dans ",
      link: "Noms d'exercices",
      after: ", sur la page Données.",
    },
    /** `incomplete`: the exercise's standard is a draft, with fewer than two rows. */
    reason: (reason: UnrankedReason, incomplete = false): string => {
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
        case "bodyweight_unknown_on_set_date":
          return "aucun poids de corps connu ce jour-là";
        case "bodyweight_unknown_on_rank_date":
          return "aucun poids de corps connu à cette date";
        case "mapping_uncertain":
          return `correspondance avec le standard : ${mappingNames[reason.mapping]}`;
        case "no_standard":
          return incomplete ? "standard incomplet" : "aucun standard de force";
      }
    },
  },
  history: {
    title: "Évolution des rangs",
    /** Under the charts, when the current ranks use a weight entered since. */
    weightGap: (
      chartKg: string,
      chartDate: string,
      latestKg: string,
      latestDate: string,
    ) =>
      `Le graphique classe chaque séance avec le poids de ce jour-là (${chartKg} kg le ${chartDate}). Les rangs actuels utilisent le dernier poids, ${latestKg} kg le ${latestDate}.`,
    chartLabel: (name: string, count: number, from: string, to: string) =>
      `${name} : ${from}, puis ${to} après ${String(count)} séance${count > 1 ? "s" : ""}.`,
    singleLabel: (name: string, rank: string) =>
      `${name} : ${rank}, une seule séance.`,
    /** Points mark on the axis of a chart showing a single rank. */
    mark: (n: number) => `${String(n)} pts`,
    since: (date: string) => `Depuis le ${date}`,
    sinceSession: (date: string) => `Depuis la séance du ${date}`,
    /** "+20 Points", "−5 Points" or "Stable". */
    change: (n: number) =>
      n === 0 ? "Stable" : `${n > 0 ? "+" : "−"}${points(Math.abs(n))}`,
    single: (date: string) =>
      `Une seule séance pour l'instant, au ${date}. La courbe apparaîtra après la prochaine.`,
    /** A muscle's exercises under its chart: the change at the exercise's last session. */
    trend: {
      /** "+32 pts", "−5 pts" or "=". */
      change: (n: number) =>
        n === 0 ? "=" : `${n > 0 ? "+" : "−"}${String(Math.abs(n))} pts`,
      sessions: (after: string, before: string) =>
        `Séance du ${after} vs ${before}`,
      single: "Une seule séance",
    },
    /** The "Compare" part: every muscle on one chart, or one muscle and its exercises. */
    compare: {
      pane: "Comparer",
      /** Rank and points in the chart box: "Silver 2 · 23 pts". */
      score: "{rank} · {points} pts",
      chartAll: "Tous les muscles et le rang global",
      chartMuscle: (muscle: string) => `${muscle} et ses exercices`,
      /** "+389 pts since 03/11": the change at the exercise's last session. */
      since: (change: string, date: string) => `${change} depuis le ${date}`,
      /** Above the rows of a muscle's exercises, by the device's main input. */
      hint: {
        mouse:
          "Pointer un exercice pour le voir sur la courbe, cliquer pour ouvrir sa page",
        touch:
          "Toucher un exercice pour le voir sur la courbe, puis à nouveau pour ouvrir sa page",
      },
      /** Last line of the chart box, by the input in use. */
      open: {
        exercise: {
          mouse: "Cliquer pour ouvrir l'exercice",
          touch: "Toucher à nouveau pour ouvrir l'exercice",
          key: "Entrée pour ouvrir l'exercice",
        },
        muscle: {
          mouse: "Cliquer pour voir ses exercices",
          touch: "Toucher à nouveau pour voir ses exercices",
          key: "Entrée pour voir ses exercices",
        },
      },
    },
    /** The "Ahead" part: the rank if the next session comes later. */
    future: {
      show: "Afficher",
      history: "Historique",
      future: "À venir",
      eyebrow: "Si la prochaine séance ne bat aucun record",
      legend: `Trait plein : les ${String(WINDOW_DAYS)} derniers jours. Pointillés : votre rang général selon la date de votre prochaine séance.`,
      /** First line of the session box on a dashed step. */
      tipDate: (date: string) => `Prochaine séance le ${date}`,
      tipNone: "Si elle ne bat aucun record",
      listTitle: "Si votre prochaine séance est…",
      listHint:
        "Rang général si elle ne bat aucun record, et ce qui le fait bouger.",
      /** Dates written short: "29 Nov". */
      before: (date: string) => `avant le ${date}`,
      on: (date: string) => `le ${date}`,
      span: (from: string, to: string) => `du ${from} au ${to}`,
      from: (date: string) => `à partir du ${date}`,
      unranked: "Non classé",
    },
    /** Text of the session box, filled in the browser: `{n}`, `{rank}`… are holes. */
    tip: {
      sets: ["{n} série", "{n} séries"],
      exercises: ["{n} exercice", "{n} exercices"],
      score: "{rank} · {points}",
      exercise: "{name} · {sets}",
      gain: "+{n} pts",
      loss: "−{n} pts",
      same: "Stable",
      rankUp: "Rang supérieur · +{n} pts",
      rankDown: "Rang inférieur · −{n} pts",
      first: "Première séance",
      none: "Aucun exercice de ce muscle",
      more: ["+ {n} autre", "+ {n} autres"],
      withShare: "{line} · {share}",
      fresh: "nouveau",
      causes: {
        left: `sorti des ${String(WINDOW_DAYS)} jours`,
        worse: `meilleure série sortie des ${String(WINDOW_DAYS)} jours`,
        weight: "nouveau poids de corps",
        better: "meilleure série",
      },
      open: {
        mouse: "Cliquer pour ouvrir la séance",
        touch: "Toucher à nouveau pour ouvrir la séance",
        key: "Entrée pour ouvrir la séance",
      },
    },
  },
  sessions: {
    title: "Séances",
    previous: "Mois précédent",
    next: "Mois suivant",
    empty: "Aucune séance ce mois-ci.",
    /** Column heads of the calendar, Monday first: letter and full name. */
    weekdays: [
      ["L", "lundi"],
      ["M", "mardi"],
      ["M", "mercredi"],
      ["J", "jeudi"],
      ["V", "vendredi"],
      ["S", "samedi"],
      ["D", "dimanche"],
    ] as const,
    /** "2 sessions · 10:12 and 18:30", for a day with several workouts. */
    workouts: (count: number, times: readonly string[]) =>
      times.length === 0
        ? `${String(count)} séances`
        : `${String(count)} séances · ${times.slice(0, -1).join(", ")}${times.length > 1 ? " et " : ""}${times.at(-1) ?? ""}`,
    records: (count: number) => plural(count, "record", "records"),
    exercises: (count: number) => plural(count, "exercice", "exercices"),
    sets: (count: number) => plural(count, "série", "séries"),
    /** The overall change since the previous session, worded as in the chart box. */
    change: (points: number | undefined, move: "up" | "down" | "same") => {
      if (points === undefined) return "Première séance";
      const text = `${points < 0 ? "−" : "+"}${String(Math.abs(points))} pts`;
      if (move === "up") return `Rang supérieur · ${text}`;
      if (move === "down") return `Rang inférieur · ${text}`;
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
      until: (deadline: string) =>
        `Revenez avant le ${deadline} pour la garder`,
      next: "Compte jusqu'à votre prochaine séance",
      out: "Ne compte plus",
    },
    /** In a calendar day without an overall rank. */
    noRank: "–",
    unranked: "Non classé",
    /** Under an exercise of a day page that no mapping links to a known exercise. */
    unknownExercise: "Non classé · exercice inconnu",
    /** After an exercise's points on a day page: what they count for. */
    shareOverall: "général",
    shareMuscle: "muscle",
    /** Read aloud for a calendar day with a session. */
    dayLabel: (rank: string | undefined, change: string) =>
      rank === undefined ? `séance, non classée` : `séance, ${rank}, ${change}`,
    back: "Retour aux séances",
    muscles: "Muscles",
    exercisesTitle: "Exercices",
    others: "Autres changements",
    /** Heading of each workout, on a day with several. */
    workout: (time: string | undefined) =>
      time === undefined ? "Séance sans heure" : `Séance de ${time}`,
    record: (value: string, previous: string) =>
      `Record : ${value} (avant ${previous})`,
    /** Taking sets and workouts out of the ranking, or putting them back. */
    edit: {
      start: "Modifier le classement",
      hint: "Décochez une série ou une séance pour la retirer du classement, cochez-la pour l'y remettre. Rien n'est supprimé.",
      workout: "Compter cette séance",
      set: "Compter cette série",
      cancel: "Annuler",
      save: "Enregistrer",
    },
  },
  records: {
    title: "Records",
    intro:
      "Un record bat la meilleure performance de toutes les séances précédentes du même exercice. Le rang « avant » est celui de la séance précédente.",
    none: "Aucun record pour l'instant : il faut une séance qui bat une séance précédente du même exercice.",
    latestNone: (date: string) =>
      `Aucun record à la dernière séance, le ${date}.`,
    latest: (shown: number) =>
      `Les ${String(shown)} dernières séances avec un record.`,
    before: (value: string, date: string) => `avant : ${value} le ${date}`,
    groupBy: "Grouper par",
    bySession: "Séance",
    byMuscle: "Muscle",
    latestTitle: "Dernière séance avec record",
    previous: "Records précédents",
    count: (n: number) => `${String(n)} record${n > 1 ? "s" : ""}`,
    newRank: "Nouveau rang",
    noRank: "Sans rang",
    /** Read by screen readers in place of the arrow. */
    rankBefore: "Rang avant :",
    rankAfter: ", après :",
  },
  exercise: {
    /** The arrow back to the previous page, or to the ranking without one. */
    back: "Retour",
    current: "Rang actuel",
    unranked: "Non classé",
    stronger: (percent: number) => `Plus fort que ~${String(percent)} %`,
    best: "Meilleure performance",
    on: (date: string) => `le ${date}`,
    /** Follows a load, which is an estimated one-repetition maximum. */
    estimated: "(1RM estimé)",
    notInWindow: (days: number) =>
      `Aucune série dans les ${String(days)} derniers jours, donc pas de rang pour l'instant.`,
    /** Under it: the rank at the exercise's last session, as its chart gives it. */
    lastRank: (date: string, rank: string) =>
      `Dernier rang, au ${date} : ${rank}`,
    sessions: "Séances",
    /** Heading of the chart of the performance each rank needs. */
    needed: "Ce qu'il faut pour chaque rang",
    /** Beside the current performance on that chart: "Bronze 3 · 4", the rank alone at the top. */
    neededRank: (rank: string, points?: number) =>
      points === undefined ? rank : `${rank} · ${String(points)}`,
    /** Under that chart: "Next rank: Silver 1 at 12.3 kg". */
    nextRank: (rank: string, value: string) =>
      `Prochain rang : ${rank} à ${value}`,
    /** In the box of a column of that chart. */
    neededFrom: (value: string) => `À partir de ${value}`,
    reached: "Atteint",
    toGo: (value: string) => `+${value}`,
    /** Name of that chart, read by screen readers. */
    neededLabel: (name: string, first: string, top: string, value: string) =>
      `${name} : performance nécessaire pour chaque rang, de ${first} à ${top}${value === "" ? "" : ` (${value})`}`,
    /** The two links above the charts of a ranked exercise. */
    chartSwitch: {
      label: "Graphique",
      rank: "Rang",
      performance: "Performance",
    },
    /** Read by screen readers after the set that gives the session its rank. */
    bestSet: "(meilleure série)",
    /** The box shown over a set: the rank it gives alone, then its estimated maximum. */
    setBox: {
      eyebrow: "Rang de cette série",
      estimate: {
        "1rm": (kg: string) => `1RM estimé : ${kg} kg`,
        reps: (reps: string) => `Max estimé : ${reps} rép.`,
      },
      /** Last line of the box, when the set opens the calculator: one per input. */
      open: {
        mouse: "Cliquer pour ouvrir le calculateur",
        touch: "Toucher à nouveau pour ouvrir le calculateur",
        key: "Entrée pour ouvrir le calculateur",
      },
    },
    latest: (shown: number) => `Les ${String(shown)} plus récentes.`,
    noSessions: "Aucune série enregistrée pour cet exercice.",
    editHint:
      "Décochez une série pour la retirer du classement, cochez-la pour l'y remettre. Rien n'est supprimé.",
    calculate: "Calculer pour cet exercice",
    reps: (n: number) => `${String(n)} rép.`,
    rir: (n: string) => `RIR ${n}`,
    emptySet: "Série sans valeur",
    /** Beside a load the ranking counts differently, such as plates plus the bar. */
    entered: (load: string) => `(${load} kg saisi)`,
    /** Name of the performance chart, read by screen readers. */
    performanceLabel: (
      name: string,
      count: number,
      first: string,
      last: string,
    ) => `${name} : ${String(count)} séances, de ${first} à ${last}`,
    /** Change since the previous session in the box of the performance chart. */
    gain: (value: string) => `+${value}`,
    loss: (value: string) => `−${value}`,
  },
  /** Sets, workouts, exercises and muscles taken out of the ranking, or put back. */
  marks: {
    unranked: "Non classé",
    /** A workout taken out. */
    unrankedWorkout: "Non classée",
    /** What a thing taken out would be worth: "Silver 1 · 40 pts if counted". */
    ifCounted: (rank: string, points?: number) =>
      `${points === undefined ? rank : `${rank} · ${String(points)} pts`} si compté`,
    /** The same, after "Unranked" on one line. */
    unrankedIfCounted: (rank: string, points?: number) =>
      `Non classé · ${points === undefined ? rank : `${rank} · ${String(points)} pts`} si compté`,
    /** The reason in the list of unranked exercises. */
    removed: "retiré du classement",
    /** Beside a set. */
    setOut: "Retirée à la main",
    setBack: "Remise à la main",
    setByWorkout: (time: string | undefined) =>
      time === undefined
        ? "Retirée avec la séance"
        : `Retirée avec la séance de ${time}`,
    setByExercise: "Retirée avec l'exercice",
    setByMuscle: (muscle: string) => `Retirée avec le muscle ${muscle}`,
    /** Beside an exercise. */
    exerciseOut: "Retiré à la main",
    exerciseBack: "Remis à la main",
    exerciseByMuscle: (muscle: string) => `Retiré avec le muscle ${muscle}`,
    exerciseBySets: "Séries retirées",
    /** Beside a muscle. */
    muscleOut: "Retiré à la main",
    muscleByExercises: "Exercices retirés",
    /** Beside a workout taken out. */
    workoutOut: "Retirée du classement",
    /** The card of the settings with one switch per muscle. */
    settings: {
      title: "Classement",
      hint: "Retirer un muscle le retire du classement avec tous ses exercices, sans rien supprimer. Les séries et les exercices se retirent depuis leur page.",
      counted: "Compté",
      out: "Retiré",
      /** Read by screen readers on the switch. */
      label: (muscle: string) => `Compter le muscle ${muscle}`,
    },
    /** The button of an exercise page. */
    takeOut: "Retirer du classement",
    putBack: "Remettre dans le classement",
    /** The confirmation shown before a change of marks is saved. */
    preview: {
      title: "Confirmer le changement",
      asked: "Ce que vous changez",
      workout: (date: string, time: string | undefined, back: boolean) =>
        `Séance du ${date}${time === undefined ? "" : ` à ${time}`} : ${back ? "remise dans le classement" : "retirée du classement"}`,
      exercise: (name: string, effect: "out" | "back" | "withMuscle") =>
        `Exercice ${name} : ${effect === "out" ? "retiré du classement" : effect === "back" ? "remis dans le classement" : "retiré avec son muscle"}`,
      muscle: (name: string, back: boolean) =>
        `Muscle ${name} : ${back ? "remis dans le classement" : "retiré du classement"}, avec tous ses exercices`,
      set: (
        exercise: string,
        date: string,
        text: string,
        effect: "out" | "back",
      ) =>
        `${exercise}, série ${text} du ${date} : ${effect === "out" ? "retirée du classement" : "remise dans le classement"}`,
      out: "Séries qui ne compteront plus",
      back: "Séries qui compteront à nouveau",
      group: (exercise: string, count: number, dates: readonly string[]) =>
        `${exercise} : ${plural(count, "série", "séries")} (${dates.length > 3 ? `${dates.slice(0, 3).join(", ")} et ${plural(dates.length - 3, "autre date", "autres dates")}` : dates.join(", ")})`,
      noSet:
        "Aucune série ne change d'état : ce qu'elles suivaient donne déjà ce résultat.",
      why: "Une série retirée ne compte plus pour aucun rang, comme si elle n'avait jamais été enregistrée. Elle reste visible, grisée, et peut être remise à tout moment.",
      cleared: (count: number) =>
        `${plural(count, "élément remis", "éléments remis")} à la main en dessous ${count < 2 ? "suivra" : "suivront"} de nouveau ce changement : retirer ou remettre une séance, un exercice ou un muscle annule ce qui avait été remis à la main dedans. Ce qui avait été retiré à la main reste retiré.`,
      current: "Rangs actuels",
      currentSame: "Les rangs actuels ne changent pas.",
      onlyOld: (days: number) =>
        `Les séries concernées ont plus de ${String(days)} jours : seuls les ${String(days)} derniers jours comptent pour les rangs actuels. Seul l'historique change.`,
      othersSame: "Les autres rangs actuels ne changent pas.",
      history: "Historique du rang global",
      historySame: "L'historique ne change pas.",
      historyWhy: (days: number) =>
        `Le rang de chaque date est calculé avec les séries des ${String(days)} jours qui la précèdent, donc une série peut changer plusieurs dates.`,
      historyMore: (count: number) =>
        `Et ${plural(count, "autre date", "autres dates")}.`,
      noPoint: "pas de point ce jour-là",
      overall: "Rang global",
      nothing: "Rien ne change : tout est déjà dans cet état.",
      confirm: "Confirmer",
      cancel: "Annuler",
    },
  },
  calculator: {
    title: "Calculer un rang",
    intro:
      "Le rang qu'une série donnerait aujourd'hui, avec les mêmes calculs que le classement.",
    exercise: "Exercice",
    mode: "Saisie",
    modes: { sets: "Charge × reps", e1rm: "e1RM" },
    labels: {
      load: "Charge (kg)",
      added: "Lest (kg)",
      reps: "Répétitions",
      effort: "Effort",
      e1rm: "e1RM (kg)",
      duration: "Durée (secondes)",
      bodyweight: "Poids de corps (kg)",
    },
    unit: "Unité de l'effort",
    units: { rir: "RIR", rpe: "RPE" },
    /** Names of the − and + buttons beside each field, read by screen readers. */
    stepDown: {
      load: "Diminuer la charge",
      added: "Diminuer le lest",
      reps: "Diminuer les répétitions",
      effort: "Diminuer l'effort",
      e1rm: "Diminuer l'e1RM",
      duration: "Diminuer la durée",
      bodyweight: "Diminuer le poids de corps",
    },
    stepUp: {
      load: "Augmenter la charge",
      added: "Augmenter le lest",
      reps: "Augmenter les répétitions",
      effort: "Augmenter l'effort",
      e1rm: "Augmenter l'e1RM",
      duration: "Augmenter la durée",
      bodyweight: "Augmenter le poids de corps",
    },
    hints: {
      added: (kg: string, equipment: string) =>
        `${kg} kg de ${equipment} sont ajoutés à la charge.`,
      noAdded: "Vide ou 0 : sans lest.",
      rir: "Répétitions en réserve, de 0 à 10. Vide : jusqu'à l'échec (RIR 0).",
      rpe: "De 0 à 10, RPE = 10 − RIR. Vide : jusqu'à l'échec (RPE 10).",
      e1rm: "Charge totale comparable, calculée par le site à partir d'une série : pas un max testé.",
      bodyweight: (kg: string) => `Celui du profil : ${kg} kg.`,
      noBodyweight: "Aucun poids enregistré dans les paramètres.",
    },
    submit: "Calculer",
    errorTitle: "Vérifiez ces champs :",
    errors: {
      required: (field: string) => `${field} : obligatoire.`,
      number: (field: string) => `${field} : un nombre, comme 82,5.`,
      range: (field: string, min: string, max: string) =>
        `${field} : entre ${min} et ${max}.`,
      whole: (field: string) => `${field} : un nombre entier.`,
      half: (field: string) => `${field} : par pas de 0,5.`,
    },
    /** Under a field whose out-of-range value was set back to a limit. */
    clamped: (value: string, bound: "min" | "max") =>
      `Ramené à ${value}, le ${bound === "max" ? "maximum" : "minimum"}.`,
    /** Under the effort field, when the typed effort ranks as the cap (RIR 4, RPE 6). */
    capped: {
      rir: (cap: string) =>
        `Compte comme RIR ${cap} : au-delà, le classement ne fait pas de différence.`,
      rpe: (cap: string) =>
        `Compte comme RPE ${cap} : en dessous, le classement ne fait pas de différence.`,
    },
    eyebrow: "Rang de cette série",
    next: (rank: string, at: string, missing: string) => ({
      label: "Prochain palier : ",
      rank,
      rest: ` à ${at} (+${missing})`,
    }),
    best: (date: string) => `Votre meilleure série du ${date}.`,
    restore: (date: string) => `Revenir à votre meilleure série du ${date}`,
    bestConverted: (date: string, logged: string, today: string) =>
      `Votre meilleure série du ${date} : ${logged} kg saisis alors, soit ${today} kg avec la règle de charge d'aujourd'hui.`,
    bodyweightChanged: (kg: string) =>
      `Différent du profil : le classement du site utilise ${kg} kg.`,
    tiers: "Paliers de cet exercice",
    /** Spoken name of a row of the tiers, which puts its value in the form. */
    tryTier: (rank: string, value: string) => `Essayer ${rank} : ${value}`,
    /** Last line of the box of a chart column that fills the field: one per input. */
    pressTier: {
      mouse: "Cliquer pour essayer ce palier",
      touch: "Toucher à nouveau pour essayer ce palier",
      key: "Entrée pour essayer ce palier",
    },
    notes: {
      title: "Comment c'est calculé",
      epley:
        "1RM estimé = charge × (1 + (reps + RIR) / 30), la formule d'Epley. RIR vide : 0, jusqu'à l'échec.",
      comparison:
        "Il sert à se comparer, pas à connaître votre vrai max : au-delà d'environ 10 répétitions, il surestime de plus en plus.",
      reps: "Max estimé = répétitions + RIR. RIR vide : 0, jusqu'à l'échec.",
      rirCap: (max: number) =>
        `Un RIR au-delà de ${String(max)} compte comme ${String(max)}.`,
      added:
        "Avec un lest : la formule d'Epley est appliquée au poids de corps plus le lest, puis ramenée en répétitions au poids du corps.",
      time: "Secondes tenues jusqu'à ce que la position casse. Une durée fixe compte comme un minimum.",
      percentile:
        "Plus fort que ~X % : part estimée des pratiquants que cette performance dépasse, d'après les seuils chargés sur ce site.",
    },
    tiersFor: {
      sets: (reps: number, effort: string) =>
        `Charge minimale pour ${plural(reps, "répétition", "répétitions")} à ${effort}, arrondie aux 0,5 kg supérieurs.`,
      e1rm: "e1RM minimal, arrondi aux 0,5 kg supérieurs.",
      reps: (effort: string, added: string | undefined) =>
        added === undefined
          ? `Répétitions minimales à ${effort}.`
          : `Répétitions minimales avec ${added} kg de lest, à ${effort}.`,
      time: "Durée minimale.",
    },
    unreachable: "Hors d'atteinte",
    noExercises:
      "Aucun exercice ne peut être classé : il manque les standards de force de l'instance.",
  },
  import: {
    title: "Données",
    workouts: {
      title: "Séances",
      help: "Un export CSV de Hevy, ou un fichier CSV au format Liftrank, une ligne par série. Un nouveau fichier peut recouvrir le précédent : seules les séries nouvelles ou modifiées changent.",
      file: "Fichier CSV (Hevy ou Liftrank)",
      drop: "Déposez un fichier CSV ici",
      dropHint: "Un export Hevy ou un fichier Liftrank",
      choose: "Choisir un fichier",
      takeOut: (file: string) => `Retirer ${file} de l'envoi`,
      submit: "Importer les séances",
    },
    reference: {
      title: "Données de référence",
      help: "Chaque fichier contient une partie des données de référence. Envoyez-en un ou plusieurs : chacun remplace seulement sa partie, les autres restent tels quels.",
      /** The file field, named for screen readers and shown without the live script. */
      files: "Fichiers CSV et JSON",
      drop: "Déposez des fichiers ici",
      dropHint:
        "Depuis n'importe quel dossier, en autant de fois que nécessaire",
      choose: "Choisir des fichiers",
      submit: "Charger les fichiers",
      /** The button once files are picked; the live script puts the count in `{n}`. */
      submitOne: "Charger 1 fichier",
      submitMany: "Charger {n} fichiers",
      required: "Obligatoire",
      optional: "Facultatif",
      /** Badge of a picked file, until it is sent. */
      picked: "Nouveau",
      waiting: "En attente d'envoi",
      takeOut: (file: string) => `Retirer ${file} de l'envoi`,
      notLoaded: "Pas chargé",
      missing: "Pas chargé : le classement en a besoin",
      updated: "Mis à jour",
      refused: "Refusé",
      refusedKept: "Refusé, la version enregistrée reste.",
      refusedNone: "Refusé.",
      /** Picked files whose name is not a reference file; `{names}` is filled in by the live script. */
      unknownPicked: "{names} : nom de fichier inconnu, laissé de côté.",
      dismiss: "Fermer",
      remove: "Supprimer",
      /** Its weights are only removed on the settings page. */
      settings: "Paramètres",
      download: "Télécharger",
      profileNote: "S'ajoute aux poids de la page Paramètres",
      pairNote: (other: string) => `Va avec ${other}`,
      parts: {
        exercises: {
          title: "Exercices",
          count: (n: number) => plural(n, "exercice", "exercices"),
        },
        exerciseNames: {
          title: "Noms d'exercices",
          count: (n: number) => plural(n, "nom", "noms"),
        },
        loadRules: {
          title: "Règles de charge",
          count: (n: number) => plural(n, "règle", "règles"),
        },
        emptyWeights: {
          title: "Poids à vide",
          count: (n: number) => plural(n, "équipement", "équipements"),
        },
        standards: {
          title: "Standards de force",
          count: (n: number) => plural(n, "standard", "standards"),
        },
        percentileAnchors: {
          title: "Percentiles des niveaux",
          count: (n: number) => plural(n, "valeur", "valeurs"),
        },
        scale: {
          title: "Échelle des rangs",
          count: (n: number) => plural(n, "rang", "rangs"),
        },
        profile: { title: "Poids de corps" },
      },
      /** After a load: how many files were saved and refused. */
      summary: (loaded: number, refused: number) =>
        refused === 0
          ? `${plural(loaded, "fichier chargé", "fichiers chargés")}.`
          : `${plural(loaded, "fichier chargé", "fichiers chargés")}, ${plural(refused, "refusé", "refusés")}. Le reste n'a pas changé.`,
      weightsDetail: (added: number, replaced: number) =>
        `${plural(added, "poids ajouté", "poids ajoutés")}, ${plural(replaced, "remplacé", "remplacés")}`,
      fileLoaded: (file: string, detail: string) => `${file} : ${detail}`,
      /** Beside a file whose conflict took one side whole, after "Apply". */
      editAfter: (file: string) => `Modifier ${file}`,
      fileRefused: (file: string, kept: boolean) =>
        `${file} : refusé${kept ? ", la version enregistrée reste" : ""}.`,
      confirmPair:
        "thresholds.csv et percentile-anchors.json vont ensemble : les deux seront supprimés, et plus aucun exercice ne sera classé.",
      confirmRemove: "Supprimer les deux",
      confirmNames:
        "exercise-names.csv sera supprimé : plus aucun nom de vos séances ne sera associé à un exercice, et aucune série ne sera classée.",
      confirmRemoveOne: "Supprimer",
      cancel: "Annuler",
      removed: (file: string) => `${file} supprimé.`,
      removedPair: "thresholds.csv et percentile-anchors.json supprimés.",
      notRemovable: "Ce fichier ne peut pas être supprimé ici.",
    },
    /** Above the sets with a ranking mark whose values the import changed. */
    toCheck:
      "À vérifier : ces séries ont une marque de classement et l'import a changé leurs valeurs. La marque reste sur la série ; ouvrez la séance pour la garder ou la changer.",
    /** "Bench Press (Barbell), 03/03/2026 at 18:30: stays unranked, changed from 60 kg × 5 to 100 kg × 5". */
    markedChange: (
      exercise: string,
      date: string,
      time: string | undefined,
      counted: boolean,
      before: string,
      after: string,
    ) =>
      `${exercise}, ${date}${time === undefined ? "" : ` à ${time}`} : ${counted ? "reste remise à la main" : "reste non classée"}, passée de ${before} à ${after}`,
    imported: (added: number, updated: number, unchanged: number) =>
      `Import terminé : ${plural(added, "série ajoutée", "séries ajoutées")}, ${plural(updated, "modifiée", "modifiées")}, ${plural(unchanged, "déjà à jour", "déjà à jour")}.`,
    unmapped:
      "Exercices inconnus, hors du classement tant qu'aucune ligne de exercise-names.csv ne les associe :",
    seeRanking: "Voir le classement",
    /** The label of a pressed import button until the answer comes. */
    busy: "Import en cours…",
    workoutsFailed:
      "Le fichier n'a pas pu être importé. Rien n'a changé. Détails :",
    noFile: "Choisissez au moins un fichier.",
    tooLarge: "Envoi trop volumineux : 32 Mo au maximum.",
    unexpected: (name: string) => `${name} : nom de fichier inattendu`,
    bodyweights: {
      title: "Poids de corps de profile.json",
      added: "Ajoutés :",
      replaced: "Remplacent un poids déjà enregistré :",
      line: (date: string, kg: string) => `${day(date)} : ${kg} kg`,
      replacedLine: (date: string, from: string, to: string) =>
        `${day(date)} : ${from} kg → ${to} kg`,
      confirm: "Confirmer l'import",
      cancel: "Annuler",
      conflict:
        "Ces poids remplaceraient des poids déjà enregistrés. Rien n'a changé. Pour les remplacer, cochez « Remplacer ces poids » et choisissez de nouveau les fichiers :",
      replace: "Remplacer ces poids",
    },
    /** The merge of files loaded before with the saved data and its hand edits. */
    merge: {
      title: "Fusionner les fichiers",
      intro:
        "Ces fichiers ont déjà été chargés. Chaque changement est réglé sur son résultat automatique ; changez-le si besoin. Rien n'est enregistré avant « Appliquer ».",
      missing: "Choisissez un côté pour chaque point marqué.",
      file: "Fichier",
      yours: "Vos données",
      lines: "Ligne par ligne",
      last: (value: string) => `Dernier fichier chargé : ${value}`,
      conflict: "Conflit : les deux côtés ont changé.",
      blockHint:
        "Pour mélanger les deux, choisissez un côté, puis modifiez-le après « Appliquer ».",
      same: (value: string) => `Même valeur des deux côtés : ${value}`,
      empty: "(vide)",
      noRow: "(pas de ligne)",
      keep: "Garder",
      identical: "Identique des deux côtés",
      thresholdsAnchors:
        "Standards et percentiles (le nombre de niveaux change)",
      weights: "Poids de corps",
      cancel: "Annuler",
      apply: "Appliquer",
      busy: "Enregistrement…",
    },
    /** The screens that edit a reference file by hand, opened by "Edit". */
    edit: {
      back: "Données",
      modify: "Modifier",
      add: "+ Ajouter",
      save: "Enregistrer",
      cancel: "Annuler",
      delete: "Supprimer",
      busy: "Enregistrement…",
      usedBy: "Utilisé par",
      unused: "Rien ne l'utilise.",
      refused: "Rien n'a été enregistré :",
      exercises: {
        title: "Exercices",
        empty:
          "Aucun exercice. Ajoutez-en un, ou chargez exercises.csv depuis « Données ».",
        newTitle: "Nouvel exercice",
        name: "Nom",
        muscle: "Muscle",
        newMuscleOption: "+ Nouveau muscle",
        newMuscle: "Nouveau muscle",
        standard: "Standard",
        noStandard: "Aucun",
        standardDraft: (key: string) => `${key} (brouillon)`,
        measure: "Mesure",
        measures: {
          "1rm": "1RM",
          reps: "Répétitions",
          time: "Durée",
          cardio: "Cardio",
        },
        mapping: "Correspondance",
        mappings: {
          exact: "Exacte",
          close: "Proche",
          to_verify: "À vérifier",
          to_confirm: "À confirmer",
          none: "Aucune",
        } satisfies Record<MappingStatus, string>,
        saved: (name: string) => `${name} enregistré.`,
        deleted: (name: string) => `${name} supprimé.`,
        problems: {
          nameEmpty: "Donnez un nom à l'exercice.",
          nameTaken: (name: string) => `Un exercice s'appelle déjà ${name}.`,
          muscleEmpty: "Choisissez un muscle, ou tapez le nouveau.",
          standardUnknown: "Choisissez un standard de la liste.",
          measureInvalid: "Choisissez une mesure de la liste.",
          mappingInvalid: "Choisissez une correspondance de la liste.",
          missing: (name: string) => `L'exercice ${name} n'existe plus.`,
        },
        users: {
          names: "Noms d'exercices",
          loadRules: "Règles de charge",
          rule: (from: string, until: string | null) =>
            until === null
              ? `Depuis le ${day(from)}`
              : `Du ${day(from)} au ${day(until)}`,
          marked: "Une marque du classement",
          sets: (n: number) => plural(n, "série", "séries"),
        },
        inUse:
          "Cet exercice est utilisé, il n'a pas été supprimé. Changez d'abord ce qui l'utilise :",
        rename: {
          title: "Renommer l'exercice",
          intro: (from: string, to: string) =>
            `${from} devient ${to}. Ce qui l'utilise passe au nouveau nom :`,
          added: (source: string, from: string, to: string, sets: string) =>
            `Nouveau nom d'exercice ${source} · ${from} → ${to}, pour ${sets} qui écrivent l'ancien nom`,
          confirm: "Renommer",
        },
        remove: {
          title: "Supprimer l'exercice",
          intro: (name: string) => `${name} sera supprimé. Rien ne l'utilise.`,
        },
      },
      names: {
        title: "Noms d'exercices",
        empty:
          "Aucun nom. Ajoutez-en un, ou chargez exercise-names.csv depuis « Données ».",
        unlinked: "À associer",
        unlinkedHint:
          "Ces noms viennent de vos séances et ne mènent à aucun exercice : leurs séries ne sont pas classées.",
        link: "Associer",
        newTitle: "Nouveau nom",
        source: "Source",
        otherSource: "Autre",
        newSource: "Nouvelle source",
        name: "Nom dans l'app",
        exercise: "Exercice",
        sets: (n: number) => plural(n, "série", "séries"),
        saved: (label: string) => `${label} enregistré.`,
        deleted: (label: string) => `${label} supprimé.`,
        problems: {
          sourceEmpty: "Choisissez une source, ou tapez la nouvelle.",
          nameEmpty: "Donnez le nom tel que l'app l'écrit.",
          taken: (label: string, exercise: string) =>
            `${label} mène déjà à ${exercise}.`,
          exerciseUnknown: "Choisissez un exercice de la liste.",
          missing: (label: string) => `Le nom ${label} n'existe plus.`,
        },
        remove: {
          title: "Supprimer le nom",
          intro: (label: string) => `${label} sera supprimé.`,
          sets: (n: number) =>
            n === 1
              ? "1 série est écrite sous ce nom : elle ne mènera plus à aucun exercice et ne sera plus classée."
              : `${String(n)} séries sont écrites sous ce nom : elles ne mèneront plus à aucun exercice et ne seront plus classées.`,
          noSets: "Aucune série n'est écrite sous ce nom.",
        },
      },
      rules: {
        title: "Règles de charge",
        empty:
          "Aucune règle. Ajoutez-en une, ou chargez load-rules.csv depuis « Données ».",
        hint: "Pour chaque série, la première règle de la liste qui couvre sa date compte.",
        newTitle: "Nouvelle règle",
        exercise: "Exercice",
        from: "Du",
        until: "Au",
        untilHint: "Vide : la règle vaut encore aujourd'hui.",
        entry: "Saisie",
        entries: {
          as_entered: "Telle que saisie",
          add_empty_weight: "Ajouter le poids à vide",
          not_comparable: "Non comparable",
        } satisfies Record<LoadEntry["kind"], string>,
        /** The entry of a rule in the list. */
        addsEmpty: (equipment: string) =>
          `Ajouter le poids à vide (${equipment})`,
        notComparable: (comment: string | null) =>
          comment === null ? "Non comparable" : `Non comparable : ${comment}`,
        equipment: "Équipement",
        otherEquipment: "Autre",
        newEquipment: "Nouvel équipement",
        comment: "Commentaire",
        after: "Placer après",
        atStart: "En premier",
        up: "Monter",
        down: "Descendre",
        /** "Squat, from 01/01/2024 to 30/06/2024": a rule in a sentence. */
        label: (exercise: string, from: string, until: string | null) =>
          until === null
            ? `${exercise}, depuis le ${day(from)}`
            : `${exercise}, du ${day(from)} au ${day(until)}`,
        saved: (label: string) => `Règle enregistrée : ${label}.`,
        deleted: (label: string) => `Règle supprimée : ${label}.`,
        stale: "La liste a changé entre-temps : rien n'a été déplacé.",
        problems: {
          exerciseUnknown: "Choisissez un exercice de la liste.",
          fromInvalid: "Donnez la date de début.",
          untilInvalid: "Donnez une date de fin valide, ou laissez vide.",
          untilBeforeFrom: "La fin ne peut pas précéder le début.",
          entryInvalid: "Choisissez une saisie de la liste.",
          equipmentEmpty: "Choisissez un équipement, ou tapez le nouveau.",
          afterUnknown: "Choisissez une règle de la liste.",
          missing:
            "Cette règle a changé ou n'existe plus. Enregistrer l'ajoute comme nouvelle règle.",
        },
        remove: {
          title: "Supprimer la règle",
          intro: (label: string) => `La règle ${label} sera supprimée.`,
          effect:
            "Les séries de ces dates suivront la règle suivante qui les couvre, ou leur charge telle que saisie.",
        },
      },
      weights: {
        title: "Poids à vide",
        empty:
          "Aucun poids à vide. Ajoutez-en un, ou chargez empty-weights.csv depuis « Données ».",
        newTitle: "Nouvel équipement",
        equipment: "Équipement",
        weight: "Poids à vide (kg)",
        kg: (kg: string) => `${kg} kg`,
        rules: (n: number) => plural(n, "règle", "règles"),
        saved: (name: string) => `${name} enregistré.`,
        deleted: (name: string) => `${name} supprimé.`,
        rule: "Règle de charge",
        inUse:
          "Cet équipement est utilisé, il n'a pas été supprimé. Changez d'abord ce qui l'utilise :",
        problems: {
          equipmentEmpty: "Donnez un nom à l'équipement.",
          taken: (name: string) => `L'équipement ${name} existe déjà.`,
          weightInvalid: "Donnez le poids en kg, par exemple 20 ou 7,5.",
          missing: (name: string) => `L'équipement ${name} n'existe plus.`,
        },
        rename: {
          title: "Renommer l'équipement",
          intro: (from: string, to: string) =>
            `${from} devient ${to}. Les règles de charge qui l'utilisent passent au nouveau nom :`,
          confirm: "Renommer",
        },
        remove: {
          title: "Supprimer l'équipement",
          intro: (name: string) =>
            `${name} sera supprimé. Aucune règle ne l'utilise.`,
        },
      },
      standards: {
        title: "Standards de force",
        empty:
          "Aucun standard. Ajoutez-en un, ou chargez thresholds.csv depuis « Données ».",
        newTitle: "Nouveau standard",
        key: "Nom du standard",
        keyHint:
          "Le nom que les exercices utilisent pour ce standard, par exemple bench-press.",
        draft: "Brouillon",
        draftHint:
          "Ce standard compte dans le classement à partir de deux poids de corps. Jusque-là, il reste un brouillon, hors des fichiers.",
        rows: (n: number) => plural(n, "poids", "poids"),
        exercises: (n: number) => plural(n, "exercice", "exercices"),
        exercise: "Exercice",
        rename: "Renommer",
        addRow: "+ Ajouter un poids",
        deleteStandard: "Supprimer le standard",
        rowsTitle: "Seuils par poids de corps",
        noRows: "Aucun poids pour l'instant.",
        rowLine: (bodyweight: string, levels: readonly string[]) =>
          `${bodyweight} kg : ${levels.join(" · ")}`,
        bodyweight: "Poids de corps (kg)",
        level: (n: number) => `Niveau ${String(n)}`,
        levelsHint:
          "Dans la mesure de l'exercice (kg, répétitions ou secondes), du niveau le plus bas au plus haut.",
        noLevels:
          "Le nombre de niveaux n'est pas encore connu : remplissez d'abord les percentiles des niveaux, ou chargez percentile-anchors.json depuis « Données ».",
        fillPercentiles: "Remplir les percentiles",
        rowTitle: (key: string, bodyweight: string) =>
          `${key}, ${bodyweight} kg`,
        newRowTitle: (key: string) => `${key}, nouveau poids`,
        created: (key: string) => `Brouillon ${key} créé. Ajoutez ses poids.`,
        renamed: (key: string) => `Standard renommé ${key}.`,
        rowSaved: (bodyweight: string) => `Poids ${bodyweight} kg enregistré.`,
        rowDeleted: (bodyweight: string) => `Poids ${bodyweight} kg supprimé.`,
        completed: (key: string) =>
          `${key} a deux poids : il compte maintenant dans le classement.`,
        deleted: (key: string) => `${key} supprimé.`,
        inUse:
          "Ce standard est utilisé, il n'a pas été supprimé. Changez d'abord ce qui l'utilise :",
        problems: {
          keyEmpty: "Donnez un nom au standard.",
          taken: (key: string) => `Le standard ${key} existe déjà.`,
          missing: (key: string) => `Le standard ${key} n'existe plus.`,
          rowMissing: (bodyweight: string) =>
            `Le poids ${bodyweight} kg n'existe plus dans ce standard.`,
          bodyweightInvalid:
            "Donnez le poids de corps en kg, plus grand que 0, par exemple 80 ou 82,5.",
          bodyweightTaken: (bodyweight: string) =>
            `Ce standard a déjà une ligne à ${bodyweight} kg.`,
          levelInvalid: (n: number) =>
            `Niveau ${String(n)} : donnez un nombre, 0 ou plus, par exemple 60 ou 62,5.`,
          notRising: (n: number) =>
            `Niveau ${String(n)} : il doit être plus grand que le niveau ${String(n - 1)}.`,
          lastRows:
            "Un standard complet garde au moins deux poids. Ajoutez d'abord un autre poids, ou supprimez le standard entier.",
          draftTaken: (key: string) =>
            `Un standard ${key} est arrivé par un fichier depuis la création de ce brouillon. Renommez le brouillon pour le terminer.`,
        },
        renameForm: {
          title: (key: string) => `Renommer ${key}`,
          confirmTitle: "Renommer le standard",
          intro: (from: string, to: string) =>
            `${from} devient ${to}. Les exercices qui l'utilisent passent au nouveau nom :`,
          confirm: "Renommer",
        },
        remove: {
          title: "Supprimer le standard",
          intro: (key: string, rows: number) =>
            `${key} et ses ${plural(rows, "poids", "poids")} seront supprimés. Aucun exercice ne l'utilise.`,
        },
        removeRow: {
          title: "Supprimer le poids",
          intro: (key: string, bodyweight: string) =>
            `La ligne ${bodyweight} kg de ${key} sera supprimée.`,
        },
      },
      levels: {
        title: "Percentiles des niveaux",
        hint: "Le pourcentage de la population sous chaque niveau des standards, de 0 à 100. « Zéro » est celui d'une performance nulle.",
        start:
          "Aucun percentile. Remplissez « Zéro » et au moins deux niveaux, ou chargez thresholds.csv et percentile-anchors.json depuis « Données ».",
        zero: "Zéro (%)",
        level: (n: number) => `Niveau ${String(n)} (%)`,
        saved: "Percentiles enregistrés.",
        addLevel: "+ Ajouter un niveau",
        deleteLevel: (n: number) => `Supprimer le niveau ${String(n)}`,
        lastLevels:
          "Les standards gardent au moins deux niveaux : le dernier ne peut pas être supprimé.",
        pendingLine: (n: number, filled: number, total: number) =>
          `Niveau ${String(n)} en cours : ${plural(filled, "ligne", "lignes")} sur ${String(total)} ${filled < 2 ? "remplie" : "remplies"}.`,
        fillLevel: (n: number) => `Remplir le niveau ${String(n)}`,
        added: (n: number) =>
          `Niveau ${String(n)} ajouté : le classement compte maintenant ${String(n)} niveaux.`,
        deleted: (n: number) => `Niveau ${String(n)} supprimé.`,
        cancelled: (n: number) => `Niveau ${String(n)} annulé.`,
        dropped: (n: number) =>
          `Niveau ${String(n)} en cours abandonné : le fichier change le nombre de niveaux.`,
        pending: {
          title: (n: number) => `Nouveau niveau ${String(n)}`,
          intro: (n: number) =>
            `Le classement garde ${String(n - 1)} niveaux tant que le niveau ${String(n)} n'est pas rempli dans chaque ligne des standards. Les valeurs remplies sont gardées : vous pouvez finir plus tard.`,
          percentile: (n: number) => `Percentile du niveau ${String(n)} (%)`,
          rowsTitle: "Valeurs par standard",
          rowsHint: (n: number) =>
            `Dans la mesure de l'exercice (kg, répétitions ou secondes), plus grande que celle du niveau ${String(n - 1)}. Une case vide attend.`,
          previous: (n: number, value: string) =>
            `Niveau ${String(n - 1)} : ${value}`,
          noRows: "Aucune ligne de standard pour l'instant.",
          ranksTitle: (n: number) =>
            `Rangs entre Niveau ${String(n - 1)} et Niveau ${String(n)}`,
          ranksHint:
            "Du plus bas au plus haut. Leur couleur, leurs points et leur famille se règlent ensuite dans « Échelle des rangs ».",
          rank: (i: number) => `Rang ${String(i)}`,
          addRank: "+ Ajouter un rang",
          saved: "Valeurs enregistrées.",
          cancel: (n: number) => `Annuler le niveau ${String(n)}`,
        },
        removeLevel: {
          title: (n: number) => `Supprimer le niveau ${String(n)}`,
          intro: (n: number, percentile: string, rows: number) =>
            `Le niveau ${String(n)} (${percentile} %) sera supprimé, avec sa valeur dans ${plural(rows, "ligne", "lignes")} des standards. Le classement passera à ${String(n - 1)} niveaux.`,
          ranks: (names: readonly string[]) =>
            `Les rangs de son écart seront aussi supprimés : ${names.join(", ")}.`,
        },
        cancelLevel: {
          title: (n: number) => `Annuler le niveau ${String(n)}`,
          intro: (n: number, filled: number) =>
            `Le niveau ${String(n)} et ${plural(filled, "valeur remplie", "valeurs remplies")} seront supprimés. Le classement garde ${String(n - 1)} niveaux.`,
        },
        problems: {
          percentile:
            "Donnez un pourcentage de 0 à 100, par exemple 95 ou 97,5.",
          value: (row: string) =>
            `${row} : donnez un nombre, par exemple 160 ou 162,5.`,
          notAbove: (row: string, last: string) =>
            `${row} : la valeur doit être plus grande que ${last}, celle du niveau précédent.`,
          rankTaken: (name: string) =>
            `Le rang ${name} est déjà dans l'échelle.`,
          pending: (n: number) =>
            `Le niveau ${String(n)} est en cours : remplissez-le ou annulez-le d'abord.`,
          stale:
            "Le nombre de niveaux a changé depuis l'ouverture de cette page. Rechargez-la.",
        },
      },
      scale: {
        title: "Échelle des rangs",
        hint: "Du rang le plus haut au plus bas. Touchez un rang pour le modifier.",
        noScale:
          "Aucune échelle. Partez de l'exemple ou de zéro, ou chargez scale.json depuis « Données ».",
        start: {
          example: "Partir de l'exemple",
          exampleHint:
            "Copie l'échelle d'exemple : 25 rangs par percentile, de Iron 1 à Titan.",
          scratch: "Partir de zéro",
          title: "Nouvelle échelle",
          basis: "Type",
          percentile: "Percentiles",
          percentileHint: "Chaque rang couvre une part de la population.",
          level: "Niveaux",
          levelHint:
            "L'écart entre deux niveaux des standards se découpe en rangs.",
          noLevels:
            "Le nombre de niveaux n'est pas encore connu : remplissez d'abord les percentiles des niveaux.",
          first: "Premier rang",
          firstHint:
            "Il couvre toute la population ; les autres rangs s'ajoutent ensuite un par un.",
          zonesHint:
            "Un rang par zone pour commencer ; les autres s'ajoutent ensuite un par un.",
          create: "Créer l'échelle",
          created: "Échelle créée.",
        },
        ceiling: "Plafond",
        ceilingHint:
          "Le percentile qui compte comme le sommet de l'échelle : à partir de lui, on a le rang le plus haut.",
        noCeiling: "Aucun (100 %)",
        levelCeiling: (n: number, percentile: string) =>
          `Niveau ${String(n)} (${percentile} %)`,
        otherCeiling: "Autre valeur",
        otherCeilingLabel: "Plafond (%)",
        ceilingSaved: "Plafond enregistré.",
        total: (total: string, exact: boolean) =>
          exact
            ? `Total : ${total} %`
            : `Total : ${total} %, ramené à 100 % au calcul`,
        percent: (value: string) => `${value} %`,
        topRank: "Rang du sommet",
        topHint:
          "Le rang atteint au dernier niveau des standards. Il se renomme, mais ne se supprime pas.",
        zone: "Zone",
        zoneName: (zone: number) =>
          zone === 0
            ? "Sous le niveau 1"
            : `Entre Niveau ${String(zone)} et Niveau ${String(zone + 1)}`,
        atZoneTop: "En tête de la zone",
        switch: {
          button: "Changer de type",
          title: "Changer de type",
          toLevel:
            "L'échelle passera en niveaux : les parts disparaissent, et chaque rang prend une zone entre deux niveaux des standards.",
          toPercentile:
            "L'échelle passera en percentiles : les zones disparaissent, et chaque rang prend une part de la population.",
          keep: "Les noms, couleurs, points et familles restent.",
          zonesHint:
            "Un seul rang du sommet, et au moins un rang par zone. Dans une zone, les rangs gardent leur ordre.",
          shareOf: (name: string) => `${name} (%)`,
          tooFew: (needed: number) =>
            `Il faut au moins ${String(needed)} rangs pour passer en niveaux : un par zone, plus le rang du sommet.`,
          next: "Continuer",
          confirmIntro: "Chaque rang, avant → après :",
          line: (name: string, before: string, after: string) =>
            `${name} : ${before} → ${after}`,
          confirm: "Changer",
          switched: "Type de l'échelle changé.",
        },
        newTitle: "Nouveau rang",
        name: "Nom",
        share: "Part (%)",
        shareHint: "La part de la population qui a ce rang.",
        color: "Couleur",
        colorOf: (ranks: readonly string[]) => `Couleur de ${ranks.join(", ")}`,
        otherColor: "Autre couleur",
        otherColorLabel: "Couleur choisie",
        noColor: "Aucune",
        dots: "Points",
        autoDots: (n: number) => `Automatique (${String(n)})`,
        family: "Famille",
        noFamily: "Aucune",
        newFamilyOption: "+ Nouvelle famille",
        newFamily: "Nouvelle famille",
        after: "Placer après",
        afterHint: "Dans l'ordre de la liste, du plus haut au plus bas.",
        atTop: "En tête (le plus haut)",
        preview: "Aperçu",
        up: (name: string) => `Monter : ${name}`,
        down: (name: string) => `Descendre : ${name}`,
        saved: (name: string) => `${name} enregistré.`,
        deleted: (name: string) => `${name} supprimé.`,
        remove: {
          title: "Supprimer le rang",
          intro: (name: string) => `${name} sera supprimé de l'échelle.`,
          holders: "Ils ont ce rang à la dernière séance (avant → après) :",
          none: "Aucun muscle ni exercice n'a ce rang aujourd'hui.",
          overall: "Rang global",
          line: (label: string, before: string, after: string) =>
            `${label} : ${before} → ${after}`,
        },
        stale: "L'échelle a changé entre-temps : rien n'a été déplacé.",
        problems: {
          zone: "Choisissez une zone de la liste.",
          basis: "Choisissez un type d'échelle.",
          oneTop: "Choisissez un seul rang du sommet.",
          zoneEmpty: (zone: string) =>
            `« ${zone} » n'a aucun rang : donnez-lui-en au moins un.`,
          shareOf: (name: string) =>
            `${name} : donnez une part plus grande que 0, par exemple 4 ou 2,5.`,
          changed:
            "L'échelle a changé depuis l'ouverture de cette page. Rechargez-la.",
          afterZone:
            "Choisissez un rang de la même zone, ou « En tête de la zone ».",
          lastInZone: (zone: string) =>
            `« ${zone} » garde au moins un rang : ajoutez-en un autre avant.`,
          topKept:
            "Le rang du sommet ne se supprime pas : il se renomme seulement.",
          lastRank:
            "L'échelle garde au moins un rang : ajoutez-en un autre avant de supprimer celui-ci.",
          name: "Donnez un nom.",
          nameTaken: (name: string) =>
            `Le rang ${name} est déjà dans l'échelle.`,
          share: "Donnez une part plus grande que 0, par exemple 4 ou 2,5.",
          color: "Choisissez une couleur.",
          dots: "Choisissez un nombre de points de la liste.",
          family: "Donnez un nom à la nouvelle famille.",
          familySplit: (family: string) =>
            `Les rangs de la famille ${family} doivent se suivre dans l'échelle.`,
          after: "Ce rang n'est plus dans l'échelle : choisissez-en un autre.",
          ceiling:
            "Donnez un pourcentage plus grand que 0, jusqu'à 100, par exemple 99.",
          missing:
            "Ce rang n'est plus dans l'échelle : il a été renommé ou supprimé entre-temps.",
        },
      },
    },
  },
  bodyweight: {
    /** Why the history ranks nothing on some sessions. */
    uncovered: (u: UncoveredSessions) =>
      u.kind === "no_weight"
        ? "Aucun poids de corps enregistré : aucune séance n'est classée."
        : u.from === u.to
          ? `Séance du ${day(u.from)} non classée : aucun poids connu avant le ${day(u.firstWeight)}.`
          : `Séances du ${day(u.from)} au ${day(u.to)} non classées : aucun poids connu avant le ${day(u.firstWeight)}.`,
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
