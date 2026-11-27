import { useEffect, useRef, useState } from "react";
import { angleInputValue, parseAngleExpression } from "@/utils/angle";
import { cn } from "@/utils/cn";

export interface AngleInputProps {
  value: number;
  onChange: (value: number) => void;
  id?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

/**
 * Radian input that accepts decimals and symbolic expressions (`pi/2`,
 * `3pi/4`, `pi/4 + 0.1`). Commits on blur or Enter.
 */
export function AngleInput({
  value,
  onChange,
  id,
  disabled,
  className,
  ariaLabel = "Angle in radians",
}: AngleInputProps) {
  const [draft, setDraft] = useState(() => angleInputValue(value));
  const [invalid, setInvalid] = useState(false);
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) {
      setDraft(angleInputValue(value));
      setInvalid(false);
    }
  }, [value]);

  const commit = () => {
    const parsed = parseAngleExpression(draft);
    if (parsed === null) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setDraft(angleInputValue(parsed));
    onChange(parsed);
  };

  return (
    <div className={cn("relative", className)}>
      <input
        id={id}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setInvalid(false);
        }}
        onFocus={() => {
          focused.current = true;
        }}
        onBlur={() => {
          focused.current = false;
          commit();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
            (event.target as HTMLInputElement).blur();
          }
          if (event.key === "Escape") {
            setDraft(angleInputValue(value));
            setInvalid(false);
            (event.target as HTMLInputElement).blur();
          }
        }}
        className={cn(
          "field pr-9",
          invalid && "border-danger/70 focus:border-danger",
        )}
        spellCheck={false}
      />
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 font-mono text-3xs uppercase text-faint">
        rad
      </span>
      {invalid ? (
        <p className="mt-1 text-2xs text-danger">
          Use radians, e.g. <span className="font-mono">pi/2</span> or{" "}
          <span className="font-mono">0.7854</span>.
        </p>
      ) : null}
    </div>
  );
}
