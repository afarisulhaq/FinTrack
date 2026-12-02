import assert from "node:assert/strict";
import { db as memory } from "../server/data";
import { listPeople } from "../server/services/list-people";
import { parsePage } from "../src/lib/page-schema";
import type { DebtSummary } from "../src/lib/people-pages";
import type { Debt } from "../src/lib/types";

delete process.env.DATABASE_URL;

const scope = { userId: "debt-summary-owner", authId: "debt-summary-owner" };
const debts = memory.debts as Array<Debt & { userId: string }>;
const backup = [...debts];
const shared = {
  userId: scope.userId,
  amount: 100_000,
  paidAmount: 0,
  isSettled: false,
  installments: [],
  description: "Test",
  createdAt: "2026-12-02T00:00:00.000Z",
};

try {
  debts.push(
    { ...shared, id: "owe-test", direction: "owe", personName: "Outgoing" },
    { ...shared, id: "lent-one", direction: "lent", personName: "First contact" },
    { ...shared, id: "lent-two", direction: "lent", personName: "First contact" },
    { ...shared, id: "lent-three", direction: "lent", personName: "Second contact", isSettled: true, paidAmount: shared.amount },
    { ...shared, id: "other-user", direction: "lent", personName: "Other account", userId: "another-account" },
  );

  for (const direction of ["owe", "lent"]) {
    const address = `/debts?view=groups&direction=${direction}&pageSize=1`;
    const response = await listPeople(
      "debts", scope, { view: "groups", direction }, { page: 1, pageSize: 1 }, () => ({}),
    );
    const page = parsePage<unknown, DebtSummary>(response, address);
    assert.equal(page.items.length, 1);
    assert.deepEqual(page.summary?.counts, { owe: 1, lent: 3 });
    assert.equal(page.summary?.totalLent, 200_000);
  }
  console.log("PASS: both tab counts are account-wide and available before opening any contact");
} finally {
  debts.splice(0, debts.length, ...backup);
}
