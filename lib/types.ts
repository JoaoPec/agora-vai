export type ReminderConfig =
  | { mode: "once"; at: string }
  | { mode: "interval"; everyMs: number };

export interface Todo {
  id: string;
  title: string;
  done: boolean;
  createdAt: string;
  reminder: ReminderConfig;
  /** Próximo disparo; `null` após lembrete único já enviado */
  nextAt: string | null;
}

export const DEFAULT_INTERVAL_MS = 86_400_000; // 24 h
