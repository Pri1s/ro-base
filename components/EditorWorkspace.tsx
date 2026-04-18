"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { InvalidApiKeyState } from "@/components/InvalidApiKeyState";
import {
  deleteEntry,
  getEntry,
  isRobloxAuthError,
  listDataStores,
  listEntries,
  updateEntry,
} from "@/lib/roblox";
import { getLog, logAction, type AuditEntry } from "@/lib/auditLog";

type Mode = "simple" | "expert";

type EntryState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; value: unknown };

interface ToastState {
  tone: "success" | "error";
  message: string;
}

interface EntriesState {
  loading: boolean;
  error: string | null;
  keys: string[];
  visibleCount: number;
  nextCursor: string | null;
  isLoadingMore: boolean;
}

interface ConfirmDialogState {
  action: "save" | "delete";
}

interface EditorWorkspaceProps {
  placeName?: string | null;
  universeId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getValueType(value: unknown): string {
  if (Array.isArray(value)) {
    return "array";
  }

  if (value === null) {
    return "null";
  }

  return typeof value;
}

function getObjectFields(value: unknown): Array<{ key: string; value: unknown }> {
  if (isRecord(value)) {
    return Object.entries(value).map(([key, fieldValue]) => ({ key, value: fieldValue }));
  }

  return [{ key: "Value", value }];
}

function formatFieldLabel(key: string): string {
  if (key === "Value") {
    return key;
  }

  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatDisplayValue(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "number" || typeof value === "boolean" || value === null) {
    return String(value);
  }

  return JSON.stringify(value);
}

function createFieldDrafts(value: unknown): Record<string, string> {
  return Object.fromEntries(
    getObjectFields(value).map((field) => [
      field.key,
      Array.isArray(field.value) || isRecord(field.value)
        ? JSON.stringify(field.value, null, 2)
        : formatDisplayValue(field.value),
    ]),
  );
}

function parseDraftValue(originalValue: unknown, draft: string): unknown {
  const originalType = getValueType(originalValue);

  if (originalType === "number") {
    const parsedNumber = Number(draft);

    if (Number.isNaN(parsedNumber)) {
      throw new Error(`Expected a number for ${String(originalValue)}.`);
    }

    return parsedNumber;
  }

  if (originalType === "boolean") {
    if (draft === "true") {
      return true;
    }

    if (draft === "false") {
      return false;
    }

    throw new Error("Boolean values must be true or false.");
  }

  if (originalType === "null") {
    if (draft === "null") {
      return null;
    }

    throw new Error("Null values must be entered as null.");
  }

  if (originalType === "array" || originalType === "object") {
    try {
      return JSON.parse(draft) as unknown;
    } catch {
      throw new Error("Arrays and objects must be valid JSON.");
    }
  }

  return draft;
}

function createArrayDrafts(value: unknown): Record<string, string[]> {
  if (!isRecord(value)) {
    return {};
  }

  const result: Record<string, string[]> = {};

  for (const [key, fieldValue] of Object.entries(value)) {
    if (Array.isArray(fieldValue)) {
      result[key] = fieldValue.map((item) =>
        typeof item === "object" ? JSON.stringify(item, null, 2) : String(item ?? "null"),
      );
    }
  }

  return result;
}

function buildUpdatedValueWithErrors(
  baseValue: unknown,
  fieldDrafts: Record<string, string>,
  arrayDrafts: Record<string, string[]>,
  errors: Record<string, string>,
): unknown {
  if (!isRecord(baseValue)) {
    try {
      return parseDraftValue(baseValue, fieldDrafts.Value ?? "");
    } catch (e) {
      errors.Value = e instanceof Error ? e.message : "Invalid value";
      return baseValue;
    }
  }

  const nextValue: Record<string, unknown> = {};

  for (const [fieldKey, fieldValue] of Object.entries(baseValue)) {
    if (Array.isArray(fieldValue) && fieldKey in arrayDrafts) {
      const items = arrayDrafts[fieldKey] ?? [];
      const castItems: unknown[] = [];
      let hasError = false;

      for (let i = 0; i < items.length; i++) {
        const originalItem = i < fieldValue.length ? fieldValue[i] : "";

        try {
          castItems.push(parseDraftValue(originalItem, items[i] ?? ""));
        } catch (e) {
          errors[fieldKey] = e instanceof Error ? e.message : "Invalid item in array";
          hasError = true;
          break;
        }
      }

      nextValue[fieldKey] = hasError ? fieldValue : castItems;
    } else {
      try {
        nextValue[fieldKey] = parseDraftValue(fieldValue, fieldDrafts[fieldKey] ?? "");
      } catch (e) {
        errors[fieldKey] = e instanceof Error ? e.message : "Invalid value";
        nextValue[fieldKey] = fieldValue;
      }
    }
  }

  return nextValue;
}


function formatAuditTimestamp(timestamp: string): string {
  const date = new Date(timestamp);

  return Number.isNaN(date.getTime()) ? timestamp : date.toLocaleString();
}

function getHighlightedJsonLines(value: unknown): Array<Array<{ tone: string; text: string }>> {
  const json = JSON.stringify(value, null, 2) ?? "null";

  return json.split("\n").map((line) => {
    const segments: Array<{ tone: string; text: string }> = [];
    const tokenPattern =
      /"(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|true|false|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
    let lastIndex = 0;
    let match = tokenPattern.exec(line);

    while (match) {
      const matchText = match[0];
      const index = match.index ?? 0;

      if (index > lastIndex) {
        segments.push({ tone: "plain", text: line.slice(lastIndex, index) });
      }

      let tone = "plain";

      if (/^".*":?$/.test(matchText) && line.slice(index + matchText.length).trimStart().startsWith(":")) {
        tone = "key";
      } else if (matchText === "true" || matchText === "false" || matchText === "null") {
        tone = "boolean";
      } else if (matchText.startsWith("\"")) {
        tone = "string";
      } else {
        tone = "number";
      }

      segments.push({ tone, text: matchText });
      lastIndex = index + matchText.length;
      match = tokenPattern.exec(line);
    }

    if (lastIndex < line.length) {
      segments.push({ tone: "plain", text: line.slice(lastIndex) });
    }

    return segments;
  });
}

function JsonPreview({ value }: { value: unknown }) {
  const highlightedLines = useMemo(() => getHighlightedJsonLines(value), [value]);

  return (
    <pre className="overflow-x-auto rounded-2xl border border-gray-200 bg-gray-50 p-4 text-sm leading-6 text-gray-700">
      {highlightedLines.map((line, lineIndex) => (
        <div key={lineIndex}>
          {line.map((segment, segmentIndex) => (
            <span
              className={
                segment.tone === "key"
                  ? "text-[#185FA5]"
                  : segment.tone === "string"
                    ? "text-[#0F5C8A]"
                    : segment.tone === "number"
                      ? "text-[#854F0B]"
                      : segment.tone === "boolean"
                        ? "text-[#993556]"
                        : "text-gray-700"
              }
              key={`${lineIndex}-${segmentIndex}`}
            >
              {segment.text}
            </span>
          ))}
        </div>
      ))}
    </pre>
  );
}

function FieldValue({
  value,
  simpleMode,
}: {
  value: unknown;
  simpleMode: boolean;
}) {
  if (Array.isArray(value)) {
    return (
      <ul className="space-y-2">
        {value.map((item, index) => (
          <li className="flex items-start gap-2 text-sm text-gray-700" key={index}>
            <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#60A5FA]" />
            <span>{typeof item === "object" ? JSON.stringify(item) : String(item)}</span>
          </li>
        ))}
      </ul>
    );
  }

  if (isRecord(value)) {
    return (
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600">
        {simpleMode ? "Nested object" : JSON.stringify(value)}
      </div>
    );
  }

  return <p className="text-sm text-gray-800">{typeof value === "boolean" ? String(value) : String(value ?? "null")}</p>;
}

export function EditorWorkspace({ placeName, universeId }: EditorWorkspaceProps) {
  const [datastores, setDatastores] = useState<string[]>([]);
  const [datastoresLoading, setDatastoresLoading] = useState(true);
  const [datastoresError, setDatastoresError] = useState<string | null>(null);
  const [selectedDatastore, setSelectedDatastore] = useState<string | null>(null);
  const [entriesState, setEntriesState] = useState<EntriesState>({
    loading: false,
    error: null,
    keys: [],
    visibleCount: 50,
    nextCursor: null,
    isLoadingMore: false,
  });
  const [selectedEntryKey, setSelectedEntryKey] = useState<string | null>(null);
  const [entryState, setEntryState] = useState<EntryState>({ status: "idle" });
  const [mode, setMode] = useState<Mode>("simple");
  const [searchQuery, setSearchQuery] = useState("");
  const [showRawJson, setShowRawJson] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [fieldDrafts, setFieldDrafts] = useState<Record<string, string>>({});
  const [rawJsonDraft, setRawJsonDraft] = useState("");
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [newEntryDialog, setNewEntryDialog] = useState<{ keyDraft: string; isCreating: boolean } | null>(null);
  const [newDatastoreDialog, setNewDatastoreDialog] = useState<{ nameDraft: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [arrayDrafts, setArrayDrafts] = useState<Record<string, string[]>>({});
  const [toast, setToast] = useState<ToastState | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [datastoreRefreshKey, setDatastoreRefreshKey] = useState(0);
  const [entriesRefreshKey, setEntriesRefreshKey] = useState(0);
  const [invalidApiKey, setInvalidApiKey] = useState(false);

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setToast(null);
    }, 2800);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [toast]);

  useEffect(() => {
    setAuditEntries(getLog().slice().reverse());

    let isActive = true;

    async function loadDatastores() {
      setDatastoresLoading(true);
      setDatastoresError(null);
      setInvalidApiKey(false);

      try {
        const datastoreNames = await listDataStores(universeId);

        if (!isActive) {
          return;
        }

        setDatastores(datastoreNames);
        setSelectedDatastore((currentValue) => currentValue ?? datastoreNames[0] ?? null);
      } catch (error) {
        if (!isActive) {
          return;
        }

        if (isRobloxAuthError(error)) {
          setInvalidApiKey(true);
          return;
        }

        setDatastoresError(
          error instanceof Error ? error.message : "Failed to load your DataStores.",
        );
      } finally {
        if (isActive) {
          setDatastoresLoading(false);
        }
      }
    }

    void loadDatastores();

    return () => {
      isActive = false;
    };
  }, [datastoreRefreshKey, universeId]);

  useEffect(() => {
    if (!selectedDatastore) {
      return;
    }

    const activeDatastore = selectedDatastore;
    let isActive = true;

    async function loadEntries() {
      setEntriesState({
        loading: true,
        error: null,
        keys: [],
        visibleCount: 50,
        nextCursor: null,
        isLoadingMore: false,
      });
      setSelectedEntryKey(null);
      setEntryState({ status: "idle" });
      setIsEditing(false);
      setShowRawJson(false);
      setInvalidApiKey(false);

      try {
        const result = await listEntries(universeId, activeDatastore);

        if (!isActive) {
          return;
        }

        setEntriesState({
          loading: false,
          error: null,
          keys: result.keys,
          visibleCount: 50,
          nextCursor: result.nextCursor,
          isLoadingMore: false,
        });
      } catch (error) {
        if (!isActive) {
          return;
        }

        if (isRobloxAuthError(error)) {
          setInvalidApiKey(true);
          return;
        }

        setEntriesState({
          loading: false,
          error: error instanceof Error ? error.message : "Failed to load entries.",
          keys: [],
          visibleCount: 50,
          nextCursor: null,
          isLoadingMore: false,
        });
      }
    }

    void loadEntries();

    return () => {
      isActive = false;
    };
  }, [entriesRefreshKey, selectedDatastore, universeId]);

  async function loadSelectedEntry(entryKey: string) {
    if (!selectedDatastore) {
      return;
    }

    setSelectedEntryKey(entryKey);
    setEntryState({ status: "loading" });
    setIsEditing(false);
    setShowRawJson(false);

    try {
      const entryValue = await getEntry(universeId, selectedDatastore, entryKey);

      setEntryState({ status: "success", value: entryValue });
      setFieldDrafts(createFieldDrafts(entryValue));
      setRawJsonDraft(JSON.stringify(entryValue, null, 2));
    } catch (error) {
      if (isRobloxAuthError(error)) {
        setInvalidApiKey(true);
        return;
      }

      setEntryState({
        status: "error",
        message: error instanceof Error ? error.message : "Failed to load entry.",
      });
    }
  }

  async function loadMoreEntries() {
    if (!selectedDatastore || !entriesState.nextCursor || entriesState.isLoadingMore) {
      return;
    }

    setEntriesState((s) => ({ ...s, isLoadingMore: true }));

    try {
      const result = await listEntries(universeId, selectedDatastore, entriesState.nextCursor);

      setEntriesState((s) => ({
        ...s,
        keys: [...s.keys, ...result.keys],
        nextCursor: result.nextCursor,
        isLoadingMore: false,
      }));
    } catch (error) {
      if (isRobloxAuthError(error)) {
        setInvalidApiKey(true);
        return;
      }

      setToast({
        tone: "error",
        message: error instanceof Error ? error.message : "Failed to load more entries.",
      });
      setEntriesState((s) => ({ ...s, isLoadingMore: false }));
    }
  }

  function refreshHistory() {
    setAuditEntries(getLog().slice().reverse());
  }

  function startEditing() {
    if (entryState.status !== "success") {
      return;
    }

    setFieldDrafts(createFieldDrafts(entryState.value));
    setRawJsonDraft(JSON.stringify(entryState.value, null, 2));
    setArrayDrafts(createArrayDrafts(entryState.value));
    setFieldErrors({});
    setIsEditing(true);
  }

  function cancelEditing() {
    if (entryState.status !== "success") {
      setIsEditing(false);
      return;
    }

    setFieldDrafts(createFieldDrafts(entryState.value));
    setRawJsonDraft(JSON.stringify(entryState.value, null, 2));
    setArrayDrafts(createArrayDrafts(entryState.value));
    setFieldErrors({});
    setIsEditing(false);
  }

  function getPendingValue(): unknown {
    if (entryState.status !== "success") {
      throw new Error("Entry is not ready to edit.");
    }

    if (mode === "expert" && showRawJson) {
      try {
        return JSON.parse(rawJsonDraft) as unknown;
      } catch {
        throw new Error("Raw JSON must be valid before you can save.");
      }
    }

    const errors: Record<string, string> = {};
    const result = buildUpdatedValueWithErrors(
      entryState.value,
      fieldDrafts,
      arrayDrafts,
      errors,
    );

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      throw new Error("Fix the highlighted fields before saving.");
    }

    return result;
  }

  async function confirmSave() {
    if (!selectedDatastore || !selectedEntryKey || entryState.status !== "success") {
      return;
    }

    setIsSaving(true);

    try {
      const nextValue = getPendingValue();

      await updateEntry(universeId, selectedDatastore, selectedEntryKey, nextValue);

      logAction({
        timestamp: new Date().toISOString(),
        action: "edit",
        experienceId: null,
        datastoreName: selectedDatastore,
        entryKey: selectedEntryKey,
        previousValue: entryState.value,
        newValue: nextValue,
      });
      refreshHistory();
      setToast({ tone: "success", message: "Saved" });
      setIsEditing(false);
      setConfirmDialog(null);
      await loadSelectedEntry(selectedEntryKey);
    } catch (error) {
      if (isRobloxAuthError(error)) {
        setInvalidApiKey(true);
        return;
      }

      setToast({
        tone: "error",
        message: error instanceof Error ? error.message : "Failed to save changes.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  async function confirmDelete() {
    if (!selectedDatastore || !selectedEntryKey) {
      return;
    }

    setIsDeleting(true);

    try {
      const previousValue = entryState.status === "success" ? entryState.value : undefined;

      await deleteEntry(universeId, selectedDatastore, selectedEntryKey);

      logAction({
        timestamp: new Date().toISOString(),
        action: "delete",
        experienceId: null,
        datastoreName: selectedDatastore,
        entryKey: selectedEntryKey,
        previousValue,
      });
      refreshHistory();
      setEntriesState((currentState) => ({
        ...currentState,
        keys: currentState.keys.filter((key) => key !== selectedEntryKey),
      }));
      setSelectedEntryKey(null);
      setEntryState({ status: "idle" });
      setConfirmDialog(null);
      setIsEditing(false);
      setToast({ tone: "success", message: "Deleted" });
    } catch (error) {
      if (isRobloxAuthError(error)) {
        setInvalidApiKey(true);
        return;
      }

      setToast({
        tone: "error",
        message: error instanceof Error ? error.message : "Failed to delete entry.",
      });
    } finally {
      setIsDeleting(false);
    }
  }

  async function createNewEntry() {
    if (!newEntryDialog) {
      return;
    }

    if (!selectedDatastore) {
      setToast({ tone: "error", message: "Select a DataStore first." });
      setNewEntryDialog(null);
      return;
    }

    const key = newEntryDialog.keyDraft.trim();

    if (!key) {
      return;
    }

    setNewEntryDialog((d) => d && { ...d, isCreating: true });

    try {
      const initialValue = {};

      await updateEntry(universeId, selectedDatastore, key, initialValue);

      logAction({
        timestamp: new Date().toISOString(),
        action: "edit",
        experienceId: null,
        datastoreName: selectedDatastore,
        entryKey: key,
        previousValue: undefined,
        newValue: initialValue,
      });
      refreshHistory();

      setEntriesState((currentState) => ({
        ...currentState,
        keys: currentState.keys.includes(key) ? currentState.keys : [key, ...currentState.keys],
      }));

      setSelectedEntryKey(key);
      setEntryState({ status: "success", value: initialValue });
      setFieldDrafts({});
      setRawJsonDraft(JSON.stringify(initialValue, null, 2));
      setIsEditing(true);
      setNewEntryDialog(null);
      setToast({ tone: "success", message: "Entry created" });
    } catch (error) {
      if (isRobloxAuthError(error)) {
        setInvalidApiKey(true);
        return;
      }

      setToast({
        tone: "error",
        message: error instanceof Error ? error.message : "Failed to create entry.",
      });
      setNewEntryDialog((d) => d && { ...d, isCreating: false });
    }
  }

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    if (!query) {
      return entriesState.keys;
    }

    return entriesState.keys.filter((entryKey) => entryKey.toLowerCase().includes(query));
  }, [entriesState.keys, searchQuery]);

  const visibleEntries = filteredEntries.slice(0, entriesState.visibleCount);
  const hasMoreEntries = filteredEntries.length > entriesState.visibleCount;
  const entryFields = entryState.status === "success" ? getObjectFields(entryState.value) : [];

  function closeEntryPanel() {
    setSelectedEntryKey(null);
    setEntryState({ status: "idle" });
    setIsEditing(false);
  }

  function renderEntryPanel(className: string, showBackArrow: boolean) {
    if (!selectedEntryKey) {
      return null;
    }

    return (
      <aside className={className}>
        <div className="border-b border-gray-200 px-5 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              {showBackArrow ? (
                <button
                  className="mt-0.5 rounded-lg border border-gray-200 px-2 py-1 text-sm text-gray-500 transition hover:bg-gray-50 hover:text-gray-900"
                  onClick={closeEntryPanel}
                  type="button"
                >
                  ←
                </button>
              ) : null}
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold text-gray-900">
                  {selectedEntryKey}
                </h2>
                <p className="truncate text-sm text-gray-500">{selectedDatastore} · entry</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {mode === "expert" && entryState.status === "success" ? (
                <button
                  className="text-xs font-semibold uppercase tracking-[0.14em] text-[#60A5FA]"
                  onClick={() => setShowRawJson((currentValue) => !currentValue)}
                  type="button"
                >
                  {showRawJson ? "Field view" : "Raw JSON"}
                </button>
              ) : null}
              <button
                className="rounded-lg border border-gray-200 px-2 py-1 text-sm text-gray-500 transition hover:bg-gray-50 hover:text-gray-900"
                onClick={closeEntryPanel}
                type="button"
              >
                X
              </button>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {entryState.status === "loading" ? (
            <div className="flex h-full items-center justify-center">
              <div className="space-y-3 text-center">
                <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-[#60A5FA] border-t-transparent" />
                <p className="text-sm text-gray-500">Loading entry...</p>
              </div>
            </div>
          ) : entryState.status === "error" ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm text-red-600">{entryState.message}</p>
              <button
                className="mt-4 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700"
                onClick={() => void loadSelectedEntry(selectedEntryKey)}
                type="button"
              >
                Retry
              </button>
            </div>
          ) : entryState.status === "success" ? (
            mode === "expert" && showRawJson ? (
              isEditing ? (
                <div>
                  <textarea
                    className="h-[420px] w-full rounded-2xl border border-gray-200 bg-gray-50 p-4 font-mono text-sm text-gray-900 outline-none transition focus:border-[#60A5FA] focus:bg-white"
                    onChange={(event) => setRawJsonDraft(event.target.value)}
                    value={rawJsonDraft}
                  />
                  <p className="mt-3 text-xs text-gray-400">
                    Raw JSON must be valid before you can save changes.
                  </p>
                </div>
              ) : (
                <JsonPreview value={entryState.value} />
              )
            ) : (
              <div className="space-y-4">
                {entryFields.map((field) => {
                  const fieldType = getValueType(field.value);
                  const isArray = fieldType === "array";
                  const isObject = fieldType === "object";
                  const fieldError = fieldErrors[field.key];

                  return (
                    <div
                      className={[
                        "rounded-2xl border p-4",
                        fieldError ? "border-red-300" : "border-gray-200",
                      ].join(" ")}
                      key={field.key}
                    >
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-gray-900">
                          {formatFieldLabel(field.key)}
                        </p>
                        <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">
                          {fieldType}
                        </span>
                      </div>

                      {isEditing ? (
                        isArray && mode === "simple" ? (
                          <div className="space-y-2">
                            {(arrayDrafts[field.key] ?? []).map((item, idx) => (
                              <div className="flex items-center gap-2" key={idx}>
                                <input
                                  className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-[#60A5FA] focus:bg-white"
                                  onChange={(e) => {
                                    setFieldErrors((prev) => { const next = { ...prev }; delete next[field.key]; return next; });
                                    setArrayDrafts((prev) => {
                                      const items = [...(prev[field.key] ?? [])];
                                      items[idx] = e.target.value;
                                      return { ...prev, [field.key]: items };
                                    });
                                  }}
                                  type="text"
                                  value={item}
                                />
                                <button
                                  className="rounded-lg border border-gray-200 px-2 py-2 text-xs text-gray-500 transition hover:bg-red-50 hover:text-red-600"
                                  onClick={() => {
                                    setArrayDrafts((prev) => {
                                      const items = [...(prev[field.key] ?? [])];
                                      items.splice(idx, 1);
                                      return { ...prev, [field.key]: items };
                                    });
                                  }}
                                  type="button"
                                >
                                  ✕
                                </button>
                              </div>
                            ))}
                            <button
                              className="mt-1 text-xs font-semibold text-[#60A5FA] transition hover:text-[#3b82f6]"
                              onClick={() =>
                                setArrayDrafts((prev) => ({
                                  ...prev,
                                  [field.key]: [...(prev[field.key] ?? []), ""],
                                }))
                              }
                              type="button"
                            >
                              + Add item
                            </button>
                          </div>
                        ) : isObject && mode === "simple" ? (
                          <div>
                            <p className="mb-2 text-xs text-gray-400">Nested object — edit as JSON</p>
                            <textarea
                              className={[
                                "h-28 w-full rounded-xl border bg-gray-50 px-3 py-2 font-mono text-sm text-gray-900 outline-none transition focus:bg-white",
                                fieldError ? "border-red-300 focus:border-red-400" : "border-gray-200 focus:border-[#60A5FA]",
                              ].join(" ")}
                              onChange={(e) => {
                                setFieldErrors((prev) => { const next = { ...prev }; delete next[field.key]; return next; });
                                setFieldDrafts((prev) => ({ ...prev, [field.key]: e.target.value }));
                              }}
                              value={fieldDrafts[field.key] ?? ""}
                            />
                          </div>
                        ) : isArray || isObject ? (
                          <textarea
                            className="h-28 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-[#60A5FA] focus:bg-white"
                            onChange={(event) => {
                              setFieldErrors((prev) => { const next = { ...prev }; delete next[field.key]; return next; });
                              setFieldDrafts((currentValue) => ({
                                ...currentValue,
                                [field.key]: event.target.value,
                              }));
                            }}
                            value={fieldDrafts[field.key] ?? ""}
                          />
                        ) : (
                          <input
                            className={[
                              "w-full rounded-xl border bg-gray-50 px-3 py-2 text-sm text-gray-900 outline-none transition focus:bg-white",
                              fieldError ? "border-red-300 focus:border-red-400" : "border-gray-200 focus:border-[#60A5FA]",
                            ].join(" ")}
                            onChange={(event) => {
                              setFieldErrors((prev) => { const next = { ...prev }; delete next[field.key]; return next; });
                              setFieldDrafts((currentValue) => ({
                                ...currentValue,
                                [field.key]: event.target.value,
                              }));
                            }}
                            type="text"
                            value={fieldDrafts[field.key] ?? ""}
                          />
                        )
                      ) : (
                        <FieldValue simpleMode={mode === "simple"} value={field.value} />
                      )}

                      {fieldError ? (
                        <p className="mt-2 text-xs text-red-600">{fieldError}</p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">
              Select an entry to inspect it here.
            </div>
          )}
        </div>

        <div className="border-t border-gray-200 px-5 py-4">
          <div className="flex gap-3">
            {isEditing ? (
              <>
                <button
                  className="flex-1 rounded-xl bg-[#60A5FA] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#3B82F6] disabled:bg-[#BFDBFE]"
                  disabled={
                    isSaving ||
                    (mode === "expert" &&
                      showRawJson &&
                      (() => {
                        try {
                          JSON.parse(rawJsonDraft);
                          return false;
                        } catch {
                          return true;
                        }
                      })())
                  }
                  onClick={() => {
                    try {
                      getPendingValue();
                      setConfirmDialog({ action: "save" });
                    } catch {
                      // fieldErrors already set by getPendingValue; do not open dialog
                    }
                  }}
                  type="button"
                >
                  {isSaving ? "Saving..." : "Save changes"}
                </button>
                <button
                  className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
                  disabled={isSaving}
                  onClick={cancelEditing}
                  type="button"
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  className="flex-1 rounded-xl bg-[#60A5FA] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#3B82F6]"
                  disabled={entryState.status !== "success"}
                  onClick={startEditing}
                  type="button"
                >
                  Edit
                </button>
                <button
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100"
                  disabled={entryState.status !== "success"}
                  onClick={() => setConfirmDialog({ action: "delete" })}
                  type="button"
                >
                  Delete
                </button>
              </>
            )}
          </div>
        </div>
      </aside>
    );
  }

  if (invalidApiKey) {
    return <InvalidApiKeyState />;
  }

  return (
    <>
      <main className="flex min-h-screen items-center justify-center bg-gray-50 px-6 py-16 md:hidden">
        <div className="w-full max-w-md rounded-3xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <p className="text-lg font-semibold text-gray-900">RoBase works best on a larger screen.</p>
          <p className="mt-3 text-sm leading-6 text-gray-500">
            Use a tablet or desktop with at least 768px of width to browse and edit your
            DataStores comfortably.
          </p>
        </div>
      </main>

      <main className="relative hidden h-screen overflow-hidden bg-gray-50 md:block">
        <div className="flex h-full">
        <aside className="flex h-full w-[220px] flex-col border-r border-gray-200 bg-[#F3F8FF]">
          <div className="border-b border-gray-200 p-5">
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#60A5FA]" />
                <span className="truncate text-sm font-semibold text-gray-900">
                  {placeName ?? `Universe ${universeId}`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-5">
            <p className="px-2 text-xs font-semibold uppercase tracking-[0.16em] text-gray-400">
              DataStores
            </p>

            <div className="mt-4 space-y-2">
              {datastoresLoading ? (
                Array.from({ length: 6 }).map((_, index) => (
                  <div
                    className="h-10 animate-pulse rounded-xl bg-gray-200"
                    key={index}
                  />
                ))
              ) : datastoresError ? (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
                  <p>{datastoresError}</p>
                  <button
                    className="mt-3 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700"
                    onClick={() => setDatastoreRefreshKey((currentValue) => currentValue + 1)}
                    type="button"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                datastores.map((datastoreName) => (
                  <button
                    className={[
                      "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition",
                      selectedDatastore === datastoreName
                        ? "bg-white font-semibold text-gray-900 shadow-sm"
                        : "text-gray-600 hover:bg-white/70",
                    ].join(" ")}
                    key={datastoreName}
                    onClick={() => setSelectedDatastore(datastoreName)}
                    type="button"
                  >
                    <span className="truncate">{datastoreName}</span>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="border-t border-gray-200 p-4 space-y-1">
            <button
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#60A5FA] transition hover:bg-white/70"
              onClick={() => setNewDatastoreDialog({ nameDraft: "" })}
              type="button"
            >
              + New DataStore
            </button>
            <Link
              className="block rounded-xl px-3 py-2 text-sm font-medium text-gray-500 transition hover:bg-white hover:text-gray-900"
              href="/places"
            >
              All places
            </Link>
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <header className="border-b border-gray-200 bg-white px-6 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-[200px] flex-1">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-400">
                  Browsing
                </p>
                <h1 className="truncate text-xl font-semibold text-gray-900">
                  {selectedDatastore ?? "Select a DataStore"}
                </h1>
              </div>

              <input
                className="min-w-[200px] flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#60A5FA] focus:bg-white"
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search by key..."
                type="text"
                value={searchQuery}
              />

              <div className="flex items-center rounded-xl border border-gray-200 bg-gray-50 p-1">
                {(["simple", "expert"] as Mode[]).map((nextMode) => (
                  <button
                    className={[
                      "rounded-lg px-3 py-2 text-sm font-medium transition",
                      mode === nextMode
                        ? "bg-white text-gray-900 shadow-sm"
                        : "text-gray-500 hover:text-gray-900",
                    ].join(" ")}
                    key={nextMode}
                    onClick={() => {
                      setMode(nextMode);
                      if (nextMode === "simple") {
                        setShowRawJson(false);
                      }
                    }}
                    type="button"
                  >
                    {nextMode === "simple" ? "Simple" : "Expert"}
                  </button>
                ))}
              </div>

              <button
                className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:border-gray-300 hover:bg-gray-50"
                onClick={() => {
                  refreshHistory();
                  setHistoryOpen(true);
                }}
                type="button"
              >
                History
              </button>

              <button
                className="rounded-xl bg-[#60A5FA] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#3b82f6]"
                onClick={() => setNewEntryDialog({ keyDraft: "", isCreating: false })}
                type="button"
              >
                + New entry
              </button>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            {!entriesState.loading && entriesState.keys.length > 0 ? (
              <p className="mb-3 text-xs text-gray-400">
                Showing {entriesState.keys.length} entr{entriesState.keys.length === 1 ? "y" : "ies"}
                {entriesState.nextCursor ? " — more available" : ""}
              </p>
            ) : null}
            <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em] text-gray-400">
                      Key
                    </th>
                    {mode === "expert" ? (
                      <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em] text-gray-400">
                        Updated
                      </th>
                    ) : null}
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em] text-gray-400">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {entriesState.loading ? (
                    Array.from({ length: 8 }).map((_, index) => (
                      <tr key={index}>
                        <td className="px-5 py-4" colSpan={mode === "expert" ? 3 : 2}>
                          <div className="h-6 animate-pulse rounded bg-gray-200" />
                        </td>
                      </tr>
                    ))
                  ) : entriesState.error ? (
                    <tr>
                      <td className="px-5 py-8" colSpan={mode === "expert" ? 3 : 2}>
                        <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
                          <p className="text-sm text-red-600">{entriesState.error}</p>
                          <button
                            className="mt-4 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700"
                            onClick={() => setEntriesRefreshKey((currentValue) => currentValue + 1)}
                            type="button"
                          >
                            Retry
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : visibleEntries.length === 0 ? (
                    <tr>
                      <td
                        className="px-5 py-12 text-center text-sm text-gray-400"
                        colSpan={mode === "expert" ? 3 : 2}
                      >
                        No entries matched this DataStore yet.
                      </td>
                    </tr>
                  ) : (
                    visibleEntries.map((entryKey) => (
                      <tr
                        className={[
                          "cursor-pointer transition hover:bg-[#EEF6FF]",
                          selectedEntryKey === entryKey ? "bg-[#DBEAFE]" : "bg-white",
                        ].join(" ")}
                        key={entryKey}
                        onClick={() => void loadSelectedEntry(entryKey)}
                      >
                        <td className="px-5 py-4 font-mono text-sm text-gray-900">{entryKey}</td>
                        {mode === "expert" ? (
                          <td className="px-5 py-4 text-sm text-gray-500">unknown</td>
                        ) : null}
                        <td className="px-5 py-4">
                          <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-sky-700">
                            saved
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {hasMoreEntries || entriesState.nextCursor ? (
                <div className="flex gap-3 border-t border-gray-200 bg-white px-5 py-4">
                  {hasMoreEntries ? (
                    <button
                      className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-gray-300 hover:bg-gray-50"
                      onClick={() =>
                        setEntriesState((currentState) => ({
                          ...currentState,
                          visibleCount: currentState.visibleCount + 50,
                        }))
                      }
                      type="button"
                    >
                      Show more
                    </button>
                  ) : null}
                  {entriesState.nextCursor ? (
                    <button
                      className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-gray-300 hover:bg-gray-50 disabled:opacity-50"
                      disabled={entriesState.isLoadingMore}
                      onClick={() => void loadMoreEntries()}
                      type="button"
                    >
                      {entriesState.isLoadingMore ? (
                        <>
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-gray-400 border-t-transparent" />
                          Loading…
                        </>
                      ) : (
                        "Load more from Roblox"
                      )}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {selectedEntryKey ? renderEntryPanel("hidden h-full w-[320px] flex-col border-l border-gray-200 bg-white lg:flex", false) : null}
        </div>

        {selectedEntryKey ? (
          <>
            <div
              className="absolute inset-0 z-10 hidden bg-black/20 md:block lg:hidden"
              onClick={closeEntryPanel}
            />
            {renderEntryPanel(
              "absolute inset-y-0 right-0 z-20 hidden w-full max-w-[420px] flex-col border-l border-gray-200 bg-white shadow-xl md:flex lg:hidden",
              true,
            )}
          </>
        ) : null}

      {historyOpen ? (
        <div className="absolute inset-0 z-20 bg-black/20">
          <div className="absolute right-0 top-0 flex h-full w-[360px] flex-col border-l border-gray-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">History</h3>
                <p className="text-sm text-gray-500">
                  Recent edits and deletes stored in this browser.
                </p>
              </div>
              <button
                className="rounded-lg border border-gray-200 px-2 py-1 text-sm text-gray-500"
                onClick={() => setHistoryOpen(false)}
                type="button"
              >
                X
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {auditEntries.length === 0 ? (
                <p className="text-sm text-gray-400">No audit history yet.</p>
              ) : (
                <div className="space-y-3">
                  {auditEntries.map((entry, index) => (
                    <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4" key={`${entry.timestamp}-${index}`}>
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={[
                            "rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em]",
                            entry.action === "edit"
                              ? "bg-sky-100 text-sky-700"
                              : "bg-red-100 text-red-700",
                          ].join(" ")}
                        >
                          {entry.action}
                        </span>
                        <span className="text-xs text-gray-400">
                          {formatAuditTimestamp(entry.timestamp)}
                        </span>
                      </div>
                      <p className="mt-3 text-sm font-semibold text-gray-900">{entry.datastoreName}</p>
                      <p className="mt-1 font-mono text-xs text-gray-500">{entry.entryKey}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {confirmDialog ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/30 px-6">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            {confirmDialog.action === "save" ? (
              <>
                <h3 className="text-xl font-semibold text-gray-900">
                  Save changes to {selectedEntryKey}?
                </h3>
                <p className="mt-3 text-sm leading-6 text-gray-500">
                  This will overwrite the current value.
                </p>
                <div className="mt-6 flex justify-end gap-3">
                  <button
                    className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700"
                    disabled={isSaving}
                    onClick={() => setConfirmDialog(null)}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="rounded-xl bg-[#60A5FA] px-4 py-2.5 text-sm font-semibold text-white"
                    disabled={isSaving}
                    onClick={() => void confirmSave()}
                    type="button"
                  >
                    {isSaving ? "Saving..." : "Confirm save"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-xl font-semibold text-red-700">Delete {selectedEntryKey}?</h3>
                <p className="mt-3 text-sm leading-6 text-gray-500">
                  This permanently removes the entry from {selectedDatastore}. This cannot be
                  undone.
                </p>
                <div className="mt-6 flex justify-end gap-3">
                  <button
                    className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700"
                    disabled={isDeleting}
                    onClick={() => setConfirmDialog(null)}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white"
                    disabled={isDeleting}
                    onClick={() => void confirmDelete()}
                    type="button"
                  >
                    {isDeleting ? "Deleting..." : "Yes, delete"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {newEntryDialog ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/30 px-6">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-semibold text-gray-900">New entry</h3>
            <p className="mt-3 text-sm leading-6 text-gray-500">
              Enter a key for the new entry in {selectedDatastore}.
            </p>
            <input
              autoFocus
              className="mt-4 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#60A5FA] focus:bg-white"
              disabled={newEntryDialog.isCreating}
              onChange={(e) =>
                setNewEntryDialog((d) => d && { ...d, keyDraft: e.target.value })
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" && !newEntryDialog.isCreating) {
                  void createNewEntry();
                } else if (e.key === "Escape") {
                  setNewEntryDialog(null);
                }
              }}
              placeholder="e.g. player_12345"
              type="text"
              value={newEntryDialog.keyDraft}
            />
            <div className="mt-6 flex justify-end gap-3">
              <button
                className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700"
                disabled={newEntryDialog.isCreating}
                onClick={() => setNewEntryDialog(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-xl bg-[#60A5FA] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                disabled={!newEntryDialog.keyDraft.trim() || newEntryDialog.isCreating}
                onClick={() => void createNewEntry()}
                type="button"
              >
                {newEntryDialog.isCreating ? "Creating..." : "Create entry"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {newDatastoreDialog ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/30 px-6">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-semibold text-gray-900">New DataStore</h3>
            <input
              autoFocus
              className="mt-4 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#60A5FA] focus:bg-white"
              onChange={(e) =>
                setNewDatastoreDialog((d) => d && { nameDraft: e.target.value })
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" && newDatastoreDialog.nameDraft.trim()) {
                  const name = newDatastoreDialog.nameDraft.trim();
                  setDatastores((prev) => prev.includes(name) ? prev : [name, ...prev]);
                  setSelectedDatastore(name);
                  setNewDatastoreDialog(null);
                } else if (e.key === "Escape") {
                  setNewDatastoreDialog(null);
                }
              }}
              placeholder="e.g. PlayerData"
              type="text"
              value={newDatastoreDialog.nameDraft}
            />
            <p className="mt-3 text-sm leading-6 text-gray-500">
              DataStores are created automatically in Roblox when their first entry is written.
              Clicking Create will add it to your sidebar — it will appear in Roblox once you
              save your first entry.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700"
                onClick={() => setNewDatastoreDialog(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-xl bg-[#60A5FA] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                disabled={!newDatastoreDialog.nameDraft.trim()}
                onClick={() => {
                  const name = newDatastoreDialog.nameDraft.trim();
                  setDatastores((prev) => prev.includes(name) ? prev : [name, ...prev]);
                  setSelectedDatastore(name);
                  setNewDatastoreDialog(null);
                }}
                type="button"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div className="absolute bottom-6 right-6 z-40">
          <div
            className={[
              "rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg",
              toast.tone === "success" ? "bg-sky-500 text-white" : "bg-red-600 text-white",
            ].join(" ")}
          >
            {toast.message}
          </div>
        </div>
      ) : null}
      </main>
    </>
  );
}
