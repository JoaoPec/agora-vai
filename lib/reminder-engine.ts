import type { ReminderConfig, Todo } from "./types";
import { DEFAULT_INTERVAL_MS } from "./types";

export function defaultReminder(createdAt: Date): Pick<Todo, "reminder" | "nextAt"> {
  const reminder: ReminderConfig = { mode: "interval", everyMs: DEFAULT_INTERVAL_MS };
  return {
    reminder,
    nextAt: new Date(createdAt.getTime() + DEFAULT_INTERVAL_MS).toISOString(),
  };
}

export function buildReminderFromForm(
  input: {
    kind: "default" | "once" | "interval";
    onceLocal: string;
    intervalValue: number;
    intervalUnit: "minutes" | "hours" | "days";
  },
  anchor: Date = new Date()
): Pick<Todo, "reminder" | "nextAt"> {
  if (input.kind === "default") {
    return defaultReminder(anchor);
  }
  if (input.kind === "once") {
    if (!input.onceLocal) {
      return defaultReminder(anchor);
    }
    const at = localDatetimeToIso(input.onceLocal);
    if (!at || new Date(at).getTime() <= anchor.getTime()) {
      return defaultReminder(anchor);
    }
    return {
      reminder: { mode: "once", at },
      nextAt: at,
    };
  }
  const everyMs = toMs(input.intervalValue, input.intervalUnit);
  if (!everyMs || everyMs < 60_000) {
    return defaultReminder(anchor);
  }
  return {
    reminder: { mode: "interval", everyMs },
    nextAt: new Date(anchor.getTime() + everyMs).toISOString(),
  };
}

function toMs(value: number, unit: "minutes" | "hours" | "days"): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  switch (unit) {
    case "minutes":
      return value * 60_000;
    case "hours":
      return value * 3_600_000;
    case "days":
      return value * 86_400_000;
    default:
      return 0;
  }
}

/** `datetime-local` value (YYYY-MM-DDTHH:mm) → ISO assumindo fuso local */
export function localDatetimeToIso(local: string): string | null {
  const d = new Date(local);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function shouldFire(todo: Todo, now: number): boolean {
  if (todo.done || !todo.nextAt) return false;
  return now >= new Date(todo.nextAt).getTime();
}

export function afterFire(todo: Todo, now: number): Todo {
  if (todo.reminder.mode === "once") {
    return { ...todo, nextAt: null };
  }
  return {
    ...todo,
    nextAt: new Date(now + todo.reminder.everyMs).toISOString(),
  };
}

export function reminderLabel(todo: Todo): string {
  if (todo.reminder.mode === "once") {
    const d = new Date(todo.reminder.at);
    return `Uma vez: ${d.toLocaleString("pt-BR")}`;
  }
  if (todo.reminder.everyMs === DEFAULT_INTERVAL_MS) {
    return "A cada 24 h (padrão)";
  }
  return `A cada ${formatEvery(todo.reminder.everyMs)}`;
}

function formatEvery(ms: number): string {
  if (ms % 86_400_000 === 0) {
    const n = ms / 86_400_000;
    return `${n} dia${n > 1 ? "s" : ""}`;
  }
  if (ms % 3_600_000 === 0) {
    const n = ms / 3_600_000;
    return `${n} hora${n > 1 ? "s" : ""}`;
  }
  if (ms % 60_000 === 0) {
    const n = ms / 60_000;
    return `${n} min`;
  }
  return `${Math.round(ms / 1000)} s`;
}
