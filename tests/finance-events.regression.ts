import assert from "node:assert/strict";
import { Elysia } from "elysia";
import { signToken } from "../server/auth";
import { resourceRoutes } from "../server/routes/finance";
import {
  financeEventRoutes,
  publishFinanceMutation,
} from "../server/routes/finance-events";

delete process.env.DATABASE_URL;

const app = new Elysia()
  .onAfterHandle(({ request, responseValue }) => {
    publishFinanceMutation(request, responseValue);
  })
  .use(financeEventRoutes)
  .use(resourceRoutes);

const endpoint = "http://localhost/api";
const token = (sub: string) =>
  signToken({ sub, email: `${sub}@example.invalid`, role: "owner" });
const owner = token("finance-events-owner");
const other = token("finance-events-other");
const readers: ReadableStreamDefaultReader<Uint8Array>[] = [];
const decoder = new TextDecoder();

function request(
  path: string,
  token: string,
  client: string,
  method = "GET",
  data?: unknown,
) {
  return app.handle(
    new Request(`${endpoint}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "X-FinTrack-Client": client,
        "Content-Type": "application/json",
      },
      ...(data ? { body: JSON.stringify(data) } : {}),
    }),
  );
}

async function read(reader: (typeof readers)[number]) {
  let timeout: NodeJS.Timeout | undefined;
  try {
    const result = await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("No finance event arrived")),
          1000,
        );
      }),
    ]);
    assert.ok(result.value);
    return JSON.parse(decoder.decode(result.value).slice(6));
  } finally {
    clearTimeout(timeout);
  }
}

async function subscribe(token: string, client: string) {
  const response = await request("/finance-events", token, client);
  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("Content-Type") ?? "",
    /^text\/event-stream/,
  );
  assert.ok(response.body);
  const reader = response.body.getReader();
  readers.push(reader);
  assert.deepEqual(await read(reader), { type: "ready" });
  return reader;
}

try {
  assert.equal(
    (await request("/finance-events", "invalid", "test")).status,
    401,
  );
  const laptop = await subscribe(owner, "laptop");
  const phone = await subscribe(owner, "phone");
  const separateAccount = await subscribe(other, "separate-account");

  assert.equal(
    (await request("/investments/missing", owner, "laptop", "DELETE")).status,
    404,
  );
  const purchase = {
    name: "Bitcoin",
    symbol: "BTC-USD",
    assetClass: "crypto",
    broker: "Ajaib",
    quantity: 0.001,
  };
  const result = await request(
    "/investments",
    owner,
    "laptop",
    "POST",
    purchase,
  );
  assert.equal(result.status, 201);
  const { data } = await result.json();
  assert.deepEqual(await read(phone), {
    type: "change",
    resource: "investments",
    method: "POST",
  });

  assert.equal(
    (await request(`/investments/${data.id}`, owner, "phone", "DELETE")).status,
    200,
  );
  assert.deepEqual(await read(laptop), {
    type: "change",
    resource: "investments",
    method: "DELETE",
  });

  assert.equal(
    (await request("/notes", other, "other-device", "POST", { title: "Test" }))
      .status,
    201,
  );
  assert.deepEqual(await read(separateAccount), {
    type: "change",
    resource: "notes",
    method: "POST",
  });
  console.log(
    "PASS: finance SSE authentication, account isolation, successful writes only, and origin suppression",
  );
} finally {
  await Promise.all(readers.map((reader) => reader.cancel()));
}
