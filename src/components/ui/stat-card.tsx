import { type ReactNode } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "~/lib/utils";

interface StatCardProps {
  title: string;
  value: string | ReactNode;
  subtitle?: string;
  icon: ReactNode;
  /** Hex or CSS color string — defaults to gold */
  iconColor?: string;
  trend?: {
    value: number;
    label: string;
  };
  className?: string;
}

function StatCard({
  title,
  value,
  subtitle,
  icon,
  iconColor,
  trend,
  className,
}: StatCardProps) {
  const isPositive = trend ? trend.value >= 0 : false;

  return (
    <div
      className={cn(
        "bg-surface-card",
        "[padding:var(--card-pad-y)_var(--card-pad-x)_var(--card-pad-x)] max-sm:p-3",
        "shadow-card rounded-xl [box-shadow:inset_0_0_0_1px_var(--glass-rim),var(--shadow-card)] hover:shadow-elevated transition-all duration-200 flex flex-col justify-between gap-3",
        className,
      )}
    >
      {/* Main row */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 sm:flex sm:justify-between sm:gap-3">
        {/* Text */}
        <div className="contents min-w-0 flex-col gap-1 sm:flex">
          <span className="text-text-muted col-start-1 row-start-1 text-[11px] font-semibold tracking-wider uppercase [overflow-wrap:anywhere] max-sm:self-center">
            {title}
          </span>
          <span className="text-text-primary col-span-2 row-start-2 text-base font-bold tracking-tight tabular-nums [overflow-wrap:anywhere] sm:text-2xl">
            {value}
          </span>
          {subtitle && (
            <span className="text-text-muted col-span-2 row-start-3 mt-0.5 text-xs font-normal [overflow-wrap:anywhere]">{subtitle}</span>
          )}
        </div>

        {/* Icon tile: same hue-wash + mixed-ink treatment as every other icon
            in the app, so a red wallet icon still reads as a red wallet. */}
        <span
          className={cn("icon-tile col-start-2 row-start-1", !iconColor && "text-primary")}
          style={
            iconColor
              ? ({ "--tile-hue": iconColor } as React.CSSProperties)
              : undefined
          }
          aria-hidden
        >
          <span className="flex items-center justify-center [&>svg]:h-[18px] [&>svg]:w-[18px]">
            {icon}
          </span>
        </span>
      </div>

      {/* Trend row */}
      {trend && (
        <div className="border-border-subtle flex items-center gap-2 border-t pt-2.5">
          <div
            className={cn(
              "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-semibold tabular-nums leading-none",
              isPositive
                ? "bg-success/10 text-success"
                : "bg-danger/10 text-danger"
            )}
          >
            {isPositive ? (
              <TrendingUp className="h-3 w-3 shrink-0" />
            ) : (
              <TrendingDown className="h-3 w-3 shrink-0" />
            )}
            <span>
              {isPositive ? "+" : ""}
              {trend.value}%
            </span>
          </div>
          <span className="text-text-muted text-xs">{trend.label}</span>
        </div>
      )}
    </div>
  );
}

export { StatCard };
