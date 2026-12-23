# SWTOR REACH PRESENCE (Holocom

Présence Discord pour **Star Wars: The Old Republic**.

Holocom lit le journal de combat que le jeu écrit déjà, détecte le personnage tout seul, et met à jour Discord. Le tableau de bord local montre la même fiche, avec les icônes de style, de faction et d'état.

Holocom est un projet de fans. Il n'est pas affilié à Broadsword, Electronic Arts ou Lucasfilm. Les icônes fournies sont des marques originales Holocom, pas les logos officiels du jeu.

## Installation rapide

Sur Windows, dans PowerShell :

```powershell
irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex
```

Tu peux aussi télécharger `Holocom-Setup.cmd` depuis le dépôt, ou l'archive de la [dernière release](https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest).

L'installeur :

1. installe Git et Node.js LTS s'ils manquent, via `winget`
2. clone le dépôt dans `%LOCALAPPDATA%\Holocom\app`
3. construit l'application
4. crée un raccourci sur le Bureau et au démarrage de Windows
5. lance Holocom et ouvre `http://127.0.0.1:43187`

## Première configuration

1. Dans SWTOR : **Préférences → Journal de combat → Activer le journal de combat dans un fichier**.
2. Entre dans le monde avec un personnage. Un fichier `combat_*.txt` apparaît alors.
3. Crée une application sur le [portail développeur Discord](https://discord.com/developers/applications). Copie l'**Application ID**. Ce n'est pas un jeton de bot.
4. Ouvre Holocom et colle cet identifiant. Il est enregistré dans `%LOCALAPPDATA%\Holocom\config.json`.
5. Laisse Discord ouvert. La présence apparaît sur ton profil.

## Ce qui est détecté tout seul

Holocom cherche le journal dans :

- `Documents\Star Wars - The Old Republic\CombatLogs`
- `OneDrive\Documents\Star Wars - The Old Republic\CombatLogs`
- le préfixe Steam/Proton de SWTOR, si tu joues sous Linux

Il lit ensuite, sans saisie manuelle :

- le nom du personnage et le serveur
- la zone et la difficulté
- le style de combat, la discipline et le rôle
- le combat, la cible, les points de vie
- les dégâts, les soins, les critiques et les morts
- le compagnon visible dans le journal
- si `swtor.exe` et Discord sont lancés

La faction et l'histoire d'origine n'apparaissent qu'après un signal certain : une planète de départ, une flotte réservée à une faction, ou un compagnon d'histoire de classe. Le style de combat ne sert jamais à les deviner, parce qu'un personnage peut utiliser le style de l'autre faction.

## Carte Discord

Discord affiche :

- le nom de l'application
- une ligne principale : personnage et style, ou DPS / soins en combat
- une ligne d'état : zone et serveur, ou cible en combat
- le temps écoulé
- la grande image : icône du style de combat
- la petite image : faction confirmée, combat, ou personnage à terre
- les infobulles de ces images
- un bouton vers ce dépôt, visible par les autres

Le journal ne contient pas le niveau, l'équipement, l'arme, la guilde ni l'alignement. Holocom ne lit pas la mémoire du jeu.

## Lancer depuis les sources

```bash
npm install
npm run build
HOLOCOM_AUTO=1 npm start
```

Sans `HOLOCOM_AUTO=1` ni `HOLOCOM_LIVE=1`, la page rejoue une session d'exemple.

Variables utiles :

- `DISCORD_CLIENT_ID` : identifiant Discord, prioritaire sur le fichier de config
- `HOLOCOM_LOG_DIR` : dossier de journaux, si la détection automatique ne le trouve pas
- `HOLOCOM_ASSET_BASE` : adresse des icônes envoyées à Discord

## Développement

```bash
npm install
npm run dev
npm test
npm run lint
```

Le serveur de développement écoute sur le port `43187`.
