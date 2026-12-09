/**
 * Texte der Update-Funktion – nur im GitHub-Kanal gebündelt.
 * Liegen bewusst nicht in static/_locales, damit das Store-Paket keine
 * Updater-Reste enthält (siehe scripts/package-rules.mjs).
 */
import { getLang } from './i18n';

const TEXTS = {
  de: {
    updateHeading: "Update",
    updateStep1: "Startmenü → „Tenantry aktualisieren“ (oder Tenantry-Update.cmd im Tenantry-Ordner).",
    updateStep2: "Tenantry lädt sich danach innerhalb einer Minute selbst neu – oder:",
    updateReload: "Jetzt neu laden",
    updateDetails: "Details",
    updateDontRemove: "Entferne die Erweiterung nicht – sonst gehen die Container verloren.",
    updateCheck: "Nach Updates suchen",
    updateChecking: "Prüfe …",
    updateChipTitle: "Update auf v$1 verfügbar",
    updateTitle: "Update verfügbar: v$1 → v$2",
    updateFailed: "Prüfung fehlgeschlagen: $1",
    updateAvailable: "v$1 verfügbar",
    updateCurrent: "Aktuell (geprüft $1)",
    never: "nie",
    errUpdateOnDisk: "Im Erweiterungsordner liegt noch Version $1. Führe zuerst Tenantry-Update.cmd aus.",
    errGithubStatus: "GitHub antwortet mit $1",
    errGithubUnexpected: "Unerwartete Antwort von GitHub",
  },
  en: {
    updateHeading: "Update",
    updateStep1: "Start menu → “Update Tenantry” (or Tenantry-Update.cmd in the Tenantry folder).",
    updateStep2: "Tenantry then reloads itself within a minute – or:",
    updateReload: "Reload now",
    updateDetails: "Details",
    updateDontRemove: "Don't remove the extension – otherwise your containers are lost.",
    updateCheck: "Check for updates",
    updateChecking: "Checking …",
    updateChipTitle: "Update to v$1 available",
    updateTitle: "Update available: v$1 → v$2",
    updateFailed: "Check failed: $1",
    updateAvailable: "v$1 available",
    updateCurrent: "Up to date (checked $1)",
    never: "never",
    errUpdateOnDisk: "The extension folder still contains version $1. Run Tenantry-Update.cmd first.",
    errGithubStatus: "GitHub responded with $1",
    errGithubUnexpected: "Unexpected response from GitHub",
  },
} as const;

export type UpdateKey = keyof (typeof TEXTS)['en'];

export function tu(key: UpdateKey, ...subs: (string | number)[]): string {
  return TEXTS[getLang()][key].replace(/\$([1-9])/g, (m, i: string) => {
    const v = subs[Number(i) - 1];
    return v === undefined ? m : String(v);
  });
}
