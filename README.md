# Holocom

Holocom affiche une présence Discord pour Star Wars: The Old Republic. Il lit uniquement le journal de combat que le jeu écrit déjà sur le disque.

## Ce qui est détecté

- Nom du personnage, serveur, zone, difficulté
- Style de combat, discipline et rôle
- Combat, cible, points de vie, dégâts, soins, critiques, morts
- Compagnon actuellement visible dans le journal
- Faction et histoire d'origine, seulement après un signal certain : planète ou flotte réservée à une faction, ou compagnon d'histoire de classe

Le style de combat ne sert jamais à deviner la faction. Depuis la mise à jour 7.0, un personnage peut utiliser le style de l'autre faction.

## Lancer en local

```bash
npm install
npm run dev
```

Le serveur de développement écoute sur le port `43187`. Sans `HOLOCOM_LIVE=1`, la page rejoue une session d'exemple.

Pour lire tes vrais journaux et parler à Discord :

```bash
HOLOCOM_LIVE=1 DISCORD_CLIENT_ID=ton_identifiant npm run dev
```

Dans le jeu : Préférences, Journal de combat, Activer le journal de combat dans un fichier.

`HOLOCOM_LOG_DIR` permet de pointer un autre dossier que `Documents/Star Wars - The Old Republic/CombatLogs`.

L'identifiant Discord vient d'une application créée sur le portail développeur Discord. Ce n'est pas un jeton de bot. Les images de la carte doivent être ajoutées dans les assets de cette application si tu veux des icônes.

## Limites

Le journal ne contient pas le niveau, l'équipement, l'arme, la guilde ni l'alignement. Holocom ne lit pas la mémoire du jeu.
