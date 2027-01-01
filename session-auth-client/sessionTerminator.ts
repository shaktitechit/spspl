import { AUTH_BROADCAST_CHANNEL } from "./constants";

let sessionTerminated = false;

export function isSessionTerminated(): boolean {
  return sessionTerminated;
}

export function markSessionTerminated(): void {
  sessionTerminated = true;
}

export function resetSessionTerminated(): void {
  sessionTerminated = false;
}

export function broadcastAuthLogout(): void {
  if (typeof window === "undefined") return;
  try {
    new BroadcastChannel(AUTH_BROADCAST_CHANNEL).postMessage({ type: "logout" });
  } catch {
    /* ignore */
  }
}

export function subscribeAuthLogout(onLogout: () => void): void {
  if (typeof window === "undefined") return;
  try {
    const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    channel.onmessage = (event: MessageEvent) => {
      if (event.data?.type === "logout") onLogout();
    };
  } catch {
    /* ignore */
  }
}

export function broadcastAuthRefreshed(token?: string): void {
  if (typeof window === "undefined") return;
  try {
    new BroadcastChannel(AUTH_BROADCAST_CHANNEL).postMessage({
      type: "refreshed",
      token: token ?? null,
    });
  } catch {
    /* ignore */
  }
}

export function subscribeAuthRefreshed(onRefreshed: (token?: string) => void): () => void {
  if (typeof window === "undefined") return () => {};
  try {
    const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    channel.onmessage = (event: MessageEvent) => {
      if (event.data?.type === "refreshed") {
        onRefreshed(typeof event.data.token === "string" ? event.data.token : undefined);
      }
    };
    return () => {
      try {
        channel.close();
      } catch {
        /* ignore */
      }
    };
  } catch {
    return () => {};
  }
}
