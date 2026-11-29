import { Elysia } from "elysia";
import {
  FINANCE_CLIENT_HEADER,
  financeResources,
} from "../../src/lib/finance-events.js";
import { extractToken, verifyToken } from "../auth.js";

type Subscriber = { clientId: string | null; send: (message: string) => void };
const subscribers = new Map<string, Set<Subscriber>>();
const encoder = new TextEncoder();

function notifyFinanceChange(
  userId: string,
  resource: string,
  method: string,
  fromClient?: string | null,
) {
  const message = `data: ${JSON.stringify({ type: "change", resource, method })}\n\n`;
  for (const subscriber of subscribers.get(userId) ?? []) {
    if (!fromClient || subscriber.clientId !== fromClient)
      subscriber.send(message);
  }
}

export function publishFinanceMutation(request: Request, value: unknown) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) return;
  if (
    !value ||
    typeof value !== "object" ||
    !("success" in value) ||
    value.success !== true
  )
    return;

  const [, api, resource] = new URL(request.url).pathname.split("/");
  if (api !== "api" || !resource || !financeResources.has(resource)) return;

  const auth = verifyToken(
    extractToken(request.headers.get("authorization") ?? undefined) ?? "",
  );
  if (auth?.sub)
    notifyFinanceChange(
      auth.sub,
      resource,
      request.method,
      request.headers.get(FINANCE_CLIENT_HEADER),
    );
}

export const financeEventRoutes = new Elysia().get(
  "/api/finance-events",
  ({ request, set }) => {
    const token =
      extractToken(request.headers.get("authorization") ?? undefined) ?? "";
    const auth = verifyToken(token);
    if (!auth?.sub) {
      set.status = 401;
      return { success: false, error: "Unauthorized" };
    }

    let cleanup = () => {};
    const body = new ReadableStream<Uint8Array>(
      {
        start(controller) {
          const userSubscribers =
            subscribers.get(auth.sub) ?? new Set<Subscriber>();
          function send(message: string) {
            if ((controller.desiredSize ?? 0) <= 0) {
              close();
              return;
            }
            controller.enqueue(encoder.encode(message));
          }
          function close() {
            cleanup();
            if (controller.desiredSize !== null) controller.close();
          }
          const subscriber = {
            clientId: request.headers.get(FINANCE_CLIENT_HEADER),
            send,
          };
          const heartbeat = setInterval(() => {
            if (verifyToken(token)) send(": ping\n\n");
            else close();
          }, 20_000);
          cleanup = () => {
            clearInterval(heartbeat);
            request.signal.removeEventListener("abort", close);
            userSubscribers.delete(subscriber);
            if (!userSubscribers.size) subscribers.delete(auth.sub);
          };
          userSubscribers.add(subscriber);
          subscribers.set(auth.sub, userSubscribers);
          request.signal.addEventListener("abort", close, { once: true });
          if (request.signal.aborted) close();
          else send('data: {"type":"ready"}\n\n');
        },
        cancel() {
          cleanup();
        },
      },
      { highWaterMark: 32 },
    );

    return new Response(body, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  },
);
