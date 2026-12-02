"use client";

import { WalletPicker } from "~/components/ui/wallet-select";

import { flattenWalletTree } from "~/lib/wallets";

import { useState, useMemo } from "react";
import { Plus, List, Pencil, Trash2, PiggyBank, AlertTriangle } from "lucide-react";
import { DynamicIcon } from "~/components/ui/dynamic-icon";
import { IconPicker } from "~/components/ui/icon-picker";
import { PageWrapper } from "~/components/layout/page-wrapper";
import { Button } from "~/components/ui/button";
import { Card, CardBody } from "~/components/ui/card";
import { CardHead } from "~/components/ui/card-head";
import { IconTile } from "~/components/ui/icon-tile";
import { Badge } from "~/components/ui/badge";
import { Modal } from "~/components/ui/modal";

import { Input } from "~/components/ui/input";
import { ProgressBar } from "~/components/ui/progress-bar";
import { Pagination } from "~/components/ui/pagination";
import { useServerPagination } from "~/lib/use-server-pagination";
import { ServerListStatus } from "~/components/ui/server-paginated-list";
import { useFinanceStore } from "~/store/useFinanceStore";
import { formatCurrency, formatDate, percentage, getBudgetColor } from "~/lib/utils";
import type { Budget, Transaction, Wallet } from "~/lib/types";

// ─── Constants ─────────────────────────────────────────────────────────────────

type BudgetPeriod = "daily" | "weekly" | "monthly";

const PERIOD_LABELS: Record<BudgetPeriod, string> = {
  monthly: "Bulanan",
  weekly: "Mingguan",
  daily: "Harian",
};

const PERIOD_TABS: { key: BudgetPeriod; label: string }[] = [
  { key: "monthly", label: "Bulanan" },
  { key: "weekly", label: "Mingguan" },
  { key: "daily", label: "Harian" },
];

const QUICK_ICONS = [
  "Utensils",
  "Car",
  "ShoppingCart",
  "Film",
  "HeartPulse",
  "Lightbulb",
  "Coffee",
  "Home",
  "Smartphone",
  "Gamepad2",
  "Plane",
  "Dumbbell",
];

// ─── Types ──────────────────────────────────────────────────────────────────────

interface BudgetForm {
  /// Master Category id (from the categories store). When this is set,
  /// the form behaves as a sub-category picker; `category` is synced on save.
  categoryId: string;
  /// Sub-category id (jenis anggaran) — optional, but when a budget has
  /// a sub-category the "jenis" is what shows on the card.
  subCategoryId: string;
  /// Free-form name for the "jenis anggaran" when there's no matching
  /// sub-category yet. On save we auto-create the sub-category under the
  /// picked master.
  newSubCategoryName: string;
  category: string;
  categoryIcon: string;
  limit: string;
  period: BudgetPeriod;
  color: string;
  walletId: string;
}

const EMPTY_FORM: BudgetForm = {
  categoryId: "",
  subCategoryId: "",
  newSubCategoryName: "",
  category: "",
  categoryIcon: "Target",
  limit: "",
  period: "monthly",
  color: "#FFD147",
  walletId: "",
};

// ─── Helpers ───────────────────────────────────────────────────────────────────

/** Flatten wallets: parent wallets + embedded children */

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function BudgetPage() {
  const wallets = useFinanceStore((s) => s.wallets);
  const categories = useFinanceStore((s) => s.categories);
  const addBudget = useFinanceStore((s) => s.addBudget);
  const updateBudget = useFinanceStore((s) => s.updateBudget);
  const deleteBudget = useFinanceStore((s) => s.deleteBudget);
  const ensureCategory = useFinanceStore((s) => s.ensureCategory);
  const ensureSubCategory = useFinanceStore((s) => s.ensureSubCategory);

  // ── UI state ─────────────────────────────────────────────────────────────────
  const [period, setPeriod] = useState<BudgetPeriod>("monthly");
  const [usageBudget, setUsageBudget] = useState<Budget | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BudgetForm>(EMPTY_FORM);

  const fld = <K extends keyof BudgetForm>(k: K, v: BudgetForm[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  // ── Derived data ─────────────────────────────────────────────────────────────

  const allWallets = useMemo(() => flattenWalletTree(wallets), [wallets]);

  const pager = useServerPagination<Budget, {
    totalLimit: number;
    totalSpent: number;
    overspentCount: number;
    counts: Record<string, number>;
  }>("/budgets", { period }, { resource: "budgets" });
  const breakdownPager = useServerPagination<Budget>(
    "/budgets", { period, view: "breakdown" }, { resource: "budgets" },
  );
  const usagePager = useServerPagination<Transaction>(
    usageBudget ? "/transactions" : null,
    { budgetId: usageBudget?.id },
  );
  const { totalLimit, totalSpent, overspentCount } = pager.summary ?? {
    totalLimit: 0, totalSpent: 0, overspentCount: 0,
  };

  const totalPct = percentage(totalSpent, totalLimit);

  // Pace tick: the same "hari ke-X" mark the dashboard budget card carries.
  // A meter that stops short of the tick is behind schedule; one that passes
  // it is on track. Without it, a slow month and a cheap month look alike.
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const pace = (now.getDate() / daysInMonth) * 100;
  const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
  const remaining = totalLimit - totalSpent;
  const perDay = remaining > 0 ? remaining / daysLeft : 0;
  const behindPace = totalSpent / (totalLimit || 1) > pace / 100;

  // ── Modal helpers ────────────────────────────────────────────────────────────

  function openAdd() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, period });
    setShowModal(true);
  }

  function openEdit(budget: Budget) {
    setEditingId(budget.id);
    // Try to find the matching master + sub from the store. Fall back to
    // the legacy string `category` so old budgets (no FK) still load.
    const master = budget.categoryId
      ? categories.find((c) => c.id === budget.categoryId)
      : categories.find(
          (c) => c.name.toLowerCase() === budget.category.toLowerCase(),
        );
    const sub = budget.subCategoryId
      ? master?.subCategories.find((s) => s.id === budget.subCategoryId)
      : undefined;
    setForm({
      categoryId: master?.id ?? "",
      subCategoryId: sub?.id ?? "",
      newSubCategoryName: sub?.name ?? "",
      category: budget.category,
      categoryIcon: budget.categoryIcon,
      limit: String(budget.limit),
      period: budget.period,
      color: budget.color,
      walletId: budget.walletId ?? "",
    });
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  /**
   * Resolve a friendly display name for the picked master/sub. Used by
   * the form submit to keep the legacy `category` string in sync (the
   * server's `applyTransactionBudgetDelta` matches by this string).
   */
  function pickMasterName(): { name: string; icon: string; color: string } {
    if (form.categoryId) {
      const m = categories.find((c) => c.id === form.categoryId);
      if (m) return { name: m.name, icon: m.icon, color: m.color };
    }
    return { name: form.category, icon: form.categoryIcon, color: form.color };
  }

  function pickSubName(): {
    name: string;
    icon: string;
    color: string;
  } | null {
    if (!form.categoryId) return null;
    if (form.subCategoryId) {
      const master = categories.find((c) => c.id === form.categoryId);
      const s = master?.subCategories.find((x) => x.id === form.subCategoryId);
      if (s) return { name: s.name, icon: s.icon, color: s.color };
    }
    const name = form.newSubCategoryName.trim();
    if (!name) return null;
    return {
      name,
      icon: form.categoryIcon,
      color: form.color,
    };
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.limit) return;

    // Resolve master + sub (auto-create on the fly if the user typed a
    // new sub-category name). The id fields are sent to the server so
    // Transaction lookups can join back via FK.
    let masterId = form.categoryId;
    let subId = form.subCategoryId;
    let displayName = form.category.trim();
    let displayIcon = form.categoryIcon;
    let displayColor = form.color;

    if (masterId) {
      const master = categories.find((c) => c.id === masterId);
      if (master) {
        displayName = master.name;
        displayIcon = form.categoryIcon || master.icon;
        displayColor = form.color || master.color;
      }
    } else if (displayName) {
      // No master picked — treat the free-text name as the master (legacy
      // behaviour). ensureCategory returns existing or creates a new one.
      const created = await ensureCategory(
        displayName,
        "expense",
        form.categoryIcon,
        form.color,
      );
      if (created) {
        masterId = created.id;
        displayName = created.name;
        displayIcon = created.icon;
        displayColor = created.color;
      }
    }

    const sub = pickSubName();
    if (sub && masterId) {
      const ensured = await ensureSubCategory(
        masterId,
        sub.name,
        sub.icon,
        sub.color,
      );
      if (ensured) subId = ensured.id;
    }

    if (editingId) {
      updateBudget(editingId, {
        category: displayName,
        categoryIcon: displayIcon,
        limit: parseFloat(form.limit),
        period: form.period,
        color: displayColor,
        walletId: form.walletId || undefined,
        categoryId: masterId || undefined,
        subCategoryId: subId || undefined,
      });
    } else {
      addBudget({
        category: displayName,
        categoryIcon: displayIcon,
        limit: parseFloat(form.limit),
        spent: 0,
        period: form.period,
        color: displayColor,
        walletId: form.walletId || undefined,
        categoryId: masterId || undefined,
        subCategoryId: subId || undefined,
      });
    }
    closeModal();
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <PageWrapper
      title="Anggaran"
      subtitle="Pantau dan kelola anggaran keuangan"
      actions={
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openAdd}>
          Tambah Anggaran
        </Button>
      }
    >
      {/* ── Hero: how much of the plan is gone, and whether that is on pace ── */}
      <section className="card">
        <CardHead
          title="Total anggaran"
          subtitle={`Hari ke-${now.getDate()} dari ${daysInMonth}`}
          action={
            <div role="group" aria-label="Periode anggaran" className="bg-bg-elevated flex max-w-full flex-wrap gap-1 rounded-xl p-1 sm:w-fit">
              {PERIOD_TABS.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setPeriod(t.key)}
                  aria-pressed={period === t.key}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium transition-colors max-sm:min-h-11 max-sm:flex-auto sm:px-4 ${
                    period === t.key
                      ? "bg-bg-surface text-text-primary shadow-sm"
                      : "text-text-muted hover:text-text-secondary"
                  }`}
                >
                  {t.label}
                  <span className="bg-bg-base text-text-muted rounded-full px-1.5 py-0.5 text-[10px]">
                    {pager.summary?.counts[t.key] ?? 0}
                  </span>
                </button>
              ))}
            </div>
          }
        />

        {overspentCount > 0 && (
          <div className="bg-danger/10 border-danger/20 mb-4 flex items-center gap-2 rounded-md border px-3 py-2">
            <AlertTriangle className="text-danger h-4 w-4 shrink-0" />
            <span className="text-danger text-sm font-medium">
              {overspentCount} kategori melebihi anggaran
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <span className="text-text-muted text-xs font-semibold">Sisa bulan ini</span>
            <p
              className={`text-[clamp(30px,3.4vw,42px)] leading-none font-semibold tracking-tight tabular-nums ${
                remaining < 0 ? "text-danger" : "text-text-primary"
              }`}
            >
              {remaining < 0 ? "−" : ""}
              {formatCurrency(Math.abs(remaining))}
            </p>
          </div>
          <span
            className={`mb-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
              behindPace ? "bg-warning/12 text-warning" : "bg-success/12 text-success"
            }`}
          >
            <i
              aria-hidden
              className={`h-1.5 w-1.5 rounded-full ${behindPace ? "bg-warning" : "bg-success"}`}
            />
            {behindPace ? "Lebih cepat dari jadwal" : "Sesuai jadwal"}
            <span className="opacity-60">·</span>
            {Math.round(totalPct)}% vs hari {Math.round(pace)}%
          </span>
        </div>

        <div className="relative mt-4">
          <ProgressBar value={totalSpent} max={totalLimit || 1} animated />
          <span
            aria-hidden
            className="bg-text-primary/55 absolute -top-1.5 -bottom-1.5 w-0.5 rounded"
            style={{ left: `calc(${pace}% - 1px)` }}
          />
        </div>
        <p className="text-text-muted mt-2 text-[11px]">
          {daysLeft} hari lagi · boleh belanja{" "}
          <span className="text-text-secondary font-semibold tabular-nums">
            {formatCurrency(Math.round(perDay))}
          </span>{" "}
          per hari kalau mau pas
        </p>

        {/* Budget / spent / left: the three numbers behind the bar */}
        <div className="mt-5 grid max-[30rem]:divide-border max-[30rem]:bg-bg-elevated max-[30rem]:divide-y max-[30rem]:rounded-xl min-[30rem]:grid-cols-3 min-[30rem]:gap-2 sm:gap-3">
          <div className="p-3 max-[30rem]:flex max-[30rem]:items-center max-[30rem]:justify-between max-[30rem]:gap-2 min-[30rem]:bg-bg-elevated min-[30rem]:rounded-xl">
            <span className="text-text-muted flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase">
              <i aria-hidden className="bg-text-muted/50 h-1.5 w-1.5 rounded-full" />
              Budget
            </span>
            <p className="text-text-primary text-right text-base font-bold tabular-nums [overflow-wrap:anywhere] min-[30rem]:mt-1.5 min-[30rem]:text-left">
              {formatCurrency(totalLimit)}
            </p>
          </div>
          <div className="p-3 max-[30rem]:flex max-[30rem]:items-center max-[30rem]:justify-between max-[30rem]:gap-2 min-[30rem]:bg-bg-elevated min-[30rem]:rounded-xl">
            <span className="text-text-muted flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase">
              <i aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: getBudgetColor(totalPct) }} />
              Terpakai
            </span>
            <p
              className="text-right text-base font-bold tabular-nums [overflow-wrap:anywhere] min-[30rem]:mt-1.5 min-[30rem]:text-left"
              style={{ color: getBudgetColor(totalPct) }}
            >
              {formatCurrency(totalSpent)}
            </p>
          </div>
          <div className="p-3 max-[30rem]:flex max-[30rem]:items-center max-[30rem]:justify-between max-[30rem]:gap-2 min-[30rem]:bg-bg-elevated min-[30rem]:rounded-xl">
            <span className="text-text-muted flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase">
              <i aria-hidden className={`h-1.5 w-1.5 rounded-full ${remaining < 0 ? "bg-danger" : "bg-success"}`} />
              Sisa
            </span>
            <p
              className={`text-right text-base font-bold tabular-nums [overflow-wrap:anywhere] min-[30rem]:mt-1.5 min-[30rem]:text-left ${
                remaining < 0 ? "text-danger" : "text-success"
              }`}
            >
              {formatCurrency(Math.max(0, remaining))}
            </p>
          </div>
        </div>

        {/* Where the budget actually sits: one segment per category, width = share */}
        {pager.items.length > 1 && (
          <div className="mt-4">
            <div
              className="bg-bg-elevated flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full"
              role="img"
              aria-label="Sebaran anggaran per kategori"
            >
              {pager.items.map((b) => (
                <span
                  key={b.id}
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(2, (b.limit / (totalLimit || 1)) * 100)}%`,
                    background: b.color,
                  }}
                />
              ))}
            </div>
            <div className="text-text-muted mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
              {[...pager.items]
                .sort((a, b) => b.limit - a.limit)
                .slice(0, 3)
                .map((b) => (
                  <span key={b.id} className="inline-flex items-center gap-1.5">
                    <i aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: b.color }} />
                    {b.category}
                    <span className="text-text-secondary font-semibold tabular-nums">
                      {Math.round((b.limit / (totalLimit || 1)) * 100)}%
                    </span>
                  </span>
                ))}
            </div>
          </div>
        )}
      </section>

      {/* ── Budget cards grid ─────────────────────────────────────────────── */}
      <ServerListStatus {...pager} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {pager.items.map((budget) => {
          const pct = percentage(budget.spent, budget.limit);
          const isOverspent = budget.spent > budget.limit;
          const isWarning = !isOverspent && pct >= 80;

          return (
            <Card
              key={budget.id}
              className="group relative flex flex-col gap-4 overflow-hidden"
            >
              {/* The category's own colour, carried down the card's spine */}
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 w-1"
                style={{ background: budget.color }}
              />
              {/* Card header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <IconTile
                    icon={budget.categoryIcon || "Tag"}
                    color={budget.color}
                    size="lg"
                    className="h-11 w-11 rounded-[13px]"
                  />
                  <div className="min-w-0">
                    <h3 className="text-text-primary truncate text-sm font-bold">
                      {budget.category}
                      {(() => {
                        if (!budget.subCategoryId) return null;
                        const master = budget.categoryId
                          ? categories.find((c) => c.id === budget.categoryId)
                          : categories.find(
                              (c) =>
                                c.name.toLowerCase() ===
                                budget.category.toLowerCase(),
                            );
                        const sub = master?.subCategories.find(
                          (s) => s.id === budget.subCategoryId,
                        );
                        if (!sub) return null;
                        return (
                          <span className="text-text-muted ml-1 inline-flex items-center gap-1 font-normal">
                            ·{" "}
                            <DynamicIcon name={sub.icon} className="h-3 w-3" />{" "}
                            {sub.name}
                          </span>
                        );
                      })()}
                    </h3>
                    <Badge variant="default" size="sm" className="mt-1">
                      {PERIOD_LABELS[budget.period]}
                    </Badge>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setUsageBudget(budget)}
                    aria-label={`Lihat detail pemakaian ${budget.category}`}
                    title="Detail pemakaian"
                    className="bg-bg-elevated text-text-secondary hover:text-primary focus-visible:ring-primary flex h-8 w-8 items-center justify-center rounded-md focus-visible:ring-2 max-sm:h-11 max-sm:w-11"
                  >
                    <List aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <div className="flex shrink-0 items-center gap-1 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 max-sm:[&>button]:inline-flex max-sm:[&>button]:min-h-11 max-sm:[&>button]:min-w-11 max-sm:[&>button]:items-center max-sm:[&>button]:justify-center">
                    <button
                      onClick={() => openEdit(budget)}
                      className="bg-bg-elevated text-text-secondary hover:text-primary hover:bg-primary/10 flex max-sm:h-11 max-sm:w-11 h-7 w-7 items-center justify-center rounded-md transition-colors"
                      title="Edit anggaran"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => deleteBudget(budget.id)}
                      className="bg-bg-elevated text-text-secondary hover:text-danger hover:bg-danger/10 flex max-sm:h-11 max-sm:w-11 h-7 w-7 items-center justify-center rounded-md transition-colors"
                      title="Hapus anggaran"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Spent / limit, then what is left in plain words */}
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span
                    className="text-xl font-bold tabular-nums"
                    style={{ color: getBudgetColor(pct) }}
                  >
                    {formatCurrency(budget.spent)}
                  </span>
                  <span className="text-text-muted text-sm">
                    / {formatCurrency(budget.limit)}
                  </span>
                </div>
                <p className="text-text-muted mt-0.5 text-[11px]">
                  {isOverspent ? (
                    <span className="text-danger font-semibold">
                      Lewat {formatCurrency(budget.spent - budget.limit)}
                    </span>
                  ) : (
                    <>
                      Sisa{" "}
                      <span className="text-text-secondary font-semibold tabular-nums">
                        {formatCurrency(budget.limit - budget.spent)}
                      </span>
                    </>
                  )}
                </p>
              </div>

              {/* Progress bar with the same pace tick as the hero */}
              <div className="relative">
                <ProgressBar
                  value={budget.spent}
                  max={budget.limit}
                  size="sm"
                  animated
                />
                {budget.period === "monthly" && (
                  <span
                    aria-hidden
                    className="bg-text-primary/55 absolute -top-1 -bottom-1 w-0.5 rounded"
                    style={{ left: `calc(${pace}% - 1px)` }}
                  />
                )}
              </div>

              {/* Footer: pct + alert badge */}
              <div className="flex items-center justify-between">
                <span className="text-text-muted text-xs font-medium tabular-nums">{pct}% terpakai</span>
                {isOverspent ? (
                  <Badge variant="danger" size="sm">
                    Melebihi Batas
                  </Badge>
                ) : isWarning ? (
                  <Badge variant="warning" size="sm">
                    {Math.round(pct)}% Terpakai
                  </Badge>
                ) : null}
              </div>

              {/* Wallet tag if present */}
              {budget.walletId &&
                (() => {
                  const w = allWallets.find((x) => x.id === budget.walletId);
                  return w ? (
                    <span className="bg-bg-elevated text-text-muted -mt-1 inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium">
                      <DynamicIcon name={w.icon} className="h-3 w-3" />{" "}
                      {w.name}
                    </span>
                  ) : null;
                })()}
            </Card>
          );
        })}

        {pager.total === 0 && !pager.loading && !pager.error && (
          <div className="lg:col-span-2">
            <Card className="py-16 text-center">
              <PiggyBank className="text-text-muted mx-auto mb-3 h-10 w-10" />
              <p className="text-text-muted text-sm">
                Belum ada anggaran {PERIOD_LABELS[period].toLowerCase()}
              </p>
              <div className="mt-4 flex justify-center">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={openAdd}
                >
                  Tambah Anggaran
                </Button>
              </div>
            </Card>
          </div>
        )}
      </div>
      <Pagination {...pager} label="anggaran" />

      {/* ── Budget Analysis ───────────────────────────────────────────────── */}
      {pager.total > 0 && (
        <Card>
          <CardHead
            title="Analisis anggaran"
            subtitle="Porsi tiap kategori dari total budget"
          />
          <CardBody>
            <ServerListStatus {...breakdownPager} />
            <div className="space-y-3">
              {breakdownPager.items.map((budget) => {
                  const sharePct = percentage(budget.limit, totalLimit);
                  const spentPct = percentage(budget.spent, budget.limit);
                  return (
                    <div key={budget.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <IconTile
                            icon={budget.categoryIcon || "Tag"}
                            color={budget.color}
                            size="sm"
                          />
                          <span className="text-text-secondary truncate font-medium">
                            {budget.category}
                            {(() => {
                              if (!budget.subCategoryId) return null;
                              const master = budget.categoryId
                                ? categories.find(
                                    (c) => c.id === budget.categoryId,
                                  )
                                : categories.find(
                                    (c) =>
                                      c.name.toLowerCase() ===
                                      budget.category.toLowerCase(),
                                  );
                              const sub = master?.subCategories.find(
                                (s) => s.id === budget.subCategoryId,
                              );
                              if (!sub) return null;
                              return (
                                <span className="text-text-muted ml-1 font-normal">
                                  · {sub.name}
                                </span>
                              );
                            })()}
                          </span>
                        </div>
                        <div className="ml-2 flex shrink-0 items-center gap-3">
                          <span className="text-text-muted tabular-nums">
                            {formatCurrency(budget.limit)}
                          </span>
                          <span className="text-text-primary font-semibold tabular-nums">
                            {sharePct}%
                          </span>
                          <span
                            className="rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: `color-mix(in oklab, ${getBudgetColor(spentPct)} 14%, transparent)`,
                              color: getBudgetColor(spentPct),
                            }}
                          >
                            {spentPct}% terpakai
                          </span>
                        </div>
                      </div>
                      <div className="bg-bg-elevated h-1.5 overflow-hidden rounded-full">
                        <div
                          className="h-full rounded-full transition-all duration-700 ease-out"
                          style={{
                            width: `${sharePct}%`,
                            backgroundColor: budget.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
            <Pagination {...breakdownPager} label="rincian anggaran" />
          </CardBody>
        </Card>
      )}

      {/* ── Add / Edit Budget Modal ────────────────────────────────────────── */}
      <Modal
        open={!!usageBudget}
        onClose={() => setUsageBudget(null)}
        title={`Pemakaian ${usageBudget?.category ?? "anggaran"}`}
        description={usageBudget ? `Periode ${PERIOD_LABELS[usageBudget.period].toLowerCase()} berjalan` : undefined}
      >
        <ServerListStatus {...usagePager} />
        {usagePager.initialized && usagePager.total === 0 && (
          <p className="text-text-secondary text-sm">Belum ada pengeluaran untuk anggaran ini.</p>
        )}
        <ul className="divide-border divide-y">
          {usagePager.items.map((transaction) => (
            <li key={transaction.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 text-sm">
              <div className="min-w-0 break-words">
                <p className="text-text-primary font-medium">{transaction.description || transaction.category}</p>
                <p className="text-text-secondary text-xs">
                  {[formatDate(transaction.date), transaction.walletName].filter(Boolean).join(" · ")}
                </p>
              </div>
              <span className="text-text-primary font-semibold tabular-nums">{formatCurrency(transaction.amount)}</span>
            </li>
          ))}
        </ul>
        <Pagination {...usagePager} label="transaksi" />
      </Modal>

      <Modal
        open={showModal}
        onClose={closeModal}
        title={editingId ? "Edit Anggaran" : "Tambah Anggaran"}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Batas Anggaran (Rp)"
              currency
              type="number"
              min="0"
              step="any"
              placeholder="0"
              value={form.limit}
              onChange={(e) => fld("limit", e.target.value)}
              required
            />
            {/* Spacer keeps the 2-col rhythm aligned; the picker is full-width below. */}
            <div />
          </div>

          {/* Master category picker */}
          <div className="flex flex-col gap-1.5">
            <label className="text-text-secondary text-sm font-medium">
              Kategori (master){" "}
              <span className="text-text-muted font-normal">
                (payung anggaran)
              </span>
            </label>
            {categories.filter((c) => c.type === "expense").length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {categories
                  .filter((c) => c.type === "expense")
                  .sort(
                    (a, b) =>
                      a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
                  )
                  .map((c) => {
                    const active = form.categoryId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          fld("categoryId", c.id);
                          fld("subCategoryId", "");
                          fld("category", c.name);
                          fld("categoryIcon", c.icon);
                          fld("color", c.color);
                        }}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium max-sm:min-h-11 transition-all`}
                        style={
                          active
                            ? {
                                backgroundColor: `${c.color}25`,
                                color: c.color,
                                outline: `2px solid ${c.color}60`,
                                outlineOffset: "1px",
                              }
                            : { backgroundColor: "var(--bg-elevated, #1a1d27)" }
                        }
                      >
                        <DynamicIcon name={c.icon} className="h-5 w-5" />
                        {c.name}
                      </button>
                    );
                  })}
              </div>
            ) : (
              <p className="text-text-muted text-[11px] italic">
                Belum ada master kategori. Buka{" "}
                <a
                  href="/categories"
                  className="text-primary underline underline-offset-2"
                >
                  halaman Kategori
                </a>{" "}
                untuk menambah, atau ketik manual di bawah.
              </p>
            )}
            <Input
              placeholder="Atau ketik kategori khusus..."
              value={form.category}
              onChange={(e) => {
                fld("category", e.target.value);
                fld("categoryId", "");
                fld("subCategoryId", "");
              }}
            />
          </div>

          {/* Sub-category picker (only when a master is picked) */}
          {form.categoryId && (
            <div className="flex flex-col gap-1.5">
              <label className="text-text-secondary text-sm font-medium">
                Jenis Anggaran{" "}
                <span className="text-text-muted font-normal">
                  (sub-kategori, mis. Gaji Pokok, Bonus)
                </span>
              </label>
              {(() => {
                const master = categories.find((c) => c.id === form.categoryId);
                const subs = master?.subCategories ?? [];
                if (subs.length > 0) {
                  return (
                    <div className="flex flex-wrap gap-1.5">
                      {subs.map((s) => {
                        const active = form.subCategoryId === s.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              fld("subCategoryId", s.id);
                              fld("newSubCategoryName", s.name);
                              fld("categoryIcon", s.icon);
                              fld("color", s.color);
                            }}
                            className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium max-sm:min-h-11 transition-all"
                            style={
                              active
                                ? {
                                    backgroundColor: `${s.color}25`,
                                    color: s.color,
                                    outline: `2px solid ${s.color}60`,
                                    outlineOffset: "1px",
                                  }
                                : {
                                    backgroundColor:
                                      "var(--bg-elevated, #1a1d27)",
                                  }
                            }
                          >
                            <DynamicIcon name={s.icon} className="h-4 w-4" />
                            {s.name}
                          </button>
                        );
                      })}
                    </div>
                  );
                }
                return null;
              })()}
              <Input
                placeholder="Atau ketik jenis baru (otomatis dibuat di master)"
                value={form.newSubCategoryName}
                onChange={(e) => {
                  fld("newSubCategoryName", e.target.value);
                  fld("subCategoryId", "");
                }}
              />
            </div>
          )}

          <IconPicker
            label="Ikon Kategori"
            value={form.categoryIcon}
            onChange={(icon) => fld("categoryIcon", icon)}
            quickIcons={QUICK_ICONS}
          />

          <div className="grid grid-cols-2 gap-4">
            {/* Period */}
            <div className="flex flex-col gap-1.5">
              <label className="text-text-secondary text-sm font-medium">
                Periode
              </label>
              <select
                value={form.period}
                onChange={(e) => fld("period", e.target.value as BudgetPeriod)}
                className="bg-bg-surface border-border text-text-primary focus:border-primary focus:ring-primary/20 h-10 rounded-lg border px-3 text-sm focus:ring-1 focus:outline-none transition-colors"
              >
                <option value="monthly">Bulanan</option>
                <option value="weekly">Mingguan</option>
                <option value="daily">Harian</option>
              </select>
            </div>

            {/* Color */}
            <div className="flex flex-col gap-1.5">
              <label className="text-text-secondary text-sm font-medium">
                Warna
              </label>
              <div className="flex h-10 items-center gap-2">
                <input
                  type="color"
                  value={form.color}
                  onChange={(e) => fld("color", e.target.value)}
                  className="border-border bg-bg-surface h-9 w-14 cursor-pointer rounded-lg border p-1"
                />
                <span className="text-text-muted font-mono text-sm">
                  {form.color}
                </span>
              </div>
            </div>
          </div>

          {/* Wallet (optional) */}
          <div className="flex flex-col gap-1.5">
            <label className="text-text-secondary text-sm font-medium">
              Dompet{" "}
              <span className="text-text-muted font-normal">(opsional)</span>
            </label>
            <WalletPicker value={form.walletId} onChange={(value) => fld("walletId", value)} wallets={allWallets} emptyLabel="Semua Dompet" />
          </div>

          {/* Preview */}
          {form.category && form.limit && (
            <div
              className="flex items-center gap-3 rounded-xl border p-3"
              style={{
                backgroundColor: `${form.color}12`,
                borderColor: `${form.color}30`,
              }}
            >
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg"
                style={{ backgroundColor: `${form.color}22`, color: form.color }}
              >
                <DynamicIcon name={form.categoryIcon} className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-text-primary text-sm font-semibold">
                  {form.category}
                  {(form.subCategoryId || form.newSubCategoryName.trim()) && (
                    <span className="text-text-muted font-normal">
                      {" "}
                      -{" "}
                      {form.subCategoryId
                        ? categories
                            .find((c) => c.id === form.categoryId)
                            ?.subCategories.find(
                              (s) => s.id === form.subCategoryId,
                            )?.name
                        : form.newSubCategoryName.trim()}
                      <span className="ml-1 text-[10px]"> (baru)</span>
                    </span>
                  )}
                </p>
                <p className="text-text-muted text-xs">
                  Budget {PERIOD_LABELS[form.period].toLowerCase()}:{" "}
                  {formatCurrency(parseFloat(form.limit) || 0)}
                </p>
              </div>
              <div
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: form.color }}
              />
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={closeModal}>
              Batal
            </Button>
            <Button type="submit">
              {editingId ? "Simpan Perubahan" : "Tambah Anggaran"}
            </Button>
          </div>
        </form>
      </Modal>
    </PageWrapper>
  );
}
