const AUDIT_LOG_STORAGE_KEY = "dvault_audit";
const MAX_AUDIT_ENTRIES = 100;

export interface AuditEntry {
  timestamp: string;
  action: "create" | "edit" | "delete";
  experienceId: string | null;
  datastoreName: string;
  entryKey: string;
  previousValue?: unknown;
  newValue?: unknown;
}

function canUseSessionStorage(): boolean {
  return typeof window !== "undefined" && typeof window.sessionStorage !== "undefined";
}

export function logAction(entry: AuditEntry): void {
  try {
    if (!canUseSessionStorage()) {
      return;
    }

    const existingEntries = getLog();
    const nextEntries = [...existingEntries, entry].slice(-MAX_AUDIT_ENTRIES);
    window.sessionStorage.setItem(AUDIT_LOG_STORAGE_KEY, JSON.stringify(nextEntries));
  } catch {
    return;
  }
}

export function getLog(): AuditEntry[] {
  try {
    if (!canUseSessionStorage()) {
      return [];
    }

    const rawLog = window.sessionStorage.getItem(AUDIT_LOG_STORAGE_KEY);

    if (!rawLog) {
      return [];
    }

    const parsedLog = JSON.parse(rawLog) as unknown;

    if (!Array.isArray(parsedLog)) {
      return [];
    }

    return parsedLog.filter((entry): entry is AuditEntry => {
      return (
        typeof entry === "object" &&
        entry !== null &&
        "timestamp" in entry &&
        "action" in entry &&
        "datastoreName" in entry &&
        "entryKey" in entry
      );
    });
  } catch {
    return [];
  }
}
