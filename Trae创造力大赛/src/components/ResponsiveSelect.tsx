import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
}

interface ResponsiveSelectProps {
  id?: string;
  label: string;
  ariaLabel?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
}

const MOBILE_QUERY = "(max-width: 767px)";

function useMobilePicker(): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(MOBILE_QUERY).matches
  );

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia(MOBILE_QUERY);
    const update = () => setIsMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return isMobile;
}

export function ResponsiveSelect({
  id,
  label,
  ariaLabel,
  value,
  options,
  onChange,
  className,
  disabled = false,
}: ResponsiveSelectProps) {
  const isMobile = useMobilePicker();
  const [isOpen, setIsOpen] = useState(false);
  const [draftValue, setDraftValue] = useState(value);
  const titleId = useId();
  const sheetId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const selectedLabel = options.find((option) => option.value === value)?.label ?? "请选择";
  const controlClassName = ["responsive-select-control", className].filter(Boolean).join(" ");

  useEffect(() => {
    if (!isMobile) setIsOpen(false);
  }, [isMobile]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => {
      const selectedOption = sheetRef.current?.querySelector<HTMLButtonElement>(
        '[aria-checked="true"]'
      );
      const firstButton = sheetRef.current?.querySelector<HTMLButtonElement>("button");
      (selectedOption ?? firstButton)?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const buttons = Array.from(
        sheetRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []
      );
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown, true);
      document.body.style.overflow = previousOverflow;
      triggerRef.current?.focus();
    };
  }, [isOpen]);

  const openPicker = () => {
    setDraftValue(value);
    setIsOpen(true);
  };

  const confirmSelection = () => {
    if (draftValue !== value) onChange(draftValue);
    setIsOpen(false);
  };

  if (!isMobile) {
    return (
      <select
        id={id}
        className={controlClassName}
        aria-label={ariaLabel ?? label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={`${controlClassName} select-trigger`}
        aria-label={ariaLabel ?? label}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={sheetId}
        disabled={disabled}
        onClick={openPicker}
      >
        <span className="select-trigger-value">{selectedLabel}</span>
        <ChevronDown size={20} aria-hidden="true" />
      </button>

      {isOpen && createPortal(
        <>
          <div className="mobile-select-scrim" aria-hidden="true" onClick={() => setIsOpen(false)} />
          <section
            ref={sheetRef}
            id={sheetId}
            className="mobile-select-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <div className="mobile-select-handle" aria-hidden="true" />
            <header className="mobile-select-head">
              <h2 id={titleId}>{label}</h2>
              <button
                type="button"
                className="icon-button od-touch"
                aria-label={`关闭${label}`}
                onClick={() => setIsOpen(false)}
              >
                <X size={20} />
              </button>
            </header>

            <div className="mobile-select-options" role="radiogroup" aria-label={label}>
              {options.map((option) => {
                const selected = option.value === draftValue;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`mobile-select-option ${selected ? "is-selected" : ""}`}
                    onClick={() => setDraftValue(option.value)}
                  >
                    <span>{option.label}</span>
                    {selected && <Check size={20} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            <footer className="mobile-select-actions">
              <button type="button" className="button button-secondary" onClick={() => setIsOpen(false)}>
                取消
              </button>
              <button type="button" className="button button-primary" onClick={confirmSelection}>
                确认
              </button>
            </footer>
          </section>
        </>,
        document.body
      )}
    </>
  );
}
