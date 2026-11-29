export const FINANCE_CLIENT_HEADER = "X-FinTrack-Client";

let clientId: string | undefined;

export function getFinanceClientId() {
  if (typeof window === "undefined") return undefined;
  clientId ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return clientId;
}

export const financeResources = new Set([
  "wallets",
  "transactions",
  "budgets",
  "investments",
  "bills",
  "savingGoals",
  "debts",
  "debtContacts",
  "split-bills",
  "categories",
  "subCategories",
  "cards",
  "wishlist",
  "recurringTransactions",
  "reimbursements",
  "notes",
  "businesses",
  "market-watchlist",
]);
