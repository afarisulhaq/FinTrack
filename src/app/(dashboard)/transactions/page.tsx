"use client";

import { Suspense, useCallback, useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { WalletPicker } from "~/components/ui/wallet-select";
import {
  Plus,
  Search,
  TrendingUp,
  TrendingDown,
  ArrowLeftRight,
  Trash2,
  Pencil,
  Receipt,
} from "lucide-react";
import { DynamicIcon } from "~/components/ui/dynamic-icon";
import { PageWrapper } from "~/components/layout/page-wrapper";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { CardHead } from "~/components/ui/card-head";
import { IconTile } from "~/components/ui/icon-tile";
import { Modal } from "~/components/ui/modal";
import { AmountInput } from "~/components/ui/amount-input";
import { Input } from "~/components/ui/input";
import { DatePicker } from "~/components/ui/date-picker";
import { Pagination } from "~/components/ui/pagination";
import { useServerPagination } from "~/lib/use-server-pagination";
import { ServerListStatus } from "~/components/ui/server-paginated-list";
import { localDateValue } from "~/lib/date";
import { useFinanceStore } from "~/store/useFinanceStore";
import { formatCurrency, formatDate, groupByDate } from "~/lib/utils";
import type { Transaction, TransactionType, Wallet } from "~/lib/types";
import { flattenWalletTree } from "~/lib/wallets";

// ─── Constants ─────────────────────────────────────────────────────────────────

const CATEGORY_COLORS: Record<string, string> = {
  Gaji: "#22c55e",
  Freelance: "#06b6d4",
  Investasi: "#a855f7",
  Hadiah: "#f59e0b",
  Makan: "#f97316",
  Transport: "#3b82f6",
  Belanja: "#a855f7",
  Hiburan: "#ec4899",
  Kesehatan: "#22c55e",
  Tagihan: "#FFD147",
  Kopi: "#d97706",
  Transfer: "#FFD147",
};

function getCategoryColor(category: string): string {
  return CATEGORY_COLORS[category] ?? "#FFD147";
}

interface CategoryOption {
  id?: string;
  name: string;
  icon: string;
  color: string;
  subCategoryId?: string;
  subCategoryName?: string;
}

const FALLBACK_INCOME_CATEGORIES: CategoryOption[] = [
  { name: "Gaji", icon: "Briefcase", color: "#22c55e" },
  { name: "Freelance", icon: "Laptop", color: "#06b6d4" },
  { name: "Investasi", icon: "TrendingUp", color: "#a855f7" },
  { name: "Hadiah", icon: "Gift", color: "#f59e0b" },
  { name: "Lainnya", icon: "Plus", color: "#94a3b8" },
];

const FALLBACK_EXPENSE_CATEGORIES: CategoryOption[] = [
  { name: "Makan", icon: "Utensils", color: "#f97316" },
  { name: "Transport", icon: "Car", color: "#3b82f6" },
  { name: "Belanja", icon: "ShoppingCart", color: "#a855f7" },
  { name: "Hiburan", icon: "Film", color: "#ec4899" },
  { name: "Kesehatan", icon: "HeartPulse", color: "#22c55e" },
  { name: "Tagihan", icon: "Lightbulb", color: "#FFD147" },
  { name: "Kopi", icon: "Coffee", color: "#d97706" },
  { name: "Lainnya", icon: "MoreHorizontal", color: "#94a3b8" },
];

const FALLBACK_TRANSFER_CATEGORIES: CategoryOption[] = [
  { name: "Transfer", icon: "ArrowRightLeft", color: "#FFD147" },
];

/**
 * Build a list of master category chips for the transaction form.
 * Uses the store when available so any CRUD the user did on
 * `/categories` is reflected here, otherwise falls back to the legacy
 * hard-coded list (preserves behaviour for fresh installs / offline mode).
 */
function getCategoriesByType(
  type: TransactionType,
  storeCategories: Array<{
    id: string;
    type: string;
    name: string;
    icon: string;
    color: string;
  }>,
): CategoryOption[] {
  const fromStore = storeCategories
    .filter((c) => c.type === type)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      color: c.color,
    }));
  if (fromStore.length > 0) return fromStore;
  if (type === "income") return FALLBACK_INCOME_CATEGORIES;
  if (type === "expense") return FALLBACK_EXPENSE_CATEGORIES;
  return FALLBACK_TRANSFER_CATEGORIES;
}

// ─── Types ──────────────────────────────────────────────────────────────────────

type TxTypeFilter = "Semua" | TransactionType;


interface TxForm {
  type: TransactionType;
  amount: string;
  category: string;
  categoryIcon: string;
  /// FK to the master Category (from the store). When set, the picker
  /// also reveals the master’s sub-categories as a second row of chips.
  categoryId: string;
  /// FK to a sub-category (e.g. Gaji Pokok). Optional — the master is
  /// a valid pick on its own.
  subCategoryId: string;
  /// Free-text for a new sub-category that doesn’t exist yet. Used
  /// when the user types something new rather than picking a chip.
  newSubCategoryName: string;
  walletId: string;
  walletName: string;
  destinationWalletId: string;
  description: string;
  date: string;
}

const DEFAULT_TX_FORM: TxForm = {
  type: "expense",
  amount: "",
  category: "",
  categoryIcon: "Target",
  categoryId: "",
  subCategoryId: "",
  newSubCategoryName: "",
  walletId: "",
  walletName: "",
  destinationWalletId: "",
  description: "",
  date: localDateValue(),
};

// ─── Helpers ───────────────────────────────────────────────────────────────────

function formatTime(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function getDateHeader(key: string): string {
  const now = new Date();
  const todayStr = now.toISOString().split("T")[0];
  const yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  const yesterdayStr = yest.toISOString().split("T")[0];

  if (key === todayStr) return "Hari ini";
  if (key === yesterdayStr) return "Kemarin";
  return formatDate(key + "T12:00:00");
}


// ─── Page ──────────────────────────────────────────────────────────────────────

function NewTransactionShortcut({ onOpen }: { onOpen: () => void }) {
  const newTransaction = useSearchParams().get("new") === "1";

  useEffect(() => {
    if (!newTransaction) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("new") !== "1") return;
    url.searchParams.delete("new");
    window.history.replaceState(null, "", url);
    onOpen();
  }, [newTransaction, onOpen]);

  return null;
}

export default function TransactionsPage() {
  const wallets = useFinanceStore((s) => s.wallets);
  const categories = useFinanceStore((s) => s.categories);
  const subCategories = useFinanceStore((s) => s.subCategories);
  const addTransaction = useFinanceStore((s) => s.addTransaction);
  const updateTransaction = useFinanceStore((s) => s.updateTransaction);
  const ensureSubCategory = useFinanceStore((s) => s.ensureSubCategory);
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction);
  const refreshWallets = useFinanceStore((s) => s.refreshWallets);

  // ── Filter state ─────────────────────────────────────────────────────────────
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<TxTypeFilter>("Semua");
  const [categoryFilter, setCategoryFilter] = useState("Semua Kategori");
  const [walletFilter, setWalletFilter] = useState("Semua Dompet");
  const [monthFilter, setMonthFilter] = useState(() =>
    localDateValue().slice(0, 7),
  );

  // ── Modal state ──────────────────────────────────────────────────────────────
  const [showModal, setShowModal] = useState(false);
  const [loadingWallets, setLoadingWallets] = useState(false);
  const [editingTransaction, setEditingTransaction] =
    useState<Transaction | null>(null);
  const [form, setForm] = useState<TxForm>(DEFAULT_TX_FORM);

  const fld = <K extends keyof TxForm>(k: K, v: TxForm[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  // ── Derived data ─────────────────────────────────────────────────────────────

  const allWallets = useMemo(() => flattenWalletTree(wallets), [wallets]);

  useEffect(() => {
    if (!showModal || loadingWallets) return;
    setForm((current) => {
      const source =
        allWallets.find((wallet) => wallet.id === current.walletId) ??
        (editingTransaction ? undefined : allWallets[0]);
      const destination = allWallets.find(
        (wallet) =>
          wallet.id === current.destinationWalletId && wallet.id !== source?.id,
      );
      if (
        current.walletId === (source?.id ?? "") &&
        current.walletName === (source?.name ?? "") &&
        current.destinationWalletId === (destination?.id ?? "")
      )
        return current;
      return {
        ...current,
        walletId: source?.id ?? "",
        walletName: source?.name ?? "",
        destinationWalletId: destination?.id ?? "",
      };
    });
  }, [allWallets, showModal, loadingWallets, editingTransaction]);

  const pager = useServerPagination<Transaction, {
    monthStats: { income: number; expense: number; net: number };
    categories: string[];
    budgetCategories: string[];
    dayNet: Record<string, number>;
  }>("/transactions", {
    search,
    month: monthFilter,
    type: typeFilter === "Semua" ? undefined : typeFilter,
    category: categoryFilter === "Semua Kategori" ? undefined : categoryFilter,
    walletId: walletFilter === "Semua Dompet" ? undefined : walletFilter,
  }, { resource: "transactions" });
  const monthStats = pager.summary?.monthStats ?? { income: 0, expense: 0, net: 0 };
  const savingRate =
    monthStats.income > 0
      ? Math.round((monthStats.net / monthStats.income) * 100)
      : null;
  const periodLabel = monthFilter
    ? new Date(`${monthFilter}-01T12:00:00`).toLocaleDateString("id-ID", {
        month: "long",
        year: "numeric",
      })
    : "Semua waktu";

  const allCategories = pager.summary?.categories ?? [];
  const visibleGrouped = useMemo(
    () => groupByDate(pager.items),
    [pager.items],
  );

  // ── Form helpers ─────────────────────────────────────────────────────────────

  const openModal = useCallback(() => {
    setEditingTransaction(null);
    const firstWallet = allWallets[0];
    setForm({
      ...DEFAULT_TX_FORM,
      date: localDateValue(),
      walletId: firstWallet?.id ?? "",
      walletName: firstWallet?.name ?? "",
    });
    setShowModal(true);
    setLoadingWallets(true);
    void refreshWallets().finally(() => setLoadingWallets(false));
  }, [allWallets, refreshWallets]);

  function closeModal() {
    setEditingTransaction(null);
    setShowModal(false);
    setForm(DEFAULT_TX_FORM);
  }

  function openEdit(tx: Transaction) {
    setEditingTransaction(tx);
    const date = new Date(tx.date);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    setForm({
      ...DEFAULT_TX_FORM,
      type: tx.type,
      amount: String(tx.amount),
      category: tx.category,
      categoryIcon: tx.categoryIcon,
      categoryId: tx.categoryId ?? "",
      subCategoryId: tx.subCategoryId ?? "",
      walletId: tx.walletId,
      walletName: tx.walletName,
      destinationWalletId: tx.destinationWalletId ?? "",
      description: tx.description,
      date: date.toISOString().slice(0, 10),
    });
    setShowModal(true);
    setLoadingWallets(true);
    void refreshWallets().finally(() => setLoadingWallets(false));
  }

  function handleTypeChange(t: TransactionType) {
    // Reset the category side of the form so the user is forced to pick
    // a fresh chip for the new type (avoids "Gaji" leaking into an
    // expense transaction just because the form was already valid).
    fld("type", t);
    fld("category", t === "transfer" ? "Transfer" : "");
    fld("categoryId", "");
    fld("categoryIcon", "Circle");
    fld("subCategoryId", "");
    fld("newSubCategoryName", "");
  }

  function handleCategorySelect(cat: CategoryOption) {
    fld("category", cat.name);
    fld("categoryIcon", cat.icon);
    fld("categoryId", cat.id ?? "");
    // Clear sub-category whenever a new master is picked.
    fld("subCategoryId", "");
    fld("newSubCategoryName", "");
  }

  function handleSubCategorySelect(sub: {
    id: string;
    name: string;
    icon: string;
  }) {
    fld("subCategoryId", sub.id);
    fld("newSubCategoryName", sub.name);
    // Sub-categories inherit the parent’s icon unless the user picked a
    // custom one — keeps the row visually consistent.
    fld("categoryIcon", sub.icon || form.categoryIcon);
  }

  function handleWalletChange(walletId: string) {
    const w = allWallets.find((x) => x.id === walletId);
    fld("walletId", walletId);
    fld("walletName", w?.name ?? "");
    if (walletId === form.destinationWalletId) fld("destinationWalletId", "");
  }

  function transactionTitle(tx: Transaction) {
    const subCategory =
      subCategories.find((sub) => sub.id === tx.subCategoryId) ??
      categories
        .flatMap((category) => category.subCategories)
        .find((sub) => sub.id === tx.subCategoryId);
    return tx.description.trim() || subCategory?.name || tx.category;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !Number.isFinite(Number(form.amount)) ||
      Number(form.amount) <= 0 ||
      !allWallets.some((w) => w.id === form.walletId) ||
      (form.type === "transfer" &&
        (!allWallets.some((w) => w.id === form.destinationWalletId) ||
          form.destinationWalletId === form.walletId))
    )
      return;
    // If the user typed a brand-new sub-category, create it on the fly
    // (as a sub of the picked master). This keeps the master/sub
    // structure consistent and means the next transaction can re-pick
    // the sub from a chip instead of re-typing.
    let subCategoryId = form.subCategoryId;
    if (
      form.categoryId &&
      form.newSubCategoryName.trim() &&
      !form.subCategoryId
    ) {
      const subCategory = await ensureSubCategory(
        form.categoryId,
        form.newSubCategoryName.trim(),
        form.categoryIcon,
        undefined,
      );
      if (!subCategory) return;
      subCategoryId = subCategory.id;
    }
    const updates = {
      type: form.type,
      amount: parseFloat(form.amount),
      category: form.category,
      categoryIcon: form.categoryIcon,
      categoryId: form.categoryId || null,
      subCategoryId: subCategoryId || null,
      walletId: form.walletId,
      walletName: allWallets.find((w) => w.id === form.walletId)?.name ?? "",
      destinationWalletId:
        form.type === "transfer" ? form.destinationWalletId : null,
      destinationWalletName:
        form.type === "transfer"
          ? (allWallets.find((w) => w.id === form.destinationWalletId)?.name ??
            "")
          : null,
      description: form.description.trim(),
      date: new Date(
        form.date +
          "T" +
          new Date(editingTransaction?.date ?? Date.now())
            .toTimeString()
            .slice(0, 8),
      ).toISOString(),
    };
    if (editingTransaction) updateTransaction(editingTransaction.id, updates);
    else addTransaction(updates);
    closeModal();
  }

  const TYPE_TABS: { key: TxTypeFilter; label: string }[] = [
    { key: "Semua", label: "Semua" },
    { key: "income", label: "Pemasukan" },
    { key: "expense", label: "Pengeluaran" },
    { key: "transfer", label: "Transfer" },
  ];

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <PageWrapper
      title="Transaksi"
      subtitle="Riwayat pemasukan dan pengeluaran"
      actions={
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openModal}>
          Tambah Transaksi
        </Button>
      }
    >
      <Suspense fallback={null}>
        <NewTransactionShortcut onOpen={openModal} />
      </Suspense>
      {/* ── Hero: what came in, what went out, what is left ─────────────── */}
      <section className="card">
        <CardHead
          title="Arus bulan ini"
          subtitle={periodLabel}
          action={
            <div role="group" aria-label="Jenis transaksi" className="bg-bg-elevated flex max-w-full flex-wrap gap-1 rounded-xl p-1 sm:w-fit">
              {TYPE_TABS.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTypeFilter(t.key)}
                  aria-pressed={typeFilter === t.key}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors max-sm:min-h-11 max-sm:flex-auto sm:px-3 ${
                    typeFilter === t.key
                      ? "bg-bg-surface text-text-primary shadow-sm"
                      : "text-text-muted hover:text-text-secondary"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          }
        />

        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <p className="text-text-muted text-xs font-semibold tracking-wider uppercase">
              {monthStats.net >= 0 ? "Sisa bulan ini" : "Defisit bulan ini"}
            </p>
            <p
              className={`text-text-primary mt-1 text-[clamp(30px,3.4vw,42px)] leading-none font-semibold tracking-tight tabular-nums ${
                monthStats.net < 0 ? "text-danger" : ""
              }`}
            >
              {monthStats.net < 0 ? "−" : ""}
              {formatCurrency(Math.abs(monthStats.net))}
            </p>
          </div>
          {savingRate !== null && (
            <span
              className={`mb-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                savingRate >= 0
                  ? "bg-success/12 text-success"
                  : "bg-danger/12 text-danger"
              }`}
            >
              {savingRate >= 0 ? "Menabung" : "Terpakai"} {Math.abs(savingRate)}% dari pemasukan
            </span>
          )}
        </div>

        {/* In / out rows: the two numbers behind the net, kept visible so
            "sisa" never reads as "gaji dikurangi kopi saja". */}
        <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2 sm:mt-5 sm:gap-3">
          <div className="bg-success/8 border-success/20 rounded-xl border p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-success inline-flex items-center gap-1.5 text-xs font-semibold">
                <i className="bg-success h-2 w-2 rounded-full" aria-hidden />
                Masuk
              </span>
              <TrendingUp className="text-success/60 h-3.5 w-3.5" aria-hidden />
            </div>
            <p className="text-text-primary mt-1.5 text-base font-bold tabular-nums [overflow-wrap:anywhere] sm:text-xl">
              {formatCurrency(monthStats.income)}
            </p>
          </div>
          <div className="bg-danger/8 border-danger/20 rounded-xl border p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[color:var(--danger-on-tint)] inline-flex items-center gap-1.5 text-xs font-semibold">
                <i className="bg-danger h-2 w-2 rounded-full" aria-hidden />
                Keluar
              </span>
              <TrendingDown className="text-danger/60 h-3.5 w-3.5" aria-hidden />
            </div>
            <p className="text-text-primary mt-1.5 text-base font-bold tabular-nums [overflow-wrap:anywhere] sm:text-xl">
              {formatCurrency(monthStats.expense)}
            </p>
          </div>
        </div>
      </section>

      {/* ── Filter bar ───────────────────────────────────────────────────── */}
      <Card>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <DatePicker
              label="Periode transaksi"
              mode="month"
              value={monthFilter}
              onValueChange={setMonthFilter}
              allowAll
              className="w-full sm:w-56"
            />
            <p className="text-text-secondary pb-2 text-sm" aria-live="polite">
              {pager.total} transaksi
            </p>
          </div>
          {/* Top row: search + dropdowns */}
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Input
                placeholder="Cari transaksi..."
                leftIcon={<Search className="h-4 w-4" />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-bg-surface border-border text-text-primary focus:border-primary focus:ring-primary/20 h-10 rounded-md border px-3 text-sm transition-colors focus:ring-1 focus:outline-none max-sm:h-11 sm:w-44"
            >
              <option value="Semua Kategori">Semua Kategori</option>
              {allCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <WalletPicker value={walletFilter === "Semua Dompet" ? "" : walletFilter} onChange={(value) => setWalletFilter(value || "Semua Dompet")} wallets={allWallets} emptyLabel="Semua Dompet" />
          </div>
        </div>
      </Card>

      {/* ── Transaction list ─────────────────────────────────────────────── */}
      <ServerListStatus {...pager} />
      <div className="page-stack">
        {Array.from(visibleGrouped.entries()).map(([dateKey, txList]) => {
          const net = pager.summary?.dayNet[dateKey] ?? 0;
          return (
            <div key={dateKey} className="space-y-2">
              {/* Date header: the day, and what it did to the balance */}
              <div className="flex items-baseline justify-between gap-3 px-1">
                <span className="text-text-secondary text-xs font-bold tracking-wide uppercase">
                  {getDateHeader(dateKey)}
                </span>
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    net > 0
                      ? "text-success"
                      : net < 0
                        ? "text-danger"
                        : "text-text-muted"
                  }`}
                >
                  {net >= 0 ? "+" : "−"}
                  {formatCurrency(Math.abs(net))}
                </span>
              </div>

              {/* One sheet per day, ruled between rows: a ledger, not a
                  stack of cards. Ten cards read as ten objects; ten rows
                  read as one day. */}
              <Card padding="none" className="overflow-hidden">
                <div className="divide-border-subtle divide-y">
                {txList.map((tx) => (
                  <div
                    key={tx.id}
                    className="group hover:bg-bg-elevated/40 flex flex-wrap items-center gap-2 px-4 py-3 transition-colors sm:flex-nowrap sm:gap-3"
                  >
                      {/* Category icon: the category's own colour, used twice */}
                      <IconTile
                        icon={tx.categoryIcon}
                        color={getCategoryColor(tx.category)}
                        size="lg"
                        className="h-10 w-10 rounded-[12px]"
                      />

                      {/* Description + meta */}
                      <div className="min-w-0 flex-1">
                        <p className="text-text-primary truncate text-sm font-semibold">
                          {transactionTitle(tx)}
                        </p>
                        <p className="text-text-muted mt-0.5 truncate text-xs">
                          {tx.category} · {tx.walletName}
                          {tx.destinationWalletName
                            ? ` → ${tx.destinationWalletName}`
                            : ""}
                        </p>
                      </div>

                      {/* Amount + time */}
                      <div className="shrink-0 text-right">
                        <p
                          className={`text-sm font-bold tabular-nums ${
                            tx.type === "income"
                              ? "text-success"
                              : tx.type === "expense"
                                ? "text-danger"
                                : "text-text-secondary"
                          }`}
                        >
                          {tx.type === "income"
                            ? "+"
                            : tx.type === "expense"
                              ? "−"
                              : ""}
                          {formatCurrency(tx.amount)}
                        </p>
                        <p className="text-text-muted mt-0.5 text-[10px]">
                          {formatTime(tx.date)}
                        </p>
                      </div>

                      {/* Delete */}
                      <button
                        type="button"
                        aria-label={`Edit transaksi ${transactionTitle(tx)}`}
                        onClick={() => openEdit(tx)}
                        className="text-text-secondary hover:bg-bg-elevated focus-visible:ring-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-md focus-visible:ring-2 max-sm:h-11 max-sm:w-11"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus transaksi ${transactionTitle(tx)}`}
                        onClick={() => deleteTransaction(tx.id)}
                        className="text-text-secondary hover:text-danger hover:bg-danger/10 focus-visible:ring-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-md focus-visible:ring-2 max-sm:h-11 max-sm:w-11"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                ))}
                </div>
              </Card>
            </div>
          );
        })}

        {pager.total === 0 && !pager.loading && !pager.error && (
          <Card className="py-16 text-center">
            <Receipt className="text-text-muted mx-auto mb-3 h-10 w-10" />
            <p className="text-text-muted text-sm">
              {search || typeFilter !== "Semua" || categoryFilter !== "Semua Kategori" || walletFilter !== "Semua Dompet"
                ? "Tidak ada transaksi yang cocok"
                : "Belum ada transaksi"}
            </p>
          </Card>
        )}
      </div>
      <Pagination {...pager} label="transaksi" />

      {/* ── Add Transaction Modal ─────────────────────────────────────────── */}
      <Modal
        open={showModal}
        onClose={closeModal}
        title={editingTransaction ? "Edit Transaksi" : "Tambah Transaksi"}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Type toggle */}
          <div className="bg-bg-elevated flex gap-1 rounded-xl p-1">
            {(["income", "expense", "transfer"] as TransactionType[]).map(
              (t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleTypeChange(t)}
                  className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-all ${
                    form.type === t
                      ? t === "income"
                        ? "bg-success/20 text-success ring-success/30 ring-1"
                        : t === "expense"
                          ? "bg-danger/20 text-danger ring-danger/30 ring-1"
                          : "bg-primary/20 text-primary ring-primary/30 ring-1"
                      : "text-text-muted hover:text-text-secondary"
                  }`}
                >
                  {t === "income"
                    ? "Pemasukan"
                    : t === "expense"
                      ? "Pengeluaran"
                      : "Transfer"}
                </button>
              ),
            )}
          </div>

          {/* Amount */}
          <div className="flex flex-col gap-1.5">
            <label className="text-text-secondary text-sm font-medium">
              Jumlah (Rp)
            </label>
            <AmountInput
              type="number"
              min="0"
              step="any"
              placeholder="0"
              value={form.amount}
              onChange={(e) => fld("amount", e.target.value)}
              required
              className="border-border bg-bg-elevated text-text-primary placeholder:text-text-muted focus:ring-primary/50 focus:border-primary h-14 w-full rounded-xl border px-4 text-2xl font-bold focus:ring-2 focus:outline-none"
            />
          </div>

          {/* Category — master + sub-categories */}
          <div className="flex flex-col gap-1.5">
            <label className="text-text-secondary text-sm font-medium">
              Kategori{" "}
              <span className="text-text-muted font-normal">
                (pilih dari master di halaman
                <a
                  href="/categories"
                  className="text-primary ml-1 underline underline-offset-2"
                >
                  Kategori
                </a>
                )
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              {getCategoriesByType(form.type, categories).map((cat) => (
                <button
                  key={cat.id ?? cat.name}
                  type="button"
                  onClick={() => handleCategorySelect(cat)}
                  className="bg-bg-elevated hover:bg-bg-elevated/70 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium max-sm:min-h-11 transition-all"
                  style={
                    form.categoryId === cat.id ||
                    (form.category === cat.name && !form.categoryId)
                      ? {
                          backgroundColor: `${cat.color}25`,
                          color: cat.color,
                          outline: `2px solid ${cat.color}60`,
                          outlineOffset: "1px",
                        }
                      : {}
                  }
                >
                  <DynamicIcon name={cat.icon} className="h-4 w-4 shrink-0" />
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Sub-category row — only shows when a master is picked AND
                that master has sub-categories in the store. */}
            {form.categoryId &&
              (() => {
                const master = categories.find((c) => c.id === form.categoryId);
                const subs = master?.subCategories ?? [];
                if (subs.length === 0) return null;
                return (
                  <div className="flex flex-col gap-1">
                    <span className="text-text-muted text-[11px]">
                      Sub-kategori (opsional)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {subs.map((s) => {
                        const active = form.subCategoryId === s.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => handleSubCategorySelect(s)}
                            className="bg-bg-elevated/60 hover:bg-bg-elevated flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-all"
                            style={
                              active
                                ? {
                                    backgroundColor: `${s.color}25`,
                                    color: s.color,
                                    outline: `1.5px solid ${s.color}50`,
                                  }
                                : {}
                            }
                          >
                            <DynamicIcon
                              name={s.icon}
                              className="h-4 w-4 shrink-0"
                            />
                            {s.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

            {/* Sub-category free text — appears once a master is picked so
                users can add a new “jenis” without leaving the form. */}
            {form.categoryId && (
              <Input
                placeholder="Atau ketik sub baru (mis. Tunjangan Makan) - otomatis tersimpan"
                value={form.newSubCategoryName}
                onChange={(e) => {
                  fld("newSubCategoryName", e.target.value);
                  fld("subCategoryId", "");
                }}
                className="max-sm:min-h-11 h-8 text-xs"
              />
            )}

            {/* Legacy free-text fallback for when no master is picked. */}
            {!form.categoryId && (
              <Input
                placeholder="Atau ketik kategori khusus (mis. “Sepeda”) untuk dicocokkan dengan anggaran"
                value={form.category}
                onChange={(e) => {
                  fld("category", e.target.value);
                  fld("categoryIcon", "Circle");
                }}
                className="max-sm:min-h-11 h-8 text-xs"
              />
            )}

            {form.category &&
              pager.summary?.budgetCategories.some(
                (category) => category.toLowerCase() === form.category.toLowerCase(),
              ) && (
                <p className="text-success text-[11px]">
                  ✓ Kategori ini terhubung ke anggaran “{form.category}”.
                  Nominal akan otomatis dihitung ke sisa anggaran.
                </p>
              )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Wallet */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="transaction-wallet"
                className="text-text-secondary text-sm font-medium"
              >
                {form.type === "transfer" ? "Dompet asal" : "Dompet"}
              </label>
              <WalletPicker
                id="transaction-wallet"
                value={form.walletId}
                onChange={handleWalletChange}
                wallets={allWallets}
                placeholder="Pilih dompet..."
              />
            </div>

            {form.type === "transfer" && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="transaction-destination"
                  className="text-text-secondary text-sm font-medium"
                >
                  Dompet tujuan
                </label>
                <WalletPicker
                  id="transaction-destination"
                  value={form.destinationWalletId}
                  onChange={(value) => fld("destinationWalletId", value)}
                  wallets={allWallets}
                  excludeId={form.walletId}
                  placeholder="Pilih dompet tujuan..."
                />
              </div>
            )}

            {/* Date */}
            <DatePicker
              label="Tanggal"
              value={form.date}
              onValueChange={(value) => fld("date", value)}
              required
            />
          </div>

          {loadingWallets && (
            <p role="status" className="text-text-secondary text-sm">
              Memuat pilihan dompet...
            </p>
          )}
          {!loadingWallets && allWallets.length === 0 && (
            <p className="text-text-secondary text-sm">
              Dompet belum tersedia.{" "}
              <Link href="/wallets" className="text-primary underline">
                Periksa atau tambah dompet
              </Link>
              , lalu buka kembali formulir.
            </p>
          )}
          {form.type === "transfer" && (
            <p className="text-text-secondary text-sm">
              Saldo dompet asal berkurang dan saldo dompet tujuan bertambah
              dengan nominal yang sama.
              {allWallets.length < 2
                ? " Tambahkan minimal dua dompet untuk transfer."
                : ""}
            </p>
          )}

          {/* Description */}
          <Input
            label="Keterangan"
            placeholder="cth. Makan siang di warteg"
            value={form.description}
            onChange={(e) => fld("description", e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={closeModal}>
              Batal
            </Button>
            <Button
              type="submit"
              disabled={
                allWallets.length === 0 ||
                (form.type === "transfer" && allWallets.length < 2)
              }
            >
              Simpan Transaksi
            </Button>
          </div>
        </form>
      </Modal>
    </PageWrapper>
  );
}
