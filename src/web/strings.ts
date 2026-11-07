// Every text shown to the user. The interface is in French only.

const minutes = (seconds: number) => {
  const count = Math.max(1, Math.ceil(seconds / 60));
  return count === 1 ? "1 minute" : `${String(count)} minutes`;
};

export const strings = {
  appName: "Liftrank",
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
    intro:
      "Créez l'unique compte de cette instance. Le code d'installation est affiché dans les logs du serveur.",
    code: "Code d'installation",
    username: "Nom d'utilisateur",
    password: "Mot de passe", // betterleaks:allow
    confirm: "Confirmer le mot de passe",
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
    title: "Accueil",
    welcome: (username: string) => `Bienvenue, ${username}.`,
    empty: "Aucune donnée affichée pour l'instant.",
    logout: "Se déconnecter",
  },
  notFound: {
    title: "Page introuvable",
    message: "Page introuvable.",
  },
  error: {
    title: "Erreur",
    message: "Une erreur est survenue.",
  },
} as const;
