# Holocom 1.0 : design

Statut : validé le 31/12/2026.

## Pourquoi

Holocom fait ce qu'il faut, mais il est lourd (285 Mo, 2 069 fichiers), lent à ouvrir (souvent 11 à 15 s sur le PC de test) et ses mises à jour échouent. Il doit devenir une app que n'importe quel joueur ou streamer SWTOR installe sans aide.

## Objectifs

- S'installer et s'ouvrir vite, sans terminal ni réglage obligatoire.
- Trouver SWTOR seul, ou expliquer quoi faire quand ce n'est pas possible.
- Se mettre à jour sans jamais casser l'installation ni interrompre une partie ou un live.
- Garder toutes les fonctions de la 0.8.

Cibles à mesurer pendant la bêta : installeur sous 15 Mo, fenêtre utilisable en moins de 2 s.

## Hors périmètre

- Lire la mémoire du jeu, le réseau ou l'écran.
- Redistribuer les images de SWTOR.
- Classement en ligne, compte utilisateur, télémétrie.
- Version Linux ou macOS.

## Approches

| Approche | Pour | Contre |
|---|---|---|
| **Tauri 2 (choisie)** | Léger, mises à jour signées intégrées, interface React gardée | Moteur à réécrire en Rust |
| .NET sans Node | Moins de réécriture | App toujours lourde |
| Réparer l'existant | Rapide | Poids et démarrage inchangés |

## Architecture

- **Moteur Rust** : suivi du log, session, historique, Discord, détection et lancement du jeu, icônes, serveur local. Il tourne fenêtre fermée.
- **Interface React + Tailwind**, compilée en fichiers statiques. Elle reçoit l'état par événements au lieu d'interroger un serveur chaque seconde.
- **Serveur local** sur `127.0.0.1:43187`, réservé à OBS.

Les tests TypeScript actuels sont portés en Rust avec les mêmes lignes de log.

### Contrat à ne pas casser

| Élément | Règle |
|---|---|
| `GET /api/state` | Mêmes champs qu'en 0.8, ajouts autorisés |
| `GET /api/say`, `POST /api/say` | Même format et mêmes contrôles d'origine |
| `GET /overlay` | `overlay.html` de l'utilisateur en priorité, sinon l'overlay fourni |
| `config.json`, `overlay.html` | Repris tels quels |
| `Ctrl+Shift+Enter` | Valeur par défaut, modifiable |
| `--play` | Lance le jeu et Holocom |

## Interface

- **Accueil** : perso, carte Discord, trois voyants (jeu, logs, Discord). Un voyant en erreur a un bouton pour le régler.
- **Combat** : DPS, HPS, dégâts subis en direct ; historique des combats.
- **Stream** : adresse de l'overlay à copier, aperçu, bulle de réponse, raccourci.
- **Réglages** : jeu, dossier des logs, langue, mises à jour, diagnostic à copier.
- **Mode réduit** : petite barre avec l'état et le DPS, ou seulement l'icône de la zone de notification.

Chaque information n'apparaît qu'une fois par écran. Anglais par défaut, français inclus, textes séparés du code pour ajouter l'allemand.

### Premier lancement

1. Jeu : trouvé, ou bouton « Parcourir » qui accepte le dossier ou l'exe.
2. Logs : dossier trouvé et log récent, sinon le chemin exact du réglage dans SWTOR.
3. Discord : ouvert et présence envoyée.

Chaque étape peut être passée.

### Identité

Logo : monogramme en deux couleurs, sans fond. Deux pièces identiques, une bleue et une or, forment ensemble le H et l'hexagone (`brand/holocom.svg`, valable à toutes les tailles). Le grésillement est une animation d'ouverture courte dans l'app, désactivée si Windows demande moins d'animations.

Couleurs du logo : bleu `#2fb4ee`, or `#e0b04a`. Interface : ces deux accents sur bleu nuit `#0a1b2c`, texte `#f2fcff`.

## Historique des combats

Enregistré localement, 500 derniers combats : date, perso, discipline, zone, durée, dégâts, soins, dégâts subis, critiques. Les combats de moins de 5 s ne sont pas gardés. Un bouton efface tout.

## Mises à jour

- Vérification à l'ouverture, puis toutes les 6 h.
- Téléchargement en arrière-plan, installation à la fermeture de Holocom.
- Rien ne s'installe tant que SWTOR tourne.
- Paquets signés avec la clé Tauri. La clé privée est un secret GitHub, avec une copie hors ligne : si elle est perdue, les installations existantes ne peuvent plus se mettre à jour.

La signature des mises à jour ne supprime pas l'alerte SmartScreen de l'installeur, qui dépend d'un certificat Windows. On cherche d'abord une offre gratuite pour l'open source.

## Passage depuis la 0.8

Les anciennes versions téléchargent `Holocom-Windows.zip` et attendent `Holocom.exe` à sa racine.

1. La 0.9 bêta sort en pré-version GitHub, invisible pour `releases/latest`.
2. La 1.0 fournit encore ce zip, avec la nouvelle app, `version.txt` et `SHA256SUMS.txt`.
3. Au premier lancement, la 1.0 supprime `app`, `runtime` et les fichiers .NET, reprend les réglages et remplace l'ancienne entrée de désinstallation.
4. Le zip de transition reste publié pour toutes les versions 1.x.

## Livraison

| Version | Contenu | Terminé quand |
|---|---|---|
| 0.8.1 | Mises à jour sûres, détection et lancement du jeu, corrections perso et DPS, nouveau logo | Une vraie mise à jour 0.8.1 vers une version suivante passe sur Windows |
| 0.9 bêta | Base Tauri, toutes les fonctions actuelles | Une session de jeu et un live complets sans la 0.8 |
| 1.0 | Nouvelle interface, premier lancement, historique, overlay fourni, migration | Installation neuve et migration testées sur un PC sans outil de développement |

## Choix par défaut, modifiables

- 500 combats gardés, 5 s minimum.
- Vérification des mises à jour toutes les 6 h.
- Holocom se ferme toujours avec le jeu, sauf si un réglage demande de le garder ouvert.
