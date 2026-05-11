"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  afterFire,
  buildReminderFromForm,
  defaultReminder,
  reminderLabel,
  shouldFire,
} from "@/lib/reminder-engine";
import { loadTodos, saveTodos } from "@/lib/todos-storage";
import type { Todo } from "@/lib/types";
import { DEFAULT_INTERVAL_MS } from "@/lib/types";

type ReminderFormKind = "default" | "once" | "interval";

function newId(): string {
  return crypto.randomUUID();
}

function notifyTodo(todo: Todo): void {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification("Agora Vai", { body: todo.title, tag: todo.id });
  } catch {
    // ignore
  }
}

export function TodoList() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<ReminderFormKind>("default");
  const [onceLocal, setOnceLocal] = useState("");
  const [intervalValue, setIntervalValue] = useState(1);
  const [intervalUnit, setIntervalUnit] = useState<"minutes" | "hours" | "days">("hours");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");

  useEffect(() => {
    const id = window.setTimeout(() => {
      setTodos(loadTodos());
      setHydrated(true);
      if ("Notification" in window) {
        setPerm(Notification.permission);
      } else {
        setPerm("unsupported");
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveTodos(todos);
  }, [todos, hydrated]);

  const tick = useCallback(() => {
    const now = Date.now();
    setTodos((prev) => {
      let changed = false;
      const next = prev.map((todo) => {
        if (!shouldFire(todo, now)) return todo;
        changed = true;
        notifyTodo(todo);
        return afterFire(todo, now);
      });
      return changed ? next : prev;
    });
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => tick(), 0);
    const id = window.setInterval(tick, 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [tick]);

  const requestNotifications = async () => {
    if (!("Notification" in window)) return;
    const p = await Notification.requestPermission();
    setPerm(p);
  };

  const addTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    const createdAt = new Date();
    const reminderPatch = buildReminderFromForm(
      { kind, onceLocal, intervalValue, intervalUnit },
      createdAt
    );
    const todo: Todo = {
      id: newId(),
      title: t,
      done: false,
      createdAt: createdAt.toISOString(),
      ...reminderPatch,
    };
    setTodos((x) => [todo, ...x]);
    setTitle("");
    setKind("default");
    setOnceLocal("");
    setIntervalValue(1);
    setIntervalUnit("hours");
  };

  const toggleDone = (id: string) => {
    setTodos((list) =>
      list.map((todo) => {
        if (todo.id !== id) return todo;
        if (todo.done) {
          const anchor = new Date();
          if (todo.reminder.mode === "once") {
            const atMs = new Date(todo.reminder.at).getTime();
            if (atMs > anchor.getTime()) {
              return { ...todo, done: false, nextAt: todo.reminder.at };
            }
            return { ...todo, done: false, ...defaultReminder(anchor) };
          }
          return {
            ...todo,
            done: false,
            nextAt: new Date(anchor.getTime() + todo.reminder.everyMs).toISOString(),
          };
        }
        return { ...todo, done: true };
      })
    );
  };

  const remove = (id: string) => {
    setTodos((list) => list.filter((t) => t.id !== id));
    setEditingId((e) => (e === id ? null : e));
  };

  const saveEditReminder = (todo: Todo, form: ReminderFormKind, once: string, iv: number, iu: typeof intervalUnit) => {
    const anchor = new Date();
    const patch = buildReminderFromForm(
      { kind: form, onceLocal: once, intervalValue: iv, intervalUnit: iu },
      anchor
    );
    setTodos((list) => list.map((t) => (t.id === todo.id ? { ...t, ...patch } : t)));
    setEditingId(null);
  };

  const notifHint = useMemo(() => {
    if (perm === "unsupported") return "Este browser não suporta notificações.";
    if (perm === "denied") return "Notificações bloqueadas — ativa nas definições do browser.";
    if (perm !== "granted") return "Lembretes disparam com a página aberta; ativa as notificações abaixo.";
    return "Notificações ativas. Mantém a aba aberta para os lembretes serem fiáveis.";
  }, [perm]);

  if (!hydrated) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400" aria-live="polite">
        A carregar…
      </p>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-8 px-4 py-10">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Agora Vai
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{notifHint}</p>
        {perm !== "granted" && perm !== "unsupported" && (
          <button
            type="button"
            onClick={requestNotifications}
            className="mt-2 rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Ativar notificações
          </button>
        )}
      </header>

      <form onSubmit={addTodo} className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
        <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Tarefa
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="O que tens de fazer?"
            className="mt-1 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-900 outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>

        <fieldset className="space-y-2 text-sm">
          <legend className="font-medium text-zinc-800 dark:text-zinc-200">Lembrete</legend>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="radio" name="kind" checked={kind === "default"} onChange={() => setKind("default")} />
            <span>Padrão: a cada 24 h</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="radio" name="kind" checked={kind === "once"} onChange={() => setKind("once")} />
            <span>Uma vez em data e hora</span>
          </label>
          {kind === "once" && (
            <input
              type="datetime-local"
              value={onceLocal}
              onChange={(e) => setOnceLocal(e.target.value)}
              className="ml-6 w-full max-w-xs rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
            />
          )}
          <label className="flex cursor-pointer items-center gap-2">
            <input type="radio" name="kind" checked={kind === "interval"} onChange={() => setKind("interval")} />
            <span>Repetir a cada</span>
          </label>
          {kind === "interval" && (
            <div className="ml-6 flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={1}
                value={intervalValue}
                onChange={(e) => setIntervalValue(Number(e.target.value))}
                className="w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
              />
              <select
                value={intervalUnit}
                onChange={(e) => setIntervalUnit(e.target.value as typeof intervalUnit)}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value="minutes">minutos</option>
                <option value="hours">horas</option>
                <option value="days">dias</option>
              </select>
            </div>
          )}
        </fieldset>

        <button
          type="submit"
          className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          Adicionar
        </button>
      </form>

      <ul className="space-y-2">
        {todos.length === 0 && (
          <li className="rounded-lg border border-dashed border-zinc-200 px-4 py-8 text-center text-sm text-zinc-500 dark:border-zinc-800">
            Ainda não há tarefas.
          </li>
        )}
        {todos.map((todo) => (
          <li
            key={todo.id}
            className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950"
          >
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={todo.done}
                onChange={() => toggleDone(todo.id)}
                className="mt-1 size-4 rounded border-zinc-300"
                aria-label={`Concluída: ${todo.title}`}
              />
              <div className="min-w-0 flex-1">
                <p className={`font-medium ${todo.done ? "text-zinc-400 line-through" : "text-zinc-900 dark:text-zinc-100"}`}>
                  {todo.title}
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{reminderLabel(todo)}</p>
                {todo.nextAt && (
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Próximo: {new Date(todo.nextAt).toLocaleString("pt-BR")}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <button
                  type="button"
                  onClick={() => setEditingId((id) => (id === todo.id ? null : todo.id))}
                  className="text-xs text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                >
                  {editingId === todo.id ? "Fechar" : "Lembrete"}
                </button>
                <button
                  type="button"
                  onClick={() => remove(todo.id)}
                  className="text-xs text-red-600 underline hover:text-red-800 dark:text-red-400"
                >
                  Apagar
                </button>
              </div>
            </div>
            {editingId === todo.id && (
              <EditReminderPanel
                todo={todo}
                onSave={(form, once, iv, iu) => saveEditReminder(todo, form, once, iv, iu)}
                onCancel={() => setEditingId(null)}
              />
            )}
          </li>
        ))}
      </ul>

      <footer className="text-center text-xs text-zinc-400">
        Dados só neste dispositivo (localStorage). Lembretes precisam da página aberta.
      </footer>
    </div>
  );
}

function EditReminderPanel({
  todo,
  onSave,
  onCancel,
}: {
  todo: Todo;
  onSave: (
    form: ReminderFormKind,
    onceLocal: string,
    intervalValue: number,
    intervalUnit: "minutes" | "hours" | "days"
  ) => void;
  onCancel: () => void;
}) {
  const initialKind: ReminderFormKind =
    todo.reminder.mode === "once"
      ? "once"
      : todo.reminder.everyMs === DEFAULT_INTERVAL_MS
        ? "default"
        : "interval";

  const [form, setForm] = useState<ReminderFormKind>(initialKind);
  const [onceLocal, setOnceLocal] = useState(() =>
    todo.reminder.mode === "once" ? toDatetimeLocalValue(todo.reminder.at) : ""
  );
  const [intervalValue, setIntervalValue] = useState(() =>
    todo.reminder.mode === "interval" ? fromEveryMsToValue(todo.reminder.everyMs).n : 1
  );
  const [intervalUnit, setIntervalUnit] = useState<"minutes" | "hours" | "days">(() =>
    todo.reminder.mode === "interval" ? fromEveryMsToValue(todo.reminder.everyMs).u : "hours"
  );

  return (
    <div className="mt-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
      <p className="mb-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">Alterar lembrete</p>
      <div className="flex flex-col gap-2 text-sm">
        <label className="flex items-center gap-2">
          <input type="radio" checked={form === "default"} onChange={() => setForm("default")} />
          Padrão (24 h)
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" checked={form === "once"} onChange={() => setForm("once")} />
          Uma vez
        </label>
        {form === "once" && (
          <input
            type="datetime-local"
            value={onceLocal}
            onChange={(e) => setOnceLocal(e.target.value)}
            className="max-w-xs rounded border border-zinc-200 bg-zinc-50 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
          />
        )}
        <label className="flex items-center gap-2">
          <input type="radio" checked={form === "interval"} onChange={() => setForm("interval")} />
          Repetir
        </label>
        {form === "interval" && (
          <div className="flex flex-wrap items-center gap-2 pl-6">
            <input
              type="number"
              min={1}
              value={intervalValue}
              onChange={(e) => setIntervalValue(Number(e.target.value))}
              className="w-20 rounded border border-zinc-200 bg-zinc-50 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
            />
            <select
              value={intervalUnit}
              onChange={(e) => setIntervalUnit(e.target.value as "minutes" | "hours" | "days")}
              className="rounded border border-zinc-200 bg-zinc-50 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="minutes">minutos</option>
              <option value="hours">horas</option>
              <option value="days">dias</option>
            </select>
          </div>
        )}
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => onSave(form, onceLocal, intervalValue, intervalUnit)}
          className="rounded bg-zinc-900 px-2 py-1 text-xs text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Guardar
        </button>
        <button type="button" onClick={onCancel} className="rounded px-2 py-1 text-xs text-zinc-600 underline">
          Cancelar
        </button>
      </div>
    </div>
  );
}

function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  const y = d.getFullYear();
  const m = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const h = pad(d.getHours());
  const min = pad(d.getMinutes());
  return `${y}-${m}-${day}T${h}:${min}`;
}

function fromEveryMsToValue(ms: number): { n: number; u: "minutes" | "hours" | "days" } {
  if (ms % 86_400_000 === 0) return { n: ms / 86_400_000, u: "days" };
  if (ms % 3_600_000 === 0) return { n: ms / 3_600_000, u: "hours" };
  if (ms % 60_000 === 0) return { n: ms / 60_000, u: "minutes" };
  return { n: 1, u: "hours" };
}
