import { authenticatedFetch, getApiBaseUrl } from "./api";
import {
  FINANCE_CLIENT_HEADER,
  financeResources,
  getFinanceClientId,
} from "./finance-events";

export function subscribeFinanceEvents(
  token: string,
  onReady: () => void,
  onChange: (resource: string, method: string) => void,
) {
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  const clientId = getFinanceClientId();
  if (clientId) headers.set(FINANCE_CLIENT_HEADER, clientId);

  let stopped = false;
  let ready = false;
  let retryDelay = 1000;
  let retry: number | undefined;
  let connection: AbortController | undefined;

  async function connect() {
    const controller = new AbortController();
    connection = controller;
    let watchdog: number | undefined;
    function expectActivity() {
      window.clearTimeout(watchdog);
      watchdog = window.setTimeout(() => controller.abort(), 45_000);
    }
    expectActivity();

    try {
      const response = await authenticatedFetch(
        `${getApiBaseUrl()}/finance-events`,
        {
          headers,
          cache: "no-store",
          signal: controller.signal,
        },
      );
      if (response.status === 401) {
        stopped = true;
        return;
      }
      if (
        !response.ok ||
        !response.body ||
        !response.headers.get("content-type")?.startsWith("text/event-stream")
      )
        return;

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let pending = "";
      while (!controller.signal.aborted) {
        const { done, value } = await reader.read();
        if (done || controller.signal.aborted) break;
        expectActivity();
        pending += decoder.decode(value, { stream: true });
        if (pending.length > 65_536) break;
        const frames = pending.split("\n\n");
        pending = frames.pop() ?? "";
        for (const frame of frames) {
          if (!frame.startsWith("data: ")) continue;
          const message: unknown = JSON.parse(frame.slice(6));
          if (!message || typeof message !== "object" || !("type" in message))
            continue;
          if (message.type === "ready") {
            if (!ready) onReady();
            ready = true;
          } else if (
            message.type === "change" &&
            "resource" in message &&
            typeof message.resource === "string" &&
            financeResources.has(message.resource) &&
            "method" in message &&
            typeof message.method === "string"
          ) {
            onChange(message.resource, message.method);
          }
        }
        retryDelay = 1000;
      }
    } catch {
      // The next connection refreshes data missed while the stream was down.
    } finally {
      window.clearTimeout(watchdog);
      controller.abort();
      connection = undefined;
      ready = false;
      if (!stopped) {
        retry = window.setTimeout(() => void connect(), retryDelay);
        retryDelay = Math.min(retryDelay * 2, 30_000);
      }
    }
  }

  function reconnect() {
    if (stopped || connection) return;
    window.clearTimeout(retry);
    void connect();
  }
  function refreshOnReturn() {
    if (document.visibilityState !== "visible" || ready || stopped) return;
    onReady();
    reconnect();
  }

  window.addEventListener("online", reconnect);
  document.addEventListener("visibilitychange", refreshOnReturn);
  void connect();

  return () => {
    stopped = true;
    window.clearTimeout(retry);
    connection?.abort();
    window.removeEventListener("online", reconnect);
    document.removeEventListener("visibilitychange", refreshOnReturn);
  };
}
