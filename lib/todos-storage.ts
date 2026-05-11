import type { Todo } from "./types";
import { DEFAULT_INTERVAL_MS } from "./types";

const KEY = "agora-vai-todos";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function parseTodo(raw: unknown): Todo | null {
  if (!isRecord(raw)) return null;
  const id = raw.id;
  const title = raw.title;
  const done = raw.done;
  const createdAt = raw.createdAt;
  const reminder = raw.reminder;
  const nextAt = raw.nextAt;
  if (typeof id !== "string" || typeof title !== "string" || typeof done !== "boolean") {
    return null;
  }
  if (typeof createdAt !== "string") return null;
  if (!isRecord(reminder) || typeof reminder.mode !== "string") return null;

  let validReminder: Todo["reminder"];
  if (reminder.mode === "once" && typeof reminder.at === "string") {
    validReminder = { mode: "once", at: reminder.at };
  } else if (
    reminder.mode === "interval" &&
    typeof reminder.everyMs === "number" &&
    Number.isFinite(reminder.everyMs)
  ) {
    validReminder = { mode: "interval", everyMs: reminder.everyMs };
  } else {
    validReminder = { mode: "interval", everyMs: DEFAULT_INTERVAL_MS };
  }

  let validNextAt: string | null = null;
  if (nextAt === null) validNextAt = null;
  else if (typeof nextAt === "string") validNextAt = nextAt;

  return {
    id,
    title,
    done,
    createdAt,
    reminder: validReminder,
    nextAt: validNextAt,
  };
}

export function loadTodos(): Todo[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(parseTodo).filter((t): t is Todo => t !== null);
  } catch {
    return [];
  }
}

export function saveTodos(todos: Todo[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(todos));
  } catch {
    // quota / private mode
  }
}
