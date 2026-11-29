"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  PieChart,
  TrendingUp,
  Calculator,
  Eye,
  Receipt,
  PiggyBank,
  Handshake,
  CreditCard,
  Heart,
  Users,
  RefreshCw,
  StickyNote,
  BarChart3,
  Bot,
  Repeat2,
  Trophy,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
  Shield,
  DollarSign,
  Coins,
  Landmark,
  Zap,
  Sparkles,
  FolderTree,
  Store,
  LogOut,
  Menu,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { cn, formatCurrency } from "~/lib/utils";
import { useSidebarStore } from "~/store/useSidebarStore";
import { useAppConfigStore } from "~/store/useAppConfigStore";
import { useAuthStore } from "~/store/useAuthStore";
import { useSafeToSpend } from "~/lib/use-safe-to-spend";
import styles from "./mobile-navigation.module.css";

interface NavItem {
  label: string;
  icon: LucideIcon;
  href: string;
  badge?: "bills";
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const dashboard: NavItem = {
  label: "Dashboard",
  icon: LayoutDashboard,
  href: "/dashboard",
};
const wallets: NavItem = { label: "Dompet", icon: Wallet, href: "/wallets" };
const transactions: NavItem = {
  label: "Transaksi",
  icon: ArrowLeftRight,
  href: "/transactions",
};
const PRIMARY_ITEMS = [dashboard, wallets, transactions];
const PRIMARY_HREFS = new Set(PRIMARY_ITEMS.map((item) => item.href));
const SETTINGS = { label: "Pengaturan", icon: Settings, href: "/settings" };

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Keuangan",
    items: [
      ...PRIMARY_ITEMS,
      { label: "Bisnis", icon: Store, href: "/businesses" },
      { label: "Anggaran", icon: PieChart, href: "/budget" },
    ],
  },
  {
    title: "Investasi",
    items: [
      { label: "Portofolio", icon: TrendingUp, href: "/investments" },
      { label: "Avg Down Calculator", icon: Calculator, href: "/avg-calculator" },
      { label: "Market Watch", icon: Eye, href: "/market-watch" },
    ],
  },
  {
    title: "Manajemen",
    items: [
      { label: "Kategori", icon: FolderTree, href: "/categories" },
      { label: "Tagihan", icon: Receipt, href: "/bills", badge: "bills" },
      { label: "Tabungan", icon: PiggyBank, href: "/savings" },
      { label: "Utang & Piutang", icon: Handshake, href: "/debts" },
      { label: "Kartu", icon: CreditCard, href: "/cards" },
      { label: "Wishlist", icon: Heart, href: "/wishlist" },
      { label: "Split Bill", icon: Users, href: "/split-bills" },
    ],
  },
  {
    title: "Aktivitas",
    items: [
      { label: "Transaksi Berulang", icon: Repeat2, href: "/recurring" },
      { label: "Reimbursement", icon: RefreshCw, href: "/reimbursement" },
      { label: "Catatan", icon: StickyNote, href: "/notes" },
      { label: "Statistik", icon: BarChart3, href: "/statistics" },
      { label: "Langganan", icon: CreditCard, href: "/subscription" },
    ],
  },
  {
    title: "Fitur",
    items: [
      { label: "Gamifikasi", icon: Trophy, href: "/gamification" },
      { label: "AI Bot", icon: Bot, href: "/ai-bot" },
    ],
  },
];

function isCurrentPath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

const ICON_MAP: Record<string, LucideIcon> = {
  TrendingUp,
  Wallet,
  PieChart,
  BarChart3,
  DollarSign,
  Coins,
  Landmark,
  CreditCard,
  PiggyBank,
  Shield,
  Zap,
  Sparkles,
};

function initials(name?: string) {
  return (name ?? "U")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function roleLabel(role?: string) {
  if (role === "admin") return "Admin";
  if (role === "member") return "Anggota";
  return "Pemilik";
}

function NavLink({
  item,
  isActive,
  collapsed,
  count,
  onNavigate,
}: {
  item: NavItem;
  isActive: boolean;
  collapsed: boolean;
  count?: number;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "group relative flex min-h-11 shrink-0 items-center gap-3 rounded-[14px] px-3 py-1 text-sm font-semibold transition-colors duration-150",
        collapsed && "justify-center px-0",
        isActive
          ? "text-on-primary [background:var(--gradient-primary)] [box-shadow:0_10px_24px_-12px_var(--primary-glow)]"
          : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
      )}
    >
      <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 md:truncate">{item.label}</span>
          {count ? (
            <span
              className={cn(
                "grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[10px] font-bold tabular-nums",
                isActive
                  ? "bg-black/20 text-on-primary"
                  : "bg-primary/12 text-[color:var(--primary-on-tint)]",
              )}
            >
              {count}
            </span>
          ) : null}
        </>
      )}
      {collapsed && (
        <div className="bg-bg-surface/95 text-text-primary pointer-events-none absolute left-full z-50 ml-3 translate-x-1 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap opacity-0 backdrop-blur-xl transition-all duration-150 [box-shadow:inset_0_0_0_1px_var(--glass-rim),var(--shadow-elevated)] group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100">
          {item.label}
        </div>
      )}
    </Link>
  );
}

/** The footer strip: what is left of today once committed bills are set aside. */
function SafeToSpend() {
  const safe = useSafeToSpend();
  const currency = useAppConfigStore((s) => s.config.currency);

  const note = !safe
    ? "Menghitung sisa bulan ini…"
    : safe.unpaidCount === 0
      ? `Tidak ada tagihan tertunda, ${safe.daysLeft} hari lagi bulan ini.`
      : `${formatCurrency(safe.committed, true, currency)} tagihan ${
          safe.nextDueInDays === null
            ? "menunggu dibayar"
            : safe.nextDueInDays === 0
              ? "jatuh tempo hari ini"
              : `jatuh tempo ${safe.nextDueInDays} hari lagi`
        }.`;

  return (
    <Link
      href="/bills"
      className="bg-surface-card mt-auto block shrink-0 rounded-[18px] px-3.5 py-3.5 transition-shadow [box-shadow:inset_0_0_0_1px_var(--glass-rim)] hover:[box-shadow:inset_0_0_0_1px_var(--border-strong)]"
    >
      <span className="text-text-muted block text-[11px] font-semibold">
        Aman dibelanjakan hari ini
      </span>
      <span className="text-primary mt-1 mb-1 block text-2xl font-semibold tracking-tight tabular-nums">
        {safe ? formatCurrency(safe.perDay, true, currency) : "-"}
      </span>
      <span className="text-text-muted block text-[10px] leading-[1.35] font-semibold">
        {note}
      </span>
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { collapsed, toggleCollapsed } = useSidebarStore();
  const { config } = useAppConfigStore();
  const { user, logout } = useAuthStore();
  const safe = useSafeToSpend();
  const LogoIcon = ICON_MAP[config.logoIcon] ?? TrendingUp;

  function isActive(href: string) {
    return isCurrentPath(pathname, href);
  }

  function signOut() {
    logout();
    router.push("/login");
  }

  return (
    <aside
      className={cn(
        "text-text-primary fixed top-0 left-0 z-50 hidden h-dvh flex-col gap-1.5 px-3.5 pt-[18px] pb-3.5 motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-in-out md:flex",
        "bg-surface-card [box-shadow:inset_-1px_0_0_var(--glass-rim),var(--shadow-card)]",
        collapsed ? "md:w-[76px]" : "md:w-[244px]",
      )}
    >
      <div className="flex shrink-0 items-center gap-2 pr-0.5 pb-3.5 pl-1">
        <Link
          href="/dashboard"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 md:min-h-0"
        >
          <span className="text-on-primary grid h-[38px] w-[38px] shrink-0 place-items-center overflow-hidden rounded-xl [background:var(--gradient-primary)] [box-shadow:inset_0_1px_0_rgba(255,255,255,0.38),0_8px_20px_-8px_var(--primary-glow)]">
            {config.logoType === "image" && config.logoImageUrl ? (
              <img
                src={config.logoImageUrl}
                alt={config.appName}
                className="h-full w-full object-cover"
              />
            ) : (
              <LogoIcon className="h-[22px] w-[22px]" />
            )}
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate text-[21px] leading-none font-bold tracking-[-0.02em]">
                {config.appName}
              </span>
              <span className="text-text-muted mt-1 block truncate text-[10px] font-semibold">
                {config.tagline || user?.name || "Keuangan pribadi"}
              </span>
            </span>
          )}
        </Link>
        <button
          onClick={toggleCollapsed}
          className="bg-text-primary/[0.06] text-text-primary hidden h-8 w-8 shrink-0 place-items-center rounded-[10px] [box-shadow:inset_0_0_0_1px_var(--border)] hover:bg-bg-elevated md:grid"
          aria-label={collapsed ? "Lebarkan menu" : "Sempitkan menu"}
        >
          {collapsed ? (
            <ChevronRight className="h-[18px] w-[18px]" />
          ) : (
            <ChevronLeft className="h-[18px] w-[18px]" />
          )}
        </button>
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden">
        {NAV_GROUPS.map((group, index) => (
          <div
            key={group.title}
            className={cn(
              "flex flex-col gap-0.5",
              index > 0 &&
                "before:bg-border relative mt-3.5 pt-2.5 before:absolute before:inset-x-3 before:top-0 before:h-px before:content-['']",
            )}
          >
            {group.items.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                isActive={isActive(item.href)}
                collapsed={collapsed}
                count={
                  item.badge === "bills" ? (safe?.unpaidCount ?? 0) : undefined
                }
              />
            ))}
          </div>
        ))}
        <div className="before:bg-border relative mt-3.5 pt-2.5 before:absolute before:inset-x-3 before:top-0 before:h-px before:content-['']">
          <NavLink
            item={SETTINGS}
            isActive={isActive("/settings")}
            collapsed={collapsed}
          />
        </div>
      </nav>

      {!collapsed && <SafeToSpend />}

      <button
        onClick={signOut}
        className={cn(
          "mt-1 flex w-full shrink-0 items-center gap-2.5 rounded-2xl p-2 text-left transition-colors hover:bg-bg-elevated",
          collapsed && "justify-center",
        )}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/12 text-[11px] font-bold text-[color:var(--primary-on-tint)]">
          {initials(user?.name)}
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold">
                {user?.name ?? "Pengguna"}
              </span>
              <span className="text-text-muted block truncate text-[10px]">
                {roleLabel(user?.role)} · {user?.email ?? "user@email.com"}
              </span>
            </span>
            <LogOut className="text-text-muted h-4 w-4 shrink-0" />
          </>
        )}
      </button>
    </aside>
  );
}

const mobileTab =
  "flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-md px-0.5 py-1 text-center text-[0.6875rem] leading-tight";
const mobileTabActive =
  "bg-primary/12 font-bold text-[color:var(--primary-on-tint)]";
const mobileTabInactive =
  "text-text-secondary font-semibold hover:bg-bg-elevated";

function MobileTab({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  const active = isCurrentPath(pathname, item.href);

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(mobileTab, active ? mobileTabActive : mobileTabInactive)}
    >
      <Icon aria-hidden="true" size={20} strokeWidth={active ? 2.5 : 1.8} />
      <span>{item.label}</span>
    </Link>
  );
}

export function MobileNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const safe = useSafeToSpend();
  const dialog = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLElement>(null);
  const pressedBackdrop = useRef(false);
  const [open, setOpen] = useState(false);
  const dialogId = useId();
  const titleId = useId();
  const moreActive = !PRIMARY_ITEMS.some((item) =>
    isCurrentPath(pathname, item.href),
  );

  function close() {
    dialog.current?.close();
  }

  useEffect(() => {
    close();
  }, [pathname]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    function closeOnDesktop() {
      if (desktop.matches) close();
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <div className="relative z-40 shrink-0 md:hidden">
      <nav
        aria-label="Navigasi utama"
        className="bg-bg-surface border-border grid grid-cols-5 items-center gap-1 border-t pt-1.5 pr-[max(0.5rem,env(safe-area-inset-right))] pb-[max(0.375rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))]"
      >
        <MobileTab item={dashboard} pathname={pathname} />
        <MobileTab item={wallets} pathname={pathname} />
        <Link
          href="/transactions?new=1"
          replace={pathname === transactions.href}
          aria-label="Tambah transaksi"
          className="bg-primary text-on-primary hover:bg-primary-hover mx-auto grid h-12 w-12 place-items-center self-center rounded-md"
        >
          <Plus aria-hidden="true" size={25} />
        </Link>
        <MobileTab item={transactions} pathname={pathname} />
        <button
          type="button"
          aria-controls={dialogId}
          aria-expanded={open}
          aria-haspopup="dialog"
          className={cn(
            mobileTab,
            moreActive || open ? mobileTabActive : mobileTabInactive,
          )}
          onClick={() => {
            dialog.current?.showModal();
            menu.current?.scrollTo(0, 0);
            setOpen(true);
          }}
        >
          <Menu
            aria-hidden="true"
            size={20}
            strokeWidth={moreActive ? 2.5 : 1.8}
          />
          <span>Lainnya</span>
        </button>
      </nav>

      <dialog
        ref={dialog}
        id={dialogId}
        aria-labelledby={titleId}
        closedby="any"
        className={cn(
          styles.sheet,
          "bg-bg-surface text-text-primary border-border shadow-modal fixed inset-x-0 top-auto bottom-0 m-0 max-h-[min(82dvh,44rem)] w-full max-w-none flex-col overflow-hidden overscroll-contain rounded-t-2xl border-t open:flex",
        )}
        onClose={() => setOpen(false)}
        onPointerDown={(event) => {
          const sheet = event.currentTarget;
          pressedBackdrop.current =
            !("closedBy" in sheet) &&
            event.clientY < sheet.getBoundingClientRect().top;
        }}
        onPointerUp={(event) => {
          if (
            pressedBackdrop.current &&
            event.clientY < event.currentTarget.getBoundingClientRect().top
          ) {
            close();
          }
          pressedBackdrop.current = false;
        }}
      >
        <div className="border-border flex shrink-0 items-center gap-3 border-b px-4 pt-4 pb-3">
          <span
            aria-hidden="true"
            className="bg-primary/12 grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-bold text-[color:var(--primary-on-tint)]"
          >
            {initials(user?.name)}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base leading-tight font-bold">
              Lainnya
            </h2>
            {user && (
              <p className="text-text-secondary mt-0.5 truncate text-xs">
                {user.name} · {roleLabel(user.role)}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Tutup menu"
            className="text-text-secondary bg-bg-elevated hover:text-text-primary grid h-11 w-11 shrink-0 place-items-center rounded-md"
            onClick={close}
          >
            <X aria-hidden="true" size={19} />
          </button>
        </div>

        <nav
          ref={menu}
          aria-label="Menu lainnya"
          className="min-h-0 overflow-y-auto overscroll-contain px-4 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="border-border border-b py-2">
              <h3 className="text-text-muted px-3 pt-1 pb-1 text-xs font-bold">
                {group.title}
              </h3>
              {group.items
                .filter((item) => !PRIMARY_HREFS.has(item.href))
                .map((item) => (
                  <NavLink
                    key={item.href}
                    item={item}
                    isActive={isCurrentPath(pathname, item.href)}
                    collapsed={false}
                    count={
                      item.badge === "bills" ? safe?.unpaidCount : undefined
                    }
                    onNavigate={close}
                  />
                ))}
            </div>
          ))}
          <div className="py-2">
            <h3 className="text-text-muted px-3 pt-1 pb-1 text-xs font-bold">
              Akun
            </h3>
            <NavLink
              item={SETTINGS}
              isActive={isCurrentPath(pathname, SETTINGS.href)}
              collapsed={false}
              onNavigate={close}
            />
            <button
              type="button"
              className="text-danger hover:bg-bg-elevated flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm font-semibold"
              onClick={() => {
                close();
                logout();
                router.push("/login");
              }}
            >
              <LogOut aria-hidden="true" size={18} />
              Keluar
            </button>
          </div>
        </nav>
      </dialog>
    </div>
  );
}
