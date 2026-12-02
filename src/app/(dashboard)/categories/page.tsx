"use client";

import { useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  FolderTree,
  Tag,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { DynamicIcon } from "~/components/ui/dynamic-icon";
import { IconPicker as SharedIconPicker } from "~/components/ui/icon-picker";
import { PageWrapper } from "~/components/layout/page-wrapper";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { CardHead } from "~/components/ui/card-head";
import { IconTile } from "~/components/ui/icon-tile";
import { Badge } from "~/components/ui/badge";
import { Modal } from "~/components/ui/modal";
import { Input } from "~/components/ui/input";
import { useFinanceStore } from "~/store/useFinanceStore";
import { cn } from "~/lib/utils";
import type { Category, CategoryKind, SubCategory } from "~/lib/types";
import { Pagination } from "~/components/ui/pagination";
import { ServerListStatus, ServerPaginatedList } from "~/components/ui/server-paginated-list";
import { useServerPagination } from "~/lib/use-server-pagination";

// ─── Constants ─────────────────────────────────────────────────────────────────

type TabKey = "expense" | "income";

const TABS: { key: TabKey; label: string; icon: string }[] = [
  { key: "expense", label: "Pengeluaran", icon: "TrendingDown" },
  { key: "income", label: "Pemasukan", icon: "TrendingUp" },
];

const CATEGORY_ICONS = [
  "Home",
  "Car",
  "ShoppingCart",
  "Coffee",
  "Utensils",
  "Film",
  "HeartPulse",
  "Lightbulb",
  "Smartphone",
  "Gift",
  "Briefcase",
  "TrendingUp",
  "GraduationCap",
  "Plane",
  "Gamepad2",
  "Zap",
  "Baby",
  "Book",
  "Music",
  "Dumbbell",
];

const QUICK_COLORS = [
  "#f97316",
  "#3b82f6",
  "#a855f7",
  "#ec4899",
  "#22c55e",
  "#FFD147",
  "#06b6d4",
  "#f59e0b",
  "#ef4444",
  "#FFB347",
  "#10b981",
  "#0ea5e9",
];

// ─── Types ─────────────────────────────────────────────────────────────────────

interface CategoryForm {
  id?: string;
  type: CategoryKind;
  name: string;
  icon: string;
  color: string;
  sortOrder: number;
  isSystem: boolean;
}

interface SubCategoryForm {
  id?: string;
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  sortOrder: number;
  isSystem: boolean;
}

const EMPTY_CAT_FORM = (type: CategoryKind): CategoryForm => ({
  type,
  name: "",
  icon: "Folder",
  color: "#FFD147",
  sortOrder: 0,
  isSystem: false,
});

const EMPTY_SUB_FORM = (categoryId: string): SubCategoryForm => ({
  categoryId,
  name: "",
  icon: "Tag",
  color: "#FFD147",
  sortOrder: 0,
  isSystem: false,
});

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function CategoriesPage() {
  const categories = useFinanceStore((s) => s.categories);
  const addCategory = useFinanceStore((s) => s.addCategory);
  const updateCategory = useFinanceStore((s) => s.updateCategory);
  const deleteCategory = useFinanceStore((s) => s.deleteCategory);
  const addSubCategory = useFinanceStore((s) => s.addSubCategory);
  const updateSubCategory = useFinanceStore((s) => s.updateSubCategory);
  const deleteSubCategory = useFinanceStore((s) => s.deleteSubCategory);
  const refreshCategories = useFinanceStore((s) => s.refreshCategories);

  const [tab, setTab] = useState<TabKey>("expense");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState<CategoryForm>(
    EMPTY_CAT_FORM("expense"),
  );

  // Sub-category modal
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subForm, setSubForm] = useState<SubCategoryForm>(EMPTY_SUB_FORM(""));

  // Confirm-delete dialog
  const [confirmDelete, setConfirmDelete] = useState<
    | { kind: "category"; id: string; name: string }
    | { kind: "subCategory"; id: string; name: string; parentName: string }
    | null
  >(null);

  const categoryPager = useServerPagination<
    Category & { subCategoryCount: number },
    { expense: number; income: number; transfer: number; expenseSubs: number; incomeSubs: number }
  >("/categories", { type: tab }, { resource: "categories" });
  const { expense = 0, income = 0, expenseSubs = 0, incomeSubs = 0 } = categoryPager.summary ?? {};

  // ── Modal helpers ─────────────────────────────────────────────────────────

  function openAddCategory() {
    setCatForm(EMPTY_CAT_FORM(tab));
    setCatModalOpen(true);
  }

  function openEditCategory(c: Category) {
    setCatForm({
      id: c.id,
      type: c.type,
      name: c.name,
      icon: c.icon,
      color: c.color,
      sortOrder: c.sortOrder,
      isSystem: c.isSystem,
    });
    setCatModalOpen(true);
  }

  async function submitCategory() {
    if (!catForm.name.trim()) return;
    const payload = {
      type: catForm.type,
      name: catForm.name.trim(),
      icon: catForm.icon || "Folder",
      color: catForm.color || "#FFD147",
      sortOrder: catForm.sortOrder,
      isSystem: catForm.isSystem,
    };
    if (catForm.id) {
      await updateCategory(catForm.id, payload);
    } else {
      await addCategory(payload);
    }
    setCatModalOpen(false);
  }

  function openAddSub(parent: Category) {
    // Inherit parent's color/icon as a sensible default.
    setSubForm({
      ...EMPTY_SUB_FORM(parent.id),
      color: parent.color,
      icon: parent.icon,
    });
    setSubModalOpen(true);
  }

  function openEditSub(sub: SubCategory) {
    setSubForm({
      id: sub.id,
      categoryId: sub.categoryId,
      name: sub.name,
      icon: sub.icon,
      color: sub.color,
      sortOrder: sub.sortOrder,
      isSystem: sub.isSystem,
    });
    setSubModalOpen(true);
  }

  async function submitSub() {
    if (!subForm.name.trim() || !subForm.categoryId) return;
    const payload = {
      categoryId: subForm.categoryId,
      name: subForm.name.trim(),
      icon: subForm.icon || "Tag",
      color: subForm.color || "#FFD147",
      sortOrder: subForm.sortOrder,
      isSystem: subForm.isSystem,
    };
    if (subForm.id) {
      await updateSubCategory(subForm.id, payload);
    } else {
      await addSubCategory(payload);
    }
    setSubModalOpen(false);
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    if (confirmDelete.kind === "category") {
      await deleteCategory(confirmDelete.id);
    } else {
      await deleteSubCategory(confirmDelete.id);
    }
    setConfirmDelete(null);
  }

  async function seedDefaults() {
    // Quick seed: only adds categories that don't exist yet.
    const existing = new Set(
      categories.map((c) => `${c.type}::${c.name.toLowerCase()}`),
    );
    const defaults: Array<
      Omit<Category, "id" | "subCategories" | "createdAt" | "updatedAt">
    > = [
      {
        type: "expense",
        name: "Makan",
        icon: "Utensils",
        color: "#f97316",
        sortOrder: 0,
        isSystem: false,
      },
      {
        type: "expense",
        name: "Transport",
        icon: "Car",
        color: "#3b82f6",
        sortOrder: 1,
        isSystem: false,
      },
      {
        type: "expense",
        name: "Belanja",
        icon: "ShoppingCart",
        color: "#a855f7",
        sortOrder: 2,
        isSystem: false,
      },
      {
        type: "expense",
        name: "Hiburan",
        icon: "Film",
        color: "#ec4899",
        sortOrder: 3,
        isSystem: false,
      },
      {
        type: "expense",
        name: "Kesehatan",
        icon: "HeartPulse",
        color: "#22c55e",
        sortOrder: 4,
        isSystem: false,
      },
      {
        type: "expense",
        name: "Tagihan",
        icon: "Lightbulb",
        color: "#FFD147",
        sortOrder: 5,
        isSystem: false,
      },
      {
        type: "income",
        name: "Gaji",
        icon: "Briefcase",
        color: "#22c55e",
        sortOrder: 0,
        isSystem: false,
      },
      {
        type: "income",
        name: "Freelance",
        icon: "Laptop",
        color: "#06b6d4",
        sortOrder: 1,
        isSystem: false,
      },
      {
        type: "income",
        name: "Investasi",
        icon: "TrendingUp",
        color: "#a855f7",
        sortOrder: 2,
        isSystem: false,
      },
      {
        type: "income",
        name: "Hadiah",
        icon: "Gift",
        color: "#f59e0b",
        sortOrder: 3,
        isSystem: false,
      },
    ];
    for (const c of defaults) {
      if (!existing.has(`${c.type}::${c.name.toLowerCase()}`)) {
        await addCategory(c);
      }
    }
    await refreshCategories();
  }

  const canSeed = categoryPager.initialized && categoryPager.total === 0;

  return (
    <PageWrapper
      title="Kategori & Sub-Kategori"
      subtitle="Kelola master kategori dan sub-kategori transaksi & anggaran"
      actions={
        <Button
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={openAddCategory}
        >
          Tambah Kategori
        </Button>
      }
    >
      {/* ── Hero: the map of the taxonomy, plus its two tabs ─────────── */}
      <section className="card">
        <CardHead
          title="Struktur kategori"
          subtitle="Master jadi payung transaksi dan anggaran; sub merinci jenisnya"
          action={
            <div role="group" aria-label="Jenis kategori" className="bg-bg-elevated flex max-w-full flex-wrap gap-1 rounded-xl p-1 sm:w-fit">
              {TABS.map((t) => {
                const count = categoryPager.summary?.[t.key] ?? 0;
                return (
                  <button
                    key={t.key}
                    onClick={() => setTab(t.key)}
                    aria-pressed={tab === t.key}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium transition-colors max-sm:min-h-11 max-sm:flex-auto sm:px-4",
                      tab === t.key
                        ? "bg-bg-surface text-text-primary shadow-sm"
                        : "text-text-muted hover:text-text-secondary",
                    )}
                  >
                    <DynamicIcon name={t.icon} className="h-5 w-5 shrink-0" />
                    {t.label}
                    <span className="bg-bg-base text-text-muted rounded-full px-1.5 py-0.5 text-[10px]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          }
        />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile
            label="Kategori Pengeluaran"
            value={expense}
            icon="TrendingDown"
            color="#f97316"
          />
          <StatTile
            label="Sub Pengeluaran"
            value={expenseSubs}
            icon="Tags"
            color="#3b82f6"
          />
          <StatTile
            label="Kategori Pemasukan"
            value={income}
            icon="TrendingUp"
            color="#22c55e"
          />
          <StatTile
            label="Sub Pemasukan"
            value={incomeSubs}
            icon="Tag"
            color="#a855f7"
          />
        </div>

        {/* How much of the taxonomy is actually filled in: a master with no
            subs is a category that will collect unsorted transactions. */}
        {categoryPager.items.length > 0 &&
          (() => {
            const total = categoryPager.items.length;
            const covered = categoryPager.items.filter(
              (c) => c.subCategoryCount > 0,
            ).length;
            const pct = Math.round((covered / total) * 100);
            return (
              <div className="mt-4">
                <div className="bg-bg-elevated h-1.5 w-full overflow-hidden rounded-full">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, background: "var(--gradient-primary)" }}
                  />
                </div>
                <p className="text-text-muted mt-2 text-[11px]">
                  <span className="text-text-secondary font-semibold tabular-nums">
                    {covered} dari {total}
                  </span>{" "}
                  kategori sudah punya sub
                  {covered < total && (
                    <>
                      {" "}
                      · {total - covered} masih kosong
                    </>
                  )}
                </p>
              </div>
            );
          })()}
      </section>

      {/* ── Empty state with seed button ────────────────────────────── */}
      <ServerListStatus {...categoryPager} />
      {categoryPager.initialized && !categoryPager.loading && !categoryPager.error && categoryPager.total === 0 && (
        <Card className="py-14 text-center">
          <FolderTree className="text-text-muted mx-auto mb-3 h-12 w-12" />
          <p className="text-text-primary text-sm font-semibold">
            Belum ada kategori {tab === "expense" ? "pengeluaran" : "pemasukan"}
          </p>
          <p className="text-text-muted mx-auto mt-1 max-w-sm text-xs">
            Buat master kategori agar transaksi &amp; anggaran punya payung yang
            konsisten, lalu tambahkan sub-kategori untuk rincian (mis. Gaji →
            Gaji Pokok, Bonus).
          </p>
          <div className="mt-5 flex justify-center gap-2">
            {canSeed && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                onClick={seedDefaults}
              >
                Seed Default
              </Button>
            )}
            <Button
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openAddCategory}
            >
              Tambah Kategori
            </Button>
          </div>
        </Card>
      )}

      {/* ── Master category list ────────────────────────────────────── */}
      {categoryPager.total > 0 && (
        <div className="space-y-2">
          {categoryPager.items.map((c) => {
            const isOpen = expanded[c.id] ?? true;
            return (
              <Card
                key={c.id}
                padding="sm"
                className="relative overflow-hidden"
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 w-1"
                  style={{ background: c.color }}
                />
                {/* Master row */}
                <div className="flex items-center gap-3 p-2">
                  <button
                    onClick={() =>
                      setExpanded((p) => ({ ...p, [c.id]: !(p[c.id] ?? true) }))
                    }
                    className="text-text-muted hover:bg-bg-elevated flex max-sm:h-11 max-sm:w-11 h-7 w-7 items-center justify-center rounded-md"
                    aria-label={isOpen ? "Tutup" : "Buka"}
                  >
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                  </button>

                  <IconTile icon={c.icon} color={c.color} size="lg" className="h-10 w-10 rounded-[12px]" />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-text-primary truncate text-sm font-bold">
                        {c.name}
                      </h3>
                      {c.isSystem && (
                        <Badge variant="default" size="sm">
                          Sistem
                        </Badge>
                      )}
                      <Badge variant="default" size="sm">
                        {c.subCategoryCount} sub
                      </Badge>
                    </div>
                    <p className="text-text-muted font-mono text-[11px]">
                      {c.color}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Plus className="h-3 w-3" />}
                      onClick={() => openAddSub(c)}
                    >
                      Sub
                    </Button>
                    <button
                      onClick={() => openEditCategory(c)}
                      className="bg-bg-elevated text-text-secondary hover:text-primary hover:bg-primary/10 flex max-sm:h-11 max-sm:w-11 h-7 w-7 items-center justify-center rounded-md transition-colors"
                      title="Edit kategori"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() =>
                        setConfirmDelete({
                          kind: "category",
                          id: c.id,
                          name: c.name,
                        })
                      }
                      className="bg-bg-elevated text-text-secondary hover:text-danger hover:bg-danger/10 flex max-sm:h-11 max-sm:w-11 h-7 w-7 items-center justify-center rounded-md transition-colors"
                      title="Hapus kategori"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Sub-categories */}
                {isOpen && (
                  <div className="mt-1 mr-1 mb-1 ml-3 border-l-2 pl-4" style={{ borderColor: `${c.color}33` }}>
                    {c.subCategoryCount === 0 ? (
                      <p className="text-text-muted py-2 text-[11px] italic">
                        Belum ada sub-kategori. Klik “Sub” untuk menambah.
                      </p>
                    ) : (
                      <ServerPaginatedList<SubCategory> path="/subCategories" query={{ categoryId: c.id }} resource="subCategories" label="sub-kategori">
                        {(items) => (
                      <div className="space-y-1.5">
                        {items.map((s) => (
                            <div
                              key={s.id}
                              className="group bg-bg-elevated/40 hover:bg-bg-elevated flex items-center gap-3 rounded-md px-3 py-2 transition-colors"
                            >
                              <IconTile icon={s.icon} color={s.color} size="sm" />
                              <span className="text-text-primary min-w-0 flex-1 truncate text-sm font-medium">
                                {s.name}
                              </span>
                              {s.isSystem && (
                                <Badge variant="default" size="sm">
                                  Sistem
                                </Badge>
                              )}
                              <div className="flex items-center gap-1 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 max-sm:[&>button]:inline-flex max-sm:[&>button]:min-h-11 max-sm:[&>button]:min-w-11 max-sm:[&>button]:items-center max-sm:[&>button]:justify-center">
                                <button
                                  onClick={() => openEditSub(s)}
                                  className="text-text-muted hover:text-primary hover:bg-primary/10 flex max-sm:h-11 max-sm:w-11 h-6 w-6 items-center justify-center rounded-md transition-colors"
                                  title="Edit sub"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() =>
                                    setConfirmDelete({
                                      kind: "subCategory",
                                      id: s.id,
                                      name: s.name,
                                      parentName: c.name,
                                    })
                                  }
                                  className="text-text-muted hover:text-danger hover:bg-danger/10 flex max-sm:h-11 max-sm:w-11 h-6 w-6 items-center justify-center rounded-md transition-colors"
                                  title="Hapus sub"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>
                        )}
                      </ServerPaginatedList>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
      <Pagination {...categoryPager} label="kategori" />

      {/* ── Confirm Delete Dialog ─────────────────────────────────────── */}
      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="Hapus?"
        size="sm"
      >
        <div className="space-y-3">
          <div className="bg-danger/10 border-danger/20 flex items-start gap-3 rounded-lg border p-3">
            <AlertTriangle className="text-danger mt-0.5 h-4 w-4 shrink-0" />
            <p className="text-text-primary text-sm">
              {confirmDelete?.kind === "category" ? (
                <>
                  Kategori <b>{confirmDelete.name}</b> dan seluruh
                  sub-kategorinya akan dihapus. Transaksi &amp; anggaran lama
                  tetap aman (kategori string tetap tersimpan).
                </>
              ) : (
                <>
                  Sub-kategori <b>{confirmDelete?.name}</b> dari kategori{" "}
                  <b>
                    {confirmDelete?.kind === "subCategory" &&
                      confirmDelete.parentName}
                  </b>{" "}
                  akan dihapus.
                </>
              )}
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>
              Batal
            </Button>
            <Button variant="danger" onClick={handleConfirmDelete}>
              Ya, Hapus
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── Category Modal ─────────────────────────────────────────── */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={catForm.id ? "Edit Kategori" : "Tambah Kategori"}
        description="Master kategori jadi payung transaksi, anggaran, dan tagihan."
        size="md"
      >
        <CategoryFormFields form={catForm} setForm={setCatForm} />
        <div className="flex justify-end gap-2 pt-4">
          <Button variant="outline" onClick={() => setCatModalOpen(false)}>
            Batal
          </Button>
          <Button onClick={submitCategory}>
            {catForm.id ? "Simpan Perubahan" : "Tambah"}
          </Button>
        </div>
      </Modal>

      {/* ── Sub-Category Modal ─────────────────────────────────────── */}
      <Modal
        open={subModalOpen}
        onClose={() => setSubModalOpen(false)}
        title={subForm.id ? "Edit Sub-Kategori" : "Tambah Sub-Kategori"}
        description="Sub-kategori merinci 'jenis' di bawah master (misal Gaji -> Gaji Pokok, Bonus)."
      >
        <SubCategoryFormFields form={subForm} setForm={setSubForm} />
        <div className="flex justify-end gap-2 pt-4">
          <Button variant="outline" onClick={() => setSubModalOpen(false)}>
            Batal
          </Button>
          <Button onClick={submitSub}>
            {subForm.id ? "Simpan Perubahan" : "Tambah"}
          </Button>
        </div>
      </Modal>
    </PageWrapper>
  );
}

// ─── Sub-components ────────────────────────────────────────────────────────────

function StatTile({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: number;
  icon: string;
  color: string;
}) {
  return (
    <Card padding="sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <IconTile icon={icon} color={color} size="lg" className="h-10 w-10 rounded-[12px]" />
        <div className="min-w-0 flex-[1_0_min(100%,5.5rem)]">
          <p className="text-text-muted text-[11px] tracking-wide uppercase [overflow-wrap:anywhere]">
            {label}
          </p>
          <p className="text-text-primary text-lg font-bold tabular-nums">
            {value}
          </p>
        </div>
      </div>
    </Card>
  );
}

function CategoryFormFields({
  form,
  setForm,
}: {
  form: CategoryForm;
  setForm: React.Dispatch<React.SetStateAction<CategoryForm>>;
}) {
  const fld = <K extends keyof CategoryForm>(k: K, v: CategoryForm[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Nama Kategori"
          placeholder="cth. Gaji"
          value={form.name}
          onChange={(e) => fld("name", e.target.value)}
          required
        />
        <div className="flex flex-col gap-1.5">
          <label className="text-text-secondary text-sm font-medium">
            Tipe
          </label>
          <select
            value={form.type}
            onChange={(e) => fld("type", e.target.value as CategoryKind)}
            className="bg-bg-surface border-border text-text-primary focus:border-primary focus:ring-primary/20 h-10 max-sm:h-11 rounded-md border px-3 text-sm focus:ring-1 focus:outline-none transition-colors"
          >
            <option value="expense">Pengeluaran</option>
            <option value="income">Pemasukan</option>
            <option value="transfer">Transfer</option>
          </select>
        </div>
      </div>

      <IconPicker
        label="Ikon"
        value={form.icon}
        onChange={(v) => fld("icon", v)}
      />

      <ColorPicker
        label="Warna"
        value={form.color}
        onChange={(v) => fld("color", v)}
      />

      {form.isSystem && (
        <div className="text-text-muted text-[11px] italic">
          Kategori ini ditandai <b>sistem</b> dan tidak akan terhapus oleh reset
          data.
        </div>
      )}
    </div>
  );
}

function SubCategoryFormFields({
  form,
  setForm,
}: {
  form: SubCategoryForm;
  setForm: React.Dispatch<React.SetStateAction<SubCategoryForm>>;
}) {
  const fld = <K extends keyof SubCategoryForm>(k: K, v: SubCategoryForm[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="space-y-4">
      <Input
        label="Nama Sub-Kategori"
        placeholder="cth. Gaji Pokok"
        value={form.name}
        onChange={(e) => fld("name", e.target.value)}
        required
      />

      <IconPicker
        label="Ikon"
        value={form.icon}
        onChange={(v) => fld("icon", v)}
      />

      <ColorPicker
        label="Warna"
        value={form.color}
        onChange={(v) => fld("color", v)}
      />
    </div>
  );
}

function IconPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <SharedIconPicker
      label={label}
      value={value}
      onChange={onChange}
      quickIcons={CATEGORY_ICONS}
    />
  );
}

function ColorPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-text-secondary text-sm font-medium">{label}</label>
      <div className="flex flex-wrap gap-1.5">
        {QUICK_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            className={cn(
              "h-8 w-8 rounded-lg border-2 transition-all",
              value.toLowerCase() === c.toLowerCase()
                ? "scale-110 border-white"
                : "border-transparent hover:scale-105",
            )}
            style={{ backgroundColor: c }}
            aria-label={c}
          />
        ))}
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="border-border bg-bg-surface h-8 w-12 cursor-pointer rounded-md border p-0.5"
        />
        <span className="text-text-muted self-center font-mono text-xs">
          {value}
        </span>
      </div>
    </div>
  );
}
