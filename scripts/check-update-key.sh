#!/usr/bin/env bash
# Checks that the private key, its password and the public key of the updates belong together.
# Needs TAURI_SIGNING_PRIVATE_KEY, TAURI_SIGNING_PRIVATE_KEY_PASSWORD and HOLOCOM_UPDATE_KEY.
set -euo pipefail

for name in TAURI_SIGNING_PRIVATE_KEY TAURI_SIGNING_PRIVATE_KEY_PASSWORD HOLOCOM_UPDATE_KEY; do
  [ -n "${!name:-}" ] || { echo "::error::$name is missing. See docs/release.md."; exit 1; }
done

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
echo holocom > "$work/file"
npx tauri signer sign "$work/file" > "$work/log" 2>&1 || { echo "::error::The private key or its password is wrong."; exit 1; }

# Both are base64 of a minisign text. Its second line holds 2 bytes of algorithm, then 8 bytes of key id.
key_id() { base64 -d | sed -n 2p | base64 -d | od -An -tx1 -j2 -N8 | tr -d ' \n'; }
public=$(printf %s "$HOLOCOM_UPDATE_KEY" | tr -d ' \r\n' | key_id) || public=
private=$(tr -d ' \r\n' < "$work/file.sig" | key_id)
[ -n "$public" ] || { echo "::error::HOLOCOM_UPDATE_KEY is not a public key."; exit 1; }
[ "$public" = "$private" ] || { echo "::error::HOLOCOM_UPDATE_KEY does not match the private key."; exit 1; }
echo "The update key is ready."
