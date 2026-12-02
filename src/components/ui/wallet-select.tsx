"use client";

import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, CornerDownRight } from "lucide-react";
import { useId, useMemo } from "react";
import { normalizeWalletTree } from "~/lib/wallets";
import type { Wallet } from "~/lib/types";
import { useFinanceStore } from "~/store/useFinanceStore";

const EMPTY_WALLETS: Wallet[] = [];

export function WalletPicker({
  value,
  onChange,
  wallets,
  id,
  placeholder = "Pilih dompet",
  required = false,
  emptyLabel,
  excludeId,
  currency,
  allowedIds,
}: {
  value: string;
  onChange: (value: string) => void;
  wallets?: Wallet[];
  id?: string;
  placeholder?: string;
  required?: boolean;
  emptyLabel?: string;
  excludeId?: string;
  currency?: string;
  allowedIds?: ReadonlySet<string>;
}) {
  const storedWallets = useFinanceStore((state) =>
    wallets ? undefined : state.wallets,
  );
  const sourceWallets = wallets ?? storedWallets ?? EMPTY_WALLETS;
  const tree = useMemo(
    () => normalizeWalletTree(sourceWallets),
    [sourceWallets],
  );
  const groups = useMemo(() => tree.map((root) => {
    const rows: { wallet: Wallet; ancestors: string[] }[] = [];
    function visit(wallet: Wallet, ancestors: string[]) {
      if (
        wallet.id !== excludeId &&
        (!currency || wallet.currency === currency) &&
        (!allowedIds || allowedIds.has(wallet.id))
      ) {
        rows.push({ wallet, ancestors });
      }
      wallet.children?.forEach((child) => visit(child, [...ancestors, wallet.name]));
    }
    visit(root, []);
    return { root, rows };
  }).filter(({ rows }) => rows.length > 0), [tree, excludeId, currency, allowedIds]);

  const options = groups.map(({ root, rows }) => (
    <Select.Group key={root.id}>
      {rows[0]?.wallet.id !== root.id && (
        <Select.Label className="text-text-secondary px-3 pt-2 pb-1 text-xs font-semibold">
          {root.name}
        </Select.Label>
      )}
      {rows.map(({ wallet, ancestors }) => {
        const depth = ancestors.length;
        return (
          <Select.Item
            key={wallet.id}
            value={wallet.id}
            textValue={wallet.name}
            style={{ paddingLeft: 12 + depth * 20 }}
            className="data-[highlighted]:bg-bg-elevated relative flex min-h-10 min-w-0 cursor-pointer items-center gap-2 rounded-md py-2 pr-8 text-sm outline-none"
          >
            {depth > 0 && (
              <CornerDownRight
                aria-hidden
                className="text-text-muted h-3.5 w-3.5 shrink-0"
              />
            )}
            <Select.ItemText>
              <span className="block min-w-0 truncate">
                {ancestors.length > 0 && (
                  <span className="text-text-muted mr-1.5 text-xs font-normal">
                    {ancestors.join(" › ")} ›{" "}
                  </span>
                )}
                <span className="font-medium">{wallet.name}</span>
              </span>
            </Select.ItemText>
            <Select.ItemIndicator className="absolute right-2">
              <Check className="text-primary h-4 w-4" />
            </Select.ItemIndicator>
          </Select.Item>
        );
      })}
    </Select.Group>
  ));
  const selected = groups.flatMap(({ rows }) => rows).find(({ wallet }) => wallet.id === value)?.wallet;
  return (
    <Select.Root
      value={selected ? value : emptyLabel ? "__empty__" : ""}
      onValueChange={(next) => onChange(next === "__empty__" ? "" : next)}
      required={required}
    >
      <Select.Trigger
        id={id}
        className="bg-bg-surface border-border text-text-primary focus-visible:ring-primary flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none max-sm:h-11"
      >
        <Select.Value placeholder={placeholder}>
          {selected?.name ?? (emptyLabel || placeholder)}
        </Select.Value>
        <Select.Icon>
          <ChevronDown className="text-text-secondary h-4 w-4 shrink-0" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={4}
          className="bg-bg-surface border-border text-text-primary pointer-events-auto z-[110] max-h-[var(--radix-select-content-available-height)] w-[var(--radix-select-trigger-width)] min-w-56 overflow-hidden rounded-md border shadow-md"
        >
          <Select.Viewport className="max-h-72 overflow-y-auto p-1">
            {emptyLabel && (
              <Select.Item
                value="__empty__"
                className="data-[highlighted]:bg-bg-elevated text-text-secondary rounded-md px-3 py-2 text-sm outline-none"
              >
                <Select.ItemText>{emptyLabel}</Select.ItemText>
              </Select.Item>
            )}
            {options}
            {!groups.length && (
              <p className="text-text-secondary px-3 py-2 text-sm">
                Belum ada dompet yang tersedia. Tambahkan melalui menu Dompet.
              </p>
            )}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

export function WalletSelect({
  value,
  onChange,
  label = "Dompet",
  excludeId,
  required = true,
  allowedIds,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  excludeId?: string;
  required?: boolean;
  allowedIds?: ReadonlySet<string>;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-text-secondary text-sm font-medium">
        {label}
      </label>
      <WalletPicker
        id={id}
        value={value}
        onChange={onChange}
        excludeId={excludeId}
        currency="IDR"
        required={required}
        allowedIds={allowedIds}
      />
    </div>
  );
}
