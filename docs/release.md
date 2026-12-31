# Publier une version

## Une seule fois : la clé de mise à jour

Les mises à jour sont signées. Sans cette clé, GitHub refuse de publier.

1. Créer la clé, avec un mot de passe :

   ```bash
   npx tauri signer generate -w holocom.key
   ```

2. Dans GitHub, **Settings → Secrets and variables → Actions** :

   | Type | Nom | Valeur |
   |---|---|---|
   | Secret | `TAURI_SIGNING_PRIVATE_KEY` | contenu de `holocom.key` |
   | Secret | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | le mot de passe |
   | Variable | `HOLOCOM_UPDATE_KEY` | contenu de `holocom.key.pub` |

3. Garder `holocom.key` et son mot de passe hors ligne, à deux endroits. **Si la clé est perdue, les Holocom installés ne pourront plus jamais se mettre à jour.** Ne jamais l'ajouter au dépôt.

## À chaque version

1. Changer la version dans `package.json` et `Cargo.toml` (un test vérifie qu'elles sont égales), puis lancer `npm install` et `cargo check`.
2. Ajouter `## x.y.z` en haut de `CHANGELOG.md` : ce texte devient celui de la release.
3. Fusionner dans `main`, puis pousser le tag :

   ```bash
   git tag v1.0.0 && git push origin v1.0.0
   ```

GitHub construit, signe, installe et teste Holocom sur Windows, puis publie. Si une étape échoue, rien n'est publié.

## Fichiers d'une release

| Fichier | Sert à |
|---|---|
| `Holocom-Setup.exe` | Installer, et mettre à jour depuis la 1.0 |
| `latest.json` | Annoncer la version aux Holocom installés |
| `Holocom-Windows.zip` | Mettre à jour les Holocom 0.8. À garder pour toutes les versions 1.x |
| `SHA256SUMS.txt` | Vérifier les téléchargements |
