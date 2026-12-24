# Holocom

Présence Discord pour **Star Wars: The Old Republic**. Holocom lit le journal de combat, affiche la fiche du personnage et met Discord à jour tout seul.

[Télécharger Holocom-Setup.exe](https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Setup.exe) · [Dernière version](https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest) · [Licence MIT](LICENSE)

Holocom est un projet de fans. Il n’est pas affilié à Broadsword, Electronic Arts ou Lucasfilm.

## Installation

1. Télécharge [Holocom-Setup.exe](https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Setup.exe).
2. Lance l’installeur. Git et Node.js ne sont pas nécessaires.
3. Utilise le raccourci **Jouer à SWTOR**.

L’installeur place Holocom dans `%LOCALAPPDATA%\Holocom` et crée deux raccourcis avec l’icône Holocom :

- **Jouer à SWTOR** lance le jeu et Holocom ensemble
- **Holocom** ouvre seulement l’application

Installation depuis PowerShell :

```powershell
irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex
```

Holocom a besoin de Microsoft Edge WebView2, déjà présent sur Windows 10 et Windows 11 à jour. Si la fenêtre ne s’ouvre pas, le détail est dans `%LOCALAPPDATA%\Holocom\holocom.log`.

## Première partie

1. Dans SWTOR : **Préférences → Journal de combat → Activer le journal de combat dans un fichier**.
2. Ouvre Discord.
3. Lance le jeu avec **Jouer à SWTOR**.

Si `swtor.exe` n’est pas trouvé, indique son chemin dans Holocom. Les installations Steam, y compris une bibliothèque sur un autre disque, et les installations Electronic Arts sont cherchées automatiquement.

Holocom démarre avec le jeu, pas avec Windows. Fermer la fenêtre le laisse dans la zone de notification. **Quitter** l’arrête. Il se ferme aussi quand SWTOR se ferme.

## Mise à jour

Au lancement, Holocom vérifie la dernière version publiée sur GitHub. Si une version plus récente existe, il la télécharge, remplace l’application, puis se relance. Le chemin du jeu est conservé.

Si GitHub est injoignable, Holocom démarre la version déjà installée.

## Présence Discord

Tout le monde utilise la même application Discord Holocom. Personne n’a besoin de créer une application, de coller un identifiant ou d’ajouter les logos.

La carte reprend ce que Discord permet d’afficher :

- Grande image : discipline, ou style tant que la discipline est inconnue
- Petite image : faction dès qu’elle est confirmée, sinon le rôle
- Ligne principale : personnage et style, ou DPS et soins pendant le combat
- Ligne d’état : zone et serveur, ou cible pendant le combat

Le reste de la fiche reste dans la fenêtre Holocom.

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

Le journal ne contient pas le niveau, l’équipement, l’arme, la guilde ni l’alignement. Holocom ne lit pas la mémoire du jeu, n’intercepte pas le réseau et ne lit pas l’écran.

## Logos

Dans l’application, Holocom lit dans ton installation de SWTOR les logos de l’Empire et de la République, ainsi que les icônes de style, de discipline et de rôle. Ces fichiers du jeu ne sont pas redistribués dans ce dépôt. Si le jeu est absent, Holocom affiche ses propres emblèmes.

Sur Discord, la carte utilise les images déjà publiées sur l’application Holocom.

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

Sans `HOLOCOM_AUTO=1`, la page rejoue une session d’exemple.

L’application Windows se compile ainsi :

```bash
dotnet publish windows/HolocomApp/Holocom.csproj -c Release -r win-x64 --self-contained true
```

## Licence

Le code de Holocom est publié sous licence [MIT](LICENSE). Star Wars: The Old Republic et ses logos restent la propriété de leurs titulaires.
