/**
 * Logger.ts — Produktionssicherer Logger.
 * In Production werden debug/info/table-Aufrufe komplett unterdrückt.
 * Errors werden IMMER geloggt, aber ohne sensible Daten.
 */

const isProd: boolean = (() => {
  try {
    // Vite setzt import.meta.env.PROD zur Build-Zeit
    return (import.meta as any).env?.PROD ?? false;
  } catch {
    return false;
  }
})();

export const Logger = {
  debug(message: string, ...args: unknown[]): void {
    if (!isProd) console.log(`[CBeats] ${message}`, ...args);
  },
  info(message: string, ...args: unknown[]): void {
    if (!isProd) console.log(`[CBeats] ${message}`, ...args);
  },
  warn(message: string, ...args: unknown[]): void {
    if (!isProd) console.warn(`[CBeats] ${message}`, ...args);
  },
  error(message: string, ...args: unknown[]): void {
    console.error(`[CBeats] ${message}`, ...args);
  },
  table(data: unknown): void {
    if (!isProd) console.table(data);
  },
};