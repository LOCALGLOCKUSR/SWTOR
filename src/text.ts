const en = {
  home: "Home", combat: "Combat", stream: "Stream", settings: "Settings", mini: "Mini window",
  play: "Play SWTOR", opening: "SWTOR is opening",
  noCharacter: "No character yet", enterWorld: "Enter the world with a character and it shows up here.",
  inCombat: "In combat", defeated: "Defeated", inGame: "In game", lastSeen: "Not in game",
  server: "Server", area: "Area", companion: "Companion", origin: "Class story", target: "Target", health: "Health",
  discordCard: "Discord card", discordPreview: "What your friends see",
  gameCheck: "Game", logCheck: "Combat log", discordCheck: "Discord",
  gameOpen: "SWTOR is open", gameFound: "SWTOR is found, not open", gameMissing: "SWTOR was not found",
  logOk: "Combat log is being read", logReady: "The log folder is found", noLogFolder: "The log folder was not found", noLog: "No combat log yet",
  logHelp: "In SWTOR: Preferences, Combat Logging, tick “Enable combat logging to file”.",
  discordSent: "Your card is on Discord", discordOpen: "Discord is open", discordClosed: "Discord is closed", discordOff: "The Discord card is turned off",
  choose: "Choose folder", turnOn: "Turn on",
  dps: "DPS", hps: "HPS", damage: "Damage", healing: "Healing", taken: "Taken", crit: "Critical", biggest: "Biggest hit", deaths: "Deaths", duration: "Time",
  fightNow: "Current fight", fightLast: "Last fight", noFight: "No fight yet", history: "Fight history",
  historyEmpty: "Fights of 5 seconds or more are listed here.", clear: "Clear history", confirmClear: "Delete all fights?", when: "When",
  overlay: "OBS overlay", overlayHelp: "In OBS, add a Browser source with this address, 1920 × 1080.", copy: "Copy", copied: "Copied",
  overlayOwn: "To use your own overlay, put overlay.html in %LOCALAPPDATA%\\Holocom.",
  reply: "Reply bubble", replyHelp: "What you write appears on your stream. Start with @name to answer someone.", replyPlaceholder: "Write to your viewers", send: "Show on stream", sent: "On screen",
  shortcut: "Shortcut", shortcutHelp: "Opens the reply box over the game.", shortcutPress: "Press the keys", shortcutTaken: "Another program already uses this shortcut.",
  serverError: "OBS cannot reach Holocom. Close the older Holocom: this one connects by itself.",
  gameFolder: "SWTOR folder", logFolder: "Combat log folder", automatic: "Found automatically", auto: "Use automatic",
  language: "Language", system: "Same as Windows", discordCardOn: "Show my card on Discord", closeWithGame: "Close Holocom when SWTOR closes",
  updates: "Updates", version: "Version", check: "Check now",
  update_disabled: "This build does not update itself.", update_idle: "Not checked yet", update_checking: "Checking", update_upToDate: "Up to date",
  update_downloading: "Downloading", update_ready: "Ready. It installs when you quit Holocom.", update_failed: "The check failed. Holocom tries again later.",
  help: "Help", copyReport: "Copy diagnostic", reportHelp: "Paste it in a bug report. It has no character name.", project: "Project on GitHub", quit: "Quit Holocom",
  welcome: "Three checks and you are set", welcomeHelp: "Holocom needs the game, its combat log and Discord. You can change all of this later.", start: "Start", 
  gameNotFound: "SWTOR is not in that folder. Choose the one that contains launcher.exe.", logsNotFound: "That folder does not exist.", launchFailed: "Windows could not start SWTOR.",
  trayOpen: "Open Holocom", trayReply: "Write a stream reply",
  failed: "That did not work. Try again.", cancel: "Cancel", close: "Close", sayHint: "Enter to show, Esc to close",
};
export type Key = keyof typeof en;

const fr: Record<Key, string> = {
  home: "Accueil", combat: "Combat", stream: "Stream", settings: "Réglages", mini: "Mode réduit",
  play: "Jouer à SWTOR", opening: "SWTOR s’ouvre",
  noCharacter: "Aucun personnage", enterWorld: "Entre en jeu avec un personnage, il apparaîtra ici.",
  inCombat: "En combat", defeated: "Vaincu", inGame: "En jeu", lastSeen: "Hors jeu",
  server: "Serveur", area: "Zone", companion: "Compagnon", origin: "Histoire", target: "Cible", health: "Vie",
  discordCard: "Carte Discord", discordPreview: "Ce que voient tes amis",
  gameCheck: "Jeu", logCheck: "Log de combat", discordCheck: "Discord",
  gameOpen: "SWTOR est ouvert", gameFound: "SWTOR est trouvé, pas ouvert", gameMissing: "SWTOR est introuvable",
  logOk: "Le log de combat est lu", logReady: "Le dossier des logs est trouvé", noLogFolder: "Le dossier des logs est introuvable", noLog: "Pas encore de log de combat",
  logHelp: "Dans SWTOR : Préférences, Journal de combat, coche l’enregistrement dans un fichier.",
  discordSent: "Ta carte est sur Discord", discordOpen: "Discord est ouvert", discordClosed: "Discord est fermé", discordOff: "La carte Discord est désactivée",
  choose: "Choisir le dossier", turnOn: "Activer",
  dps: "DPS", hps: "HPS", damage: "Dégâts", healing: "Soins", taken: "Subis", crit: "Critiques", biggest: "Plus gros coup", deaths: "Morts", duration: "Durée",
  fightNow: "Combat en cours", fightLast: "Dernier combat", noFight: "Aucun combat", history: "Historique des combats",
  historyEmpty: "Les combats de 5 secondes ou plus s’affichent ici.", clear: "Effacer l’historique", confirmClear: "Supprimer tous les combats ?", when: "Quand",
  overlay: "Overlay OBS", overlayHelp: "Dans OBS, ajoute une source Navigateur avec cette adresse, en 1920 × 1080.", copy: "Copier", copied: "Copié",
  overlayOwn: "Pour utiliser ton propre overlay, place overlay.html dans %LOCALAPPDATA%\\Holocom.",
  reply: "Bulle de réponse", replyHelp: "Ce que tu écris s’affiche sur ton stream. Commence par @pseudo pour répondre à quelqu’un.", replyPlaceholder: "Écris à tes viewers", send: "Afficher sur le stream", sent: "À l’écran",
  shortcut: "Raccourci", shortcutHelp: "Ouvre la zone de réponse par-dessus le jeu.", shortcutPress: "Appuie sur les touches", shortcutTaken: "Un autre programme utilise déjà ce raccourci.",
  serverError: "OBS ne peut pas joindre Holocom. Ferme l’ancien Holocom : celui-ci se connectera tout seul.",
  gameFolder: "Dossier de SWTOR", logFolder: "Dossier des logs", automatic: "Trouvé automatiquement", auto: "Mode automatique",
  language: "Langue", system: "Comme Windows", discordCardOn: "Afficher ma carte sur Discord", closeWithGame: "Fermer Holocom avec SWTOR",
  updates: "Mises à jour", version: "Version", check: "Vérifier",
  update_disabled: "Cette version ne se met pas à jour seule.", update_idle: "Pas encore vérifié", update_checking: "Vérification", update_upToDate: "À jour",
  update_downloading: "Téléchargement", update_ready: "Prête. Elle s’installe quand tu quittes Holocom.", update_failed: "La vérification a échoué. Holocom réessaiera.",
  help: "Aide", copyReport: "Copier le diagnostic", reportHelp: "Colle-le dans un rapport de bug. Il ne contient pas le nom de ton personnage.", project: "Projet sur GitHub", quit: "Quitter Holocom",
  welcome: "Trois vérifications et c’est prêt", welcomeHelp: "Holocom a besoin du jeu, de son log de combat et de Discord. Tout reste modifiable plus tard.", start: "Commencer",
  gameNotFound: "SWTOR n’est pas dans ce dossier. Choisis celui qui contient launcher.exe.", logsNotFound: "Ce dossier n’existe pas.", launchFailed: "Windows n’a pas pu lancer SWTOR.",
  trayOpen: "Ouvrir Holocom", trayReply: "Écrire une réponse au stream",
  failed: "Ça n’a pas marché. Réessaie.", cancel: "Annuler", close: "Fermer", sayHint: "Entrée pour afficher, Échap pour fermer",
};

export type Language = "en" | "fr";
export function language(chosen?: string | null): Language {
  const value = chosen || navigator.language;
  return value.toLowerCase().startsWith("fr") ? "fr" : "en";
}
export const translate = (lang: Language) => (key: Key) => (lang === "fr" ? fr : en)[key];
/** Error codes sent by the engine have a text, anything else gets a general one. */
export const errorKey = (error: unknown): Key => (typeof error === "string" && error in en ? (error as Key) : "failed");
