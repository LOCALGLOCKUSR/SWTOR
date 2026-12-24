# SWTOR Reach Presence (Holocom)

Application Windows de présence Discord pour **Star Wars: The Old Republic**.

Holocom lit le journal de combat, détecte le personnage, et met Discord à jour. Elle démarre avec le jeu et se ferme quand SWTOR se ferme. Elle ne s’ajoute pas au démarrage de Windows.

Holocom est un projet de fans, sans lien avec Broadsword, Electronic Arts ou Lucasfilm. Sur ton PC, l’application lit dans ton installation de SWTOR les logos de l’Empire et de la République, les icônes de style de combat, les icônes de discipline et les icônes de rôle. Ces fichiers restent sur ta machine. Le dépôt GitHub ne les redistribue pas. Discord ne peut pas afficher un fichier local : Holocom prépare donc ces logos dans `%LOCALAPPDATA%\Holocom\discord-assets`, et la carte Discord les affiche une fois qu’ils sont ajoutés à ton application Discord.

## Installation

Sur Windows, dans PowerShell :

```powershell
irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex
```

Tu peux aussi télécharger [Holocom-Windows.zip](https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Windows.zip) depuis la dernière release.

L’installeur ne demande ni Git ni Node.js. Il place l’application dans `%LOCALAPPDATA%\Holocom` et crée deux raccourcis sur le Bureau :

- **Jouer a SWTOR** lance le jeu et Holocom ensemble
- **Holocom** ouvre seulement l’application, pour la configurer

Pour désinstaller :

```powershell
irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/uninstall.ps1 | iex
```

## Première configuration

1. Ouvre Holocom.
2. Crée une application sur le [portail développeur Discord](https://discord.com/developers/applications).
3. Copie l’**Application ID**. Ce n’est pas un jeton de bot.
4. Colle cet identifiant dans Holocom. Il est enregistré dans `%LOCALAPPDATA%\Holocom\config.json`.
5. Dans Holocom, ouvre le dossier des logos, puis **Art Assets**. Dans Discord, clique sur **Add Image(s)**, sélectionne tous les PNG, et enregistre.
6. Dans SWTOR : **Préférences → Journal de combat → Activer le journal de combat dans un fichier**.
7. Lance le jeu avec **Jouer a SWTOR**.

Si `swtor.exe` n’est pas trouvé, indique son chemin dans Holocom. Les emplacements cherchés automatiquement sont les installations Steam et Electronic Arts.

## Utilisation

- Discord doit être ouvert.
- La présence apparaît quand SWTOR est lancé.
- Quand le jeu se ferme, Holocom retire la présence et se ferme.
- Le bouton **Lancer SWTOR** démarre le jeu depuis l’application.

## Détection

Holocom trouve tout seul le dossier des journaux :

- `Documents\Star Wars - The Old Republic\CombatLogs`
- `OneDrive\Documents\Star Wars - The Old Republic\CombatLogs`

Il lit ensuite le nom du personnage, le serveur, la zone, la difficulté, le style de combat, la discipline, le rôle, le combat, la cible, les points de vie, les dégâts, les soins et le compagnon.

La faction et l’histoire d’origine n’apparaissent qu’après un signal certain : planète de départ, flotte réservée, ou compagnon d’histoire de classe. Le style de combat ne sert pas à les deviner.

## Carte Discord

- Grande image : logo du jeu pour la discipline, ou pour le style tant que la discipline est inconnue
- Petite image : logo du jeu pour la faction dès qu’elle est confirmée, sinon le rôle
- Tant que ces images ne sont pas ajoutées dans Art Assets, Discord affiche les emblèmes Holocom
- Ligne principale : personnage et style, ou DPS / soins en combat
- Ligne d’état : zone et serveur, ou cible en combat
- Bouton vers ce dépôt

Le journal ne contient pas le niveau, l’équipement, l’arme, la guilde ni l’alignement. Holocom ne lit pas la mémoire du jeu.

## Développement

```bash
npm install
npm run dev
npm test
npm run lint
```

Sans `HOLOCOM_AUTO=1`, la page rejoue une session d’exemple et affiche les logos. Si SWTOR est installé, ces logos sont extraits des archives du jeu. Sinon, la page montre les emblèmes Holocom.
