/** Framework-free helpers (safe to import from the Socket.IO server before Next.js boots). */
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const today = () => new Date().toISOString().slice(0, 10);
