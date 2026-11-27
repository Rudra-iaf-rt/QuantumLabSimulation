import { Minus, Plus } from "lucide-react";
import { forwardRef, useId } from "react";
import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { cn } from "@/utils/cn";

export interface FieldProps {
  label?: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
  action,
}: FieldProps) {
  return (
    <div className={cn("min-w-0", className)}>
      {label || action ? (
        <div className="mb-1 flex items-center justify-between gap-2">
          {label ? (
            <label htmlFor={htmlFor} className="label mb-0">
              {label}
            </label>
          ) : (
            <span />
          )}
          {action}
        </div>
      ) : null}
      {children}
      {error ? (
        <p className="mt-1 text-2xs text-danger">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-2xs leading-4 text-faint">{hint}</p>
      ) : null}
    </div>
  );
}

export const TextInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function TextInput({ className, ...props }, ref) {
  return <input ref={ref} className={cn("field", className)} {...props} />;
});

export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, children, ...props }, ref) {
  return (
    <select ref={ref} className={cn("field-select", className)} {...props}>
      {children}
    </select>
  );
});

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  id?: string;
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
  id,
}: ToggleProps) {
  const generated = useId();
  const toggleId = id ?? generated;
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <label
          htmlFor={toggleId}
          className="block cursor-pointer text-xs text-ink"
        >
          {label}
        </label>
        {description ? (
          <p className="mt-0.5 text-2xs leading-4 text-faint">{description}</p>
        ) : null}
      </div>
      <button
        id={toggleId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-4 w-8 shrink-0 border transition-colors",
          checked
            ? "border-accent/60 bg-accent/25"
            : "border-line-strong bg-canvas",
          disabled && "cursor-not-allowed opacity-40",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 size-2.5 transition-all",
            checked
              ? "left-[18px] bg-accent shadow-[0_0_8px_rgb(var(--c-accent)/0.8)]"
              : "left-0.5 bg-faint",
          )}
        />
      </button>
    </div>
  );
}

export interface NumberStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  ariaLabel: string;
  id?: string;
  className?: string;
}

export function NumberStepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  disabled,
  ariaLabel,
  id,
  className,
}: NumberStepperProps) {
  const clamp = (next: number) => {
    let result = next;
    if (min !== undefined) result = Math.max(min, result);
    if (max !== undefined) result = Math.min(max, result);
    return result;
  };
  return (
    <div
      className={cn(
        "flex h-8 items-stretch border border-line bg-canvas/70",
        disabled && "opacity-50",
        className,
      )}
    >
      <button
        type="button"
        aria-label={`Decrease ${ariaLabel}`}
        disabled={disabled || (min !== undefined && value <= min)}
        onClick={() => onChange(clamp(value - step))}
        className="flex w-7 items-center justify-center text-faint transition-colors hover:bg-raised hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
      >
        <Minus className="size-3" />
      </button>
      <input
        id={id}
        aria-label={ariaLabel}
        type="number"
        value={Number.isFinite(value) ? value : ""}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onChange(clamp(next));
        }}
        className="w-full min-w-0 border-x border-line bg-transparent px-1 text-center font-mono text-xs text-ink focus:outline-none"
      />
      <button
        type="button"
        aria-label={`Increase ${ariaLabel}`}
        disabled={disabled || (max !== undefined && value >= max)}
        onClick={() => onChange(clamp(value + step))}
        className="flex w-7 items-center justify-center text-faint transition-colors hover:bg-raised hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
      >
        <Plus className="size-3" />
      </button>
    </div>
  );
}
