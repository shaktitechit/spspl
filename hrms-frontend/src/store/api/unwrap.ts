export interface ApiEnvelope<T = unknown> {
  success?: boolean;
  data: T;
  message?: string;
}

export function unwrapEnvelope<T>(raw: unknown): T {
  if (raw && typeof raw === "object" && "data" in raw && (raw as ApiEnvelope<T>).data !== undefined) {
    return (raw as ApiEnvelope<T>).data;
  }
  return raw as T;
}
