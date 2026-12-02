import assert from "node:assert/strict";
import { Elysia } from "elysia";
import { signToken } from "../server/auth";
import { db as memory } from "../server/data";
import { pagedPeopleRoutes } from "../server/routes/paged-people";
import { reconcileWalletEffects } from "../server/services/wallet-effects";
import type { Debt, Wallet } from "../src/lib/types";

delete process.env.DATABASE_URL;

const app = new Elysia().use(pagedPeopleRoutes);
const owner = "payment-wallet-owner";
const wallet = {
  id: "payment-wallet",
  name: "Payment wallet",
  userId: owner,
  type: "cash",
  currency: "IDR",
  icon: "Wallet",
  color: "#000000",
  balance: 10_000,
} satisfies Wallet & { userId: string };
const debt = {
  id: "payment-debt",
  userId: owner,
  walletId: "deleted-original-wallet",
  direction: "owe",
  personName: "Test contact",
  description: "Test debt",
  amount: 10_000,
  paidAmount: 0,
  createdAt: "2026-12-02T00:00:00.000Z",
  isSettled: false,
  installments: [],
  walletEffects: [{ key: "principal", walletId: "deleted-original-wallet", amount: 10_000 }],
} satisfies Debt & { userId: string; walletEffects: object[] };

function request(path: string, sub: string, role: "admin" | "owner", walletId?: string) {
  const token = signToken({ sub, role, email: `${sub}@example.invalid` });
  return app.handle(new Request(`http://localhost/api/debts/${debt.id}/${path}`, {
    method: walletId ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(walletId && { body: JSON.stringify({ walletId, amount: debt.amount, date: debt.createdAt }) }),
  }));
}

const wallets = memory.wallets as Array<Wallet & { userId: string }>;
const debts = memory.debts as Debt[];
const walletBackup = [...wallets], debtBackup = [...debts];
try {
  wallets.push(wallet, { ...wallet, id: "foreign-idr", userId: "other" }, { ...wallet, id: "owner-usd", currency: "USD" });
  debts.push(debt);

  const options = await request("payment-wallets", "admin", "admin");
  assert.equal(options.status, 200);
  assert.deepEqual((await options.json()).data, [wallet.id]);
  assert.equal((await request("payment-wallets", "other", "owner")).status, 400);

  const rejected = await request("installments", "admin", "admin", "foreign-idr");
  assert.equal(rejected.status, 400);
  assert.equal(debt.paidAmount, 0);
  assert.equal(wallet.balance, 10_000);

  const settled = await request("installments", owner, "owner", wallet.id);
  assert.equal(settled.status, 200, await settled.clone().text());
  assert.equal((await settled.json()).data.isSettled, true);
  assert.equal(wallet.balance, 0);

  const dbLookups: string[] = [];
  await reconcileWalletEffects({
    wallet: {
      findFirst: async ({ where }: { where: { id: string } }) => {
        dbLookups.push(where.id);
        return where.id === wallet.id ? { currency: "IDR" } : null;
      },
      update: async () => {},
    },
  }, [{ key: "principal", amount: 10_000, walletId: debt.walletId }],
  [{ key: "principal", amount: 10_000, walletId: debt.walletId },
    { key: "installment", amount: -10_000, walletId: wallet.id }], owner);
  assert.deepEqual(dbLookups, [wallet.id]);

  console.log("PASS: wallet picker matches debt ownership, foreign wallet rejected, unchanged deleted wallet does not block settlement");
} finally {
  debts.splice(0, debts.length, ...debtBackup);
  wallets.splice(0, wallets.length, ...walletBackup);
}
