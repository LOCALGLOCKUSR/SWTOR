# Holocom

Application Windows de présence Discord pour **Star Wars: The Old Republic**.

Holocom lit le journal de combat et met Discord à jour tout seul : personnage, serveur, zone, style, discipline, rôle, combat et statistiques. Il s’ouvre dans sa propre fenêtre, démarre avec le jeu, et se ferme quand SWTOR se ferme. Il ne s’ajoute pas au démarrage de Windows.

Holocom est un projet de fans, sans lien avec Broadsword, Electronic Arts ou Lucasfilm.

## Installation

1. Télécharge [Holocom-Setup.exe](https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Setup.exe).
2. Lance l’installeur. Il ne demande ni Git ni Node.js.
3. Utilise le raccourci **Jouer a SWTOR**.

L’installeur place Holocom dans `%LOCALAPPDATA%\Holocom` et crée deux raccourcis avec l’icône Holocom :

- **Jouer a SWTOR** lance le jeu et Holocom ensemble
- **Holocom** ouvre seulement l’application

Tu peux aussi installer depuis PowerShell :

```powershell
irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex
```

Si tu viens de la version 0.3.0 ou d’avant, réinstalle une fois avec `Holocom-Setup.exe`. Les raccourcis passent alors par `Holocom.exe`, avec la bonne icône, et sans fenêtre de commande.

## Mise à jour

Au lancement, Holocom vérifie la dernière version publiée sur GitHub. Si une version plus récente existe, il la télécharge, remplace l’application, puis se relance. Le chemin du jeu est conservé.

Si GitHub est injoignable, Holocom démarre quand même la version déjà installée.

Fermer la fenêtre laisse Holocom dans la zone de notification tant que la présence doit continuer. **Quitter** arrête l’application.

## Première partie

1. Dans SWTOR : **Préférences → Journal de combat → Activer le journal de combat dans un fichier**.
2. Ouvre Discord.
3. Lance le jeu avec **Jouer a SWTOR**.

Si `swtor.exe` n’est pas trouvé, indique son chemin dans Holocom. Les installations Steam, y compris une bibliothèque sur un autre disque, et les installations Electronic Arts sont cherchées automatiquement.

## Présence Discord

Tout le monde utilise la même application Discord Holocom. Personne n’a besoin de créer une application, ni de coller un identifiant, ni d’ajouter les logos.

Les logos de faction, de style et de discipline sont déjà sur cette application. Discord les affiche pour chaque joueur.

## Ce qui est détecté

Holocom trouve le dossier des journaux, y compris quand Documents est redirigé par OneDrive :

- `Documents\Star Wars - The Old Republic\CombatLogs`
- `OneDrive\Documents\Star Wars - The Old Republic\CombatLogs`

Le journal français, anglais ou allemand convient : Holocom lit les identifiants, pas seulement les libellés.

Il affiche ensuite :

- le personnage, le serveur et la zone
- le style de combat, la discipline et le rôle
- le combat, la cible, les points de vie, les dégâts, les soins et le compagnon

La faction et l’histoire d’origine n’apparaissent qu’après un signal certain : planète de départ, flotte réservée, ou compagnon d’histoire de classe. Le style de combat ne sert pas à les deviner, parce qu’un style peut être joué des deux côtés.

## Logos

Dans l’application, Holocom lit dans ton installation de SWTOR les logos de l’Empire et de la République, les icônes de style, de discipline et de rôle. Le dépôt GitHub ne redistribue pas ces fichiers.

Sur Discord, la carte utilise les images déjà publiées sur l’application Holocom :

- Grande image : discipline, ou style tant que la discipline est inconnue
- Petite image : faction dès qu’elle est confirmée, sinon le rôle
- Ligne principale : personnage et style, ou DPS et soins pendant le combat
- Ligne d’état : zone et serveur, ou cible pendant le combat

Le journal ne contient pas le niveau, l’équipement, l’arme, la guilde ni l’alignement. Holocom ne lit pas la mémoire du jeu.

## Désinstallation

Dans les paramètres Windows, ou avec :

```powershell
irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/uninstall.ps1 | iex
```

## Développement

```bash
npm install
npm run dev
npm test
npm run lint
```

Sans `HOLOCOM_AUTO=1`, la page rejoue une session d’exemple. Si SWTOR est installé, les logos viennent des archives du jeu. Sinon, la page montre les emblèmes Holocom.
