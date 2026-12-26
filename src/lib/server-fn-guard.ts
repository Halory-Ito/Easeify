export const SERVER_UNAVAILABLE_MESSAGE = "在线服务暂不可用，请稍后重试";

function isResponseLike(value: unknown): boolean {
  if (typeof Response !== "undefined" && value instanceof Response) {
    return true;
  }
  return (
    typeof value === "object" &&
    value !== null &&
    "headers" in value &&
    "status" in value &&
    typeof (value as { text?: unknown }).text === "function"
  );
}

/**
 * Guards TanStack Start Server Function results against static SPA fallback responses.
 * When a packaged Tauri/SPA build has no Node backend handling `/_serverFn/*`, the
 * static asset server serves `index.html` (200 text/html), which the client runtime
 * returns as a raw `Response` object instead of throwing.
 */
export function assertServerPayload<T>(
  value: unknown,
  validate: (candidate: unknown) => candidate is T,
  fallbackMessage = SERVER_UNAVAILABLE_MESSAGE,
): T {
  if (isResponseLike(value) || !validate(value)) {
    throw new Error(fallbackMessage);
  }
  return value;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" && value !== null && !Array.isArray(value) && !isResponseLike(value)
  );
}
