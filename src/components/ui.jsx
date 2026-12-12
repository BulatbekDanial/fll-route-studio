/**
 * Небольшие общие элементы интерфейса боковой панели.
 */
import { useEffect, useRef, useState } from 'react';

export const inputCls =
  'w-full rounded-md border border-line bg-ink px-2.5 py-1.5 text-sm text-white ' +
  'placeholder:text-mute/60 hover:border-mute/50 focus:border-azure focus:outline-none';

/** Блок панели с заголовком и необязательными действиями справа. */
export function Section({ title, actions, children }) {
  return (
    <section className="border-b border-line px-4 py-4 last:border-b-0">
      {(title || actions) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold text-white">{title}</h2>}
          {actions && <div className="flex items-center gap-1">{actions}</div>}
        </div>
      )}
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/**
 * Подпись + поле ввода + подсказка.
 * as="div" — когда внутри кнопка: клик по подписи-label нажал бы её.
 */
export function Field({ label, hint, children, className = '', as: Tag = 'label' }) {
  return (
    <Tag className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-mute">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs leading-snug text-mute/80">{hint}</span>}
    </Tag>
  );
}

/**
 * Числовое поле. Пока поле в фокусе, хранит черновик строкой — можно стереть
 * значение или ввести «-» без того, чтобы число сразу откатилось.
 */
export function NumberInput({ value, onChange, min, max, step = 1, suffix, ...rest }) {
  const [draft, setDraft] = useState(String(value ?? ''));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(String(value ?? ''));
  }, [value]);

  const clamp = (v) => {
    let r = v;
    if (min != null) r = Math.max(min, r);
    if (max != null) r = Math.min(max, r);
    return r;
  };

  const commit = (text) => {
    const n = Number(String(text).replace(',', '.'));
    if (text.trim() !== '' && Number.isFinite(n)) onChange(clamp(n));
  };

  return (
    <div className="relative">
      <input
        type="text"
        inputMode="decimal"
        className={`${inputCls} tabular-nums ${suffix ? 'pr-10' : ''}`}
        value={draft}
        onFocus={() => {
          focused.current = true;
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          commit(e.target.value);
        }}
        onBlur={() => {
          focused.current = false;
          setDraft(String(value ?? ''));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const next = clamp(Number(value || 0) + (e.key === 'ArrowUp' ? step : -step));
            onChange(next);
            setDraft(String(next));
          }
        }}
        {...rest}
      />
      {suffix && (
        <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-mute">
          {suffix}
        </span>
      )}
    </div>
  );
}

/** Выпадающий список. options: строки или { value, label }. */
export function Select({ value, onChange, options, ...rest }) {
  return (
    <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      {options.map((o) => {
        const opt = typeof o === 'string' ? { value: o, label: o } : o;
        return (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        );
      })}
    </select>
  );
}

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 accent-azure"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="text-white">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-snug text-mute">{hint}</span>}
      </span>
    </label>
  );
}

const BUTTON_VARIANTS = {
  primary: 'bg-azure text-ink hover:bg-azure/85 font-semibold',
  ghost: 'border border-line text-white hover:border-mute/60 hover:bg-raised',
  danger: 'border border-line text-white hover:border-magenta hover:text-magenta',
  icon: 'text-mute hover:bg-raised hover:text-white',
};

export function Button({ variant = 'ghost', icon: Icon, children, className = '', ...rest }) {
  const size = variant === 'icon' ? 'h-8 w-8 justify-center' : 'px-3 py-1.5';
  return (
    <button
      type="button"
      className={`inline-flex items-center gap-1.5 rounded-md text-sm transition-colors disabled:pointer-events-none disabled:opacity-40 ${size} ${BUTTON_VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {Icon && <Icon size={16} strokeWidth={2} aria-hidden />}
      {children}
    </button>
  );
}

/** Кнопка выбора файла. После выбора поле сбрасывается, чтобы тот же файл можно было выбрать снова. */
export function FileButton({ accept, onFile, children, icon, variant = 'ghost', className = '', ...rest }) {
  const input = useRef(null);
  return (
    <>
      <Button variant={variant} icon={icon} className={className} onClick={() => input.current?.click()} {...rest}>
        {children}
      </Button>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = '';
        }}
      />
    </>
  );
}

/** Переключатель из нескольких вариантов. options: [{ id, label, icon }] */
export function Segmented({ value, onChange, options, className = '', stretch = false }) {
  return (
    <div className={`${stretch ? 'flex' : 'inline-flex'} rounded-md border border-line bg-ink p-0.5 ${className}`} role="radiogroup">
      {options.map(({ id, label, icon: Icon }) => {
        const active = id === value;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(id)}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-sm transition-colors ${stretch ? 'flex-1 justify-center' : ''} ${
              active ? 'bg-raised text-white' : 'text-mute hover:text-white'
            }`}
          >
            {Icon && <Icon size={15} aria-hidden />}
            {label}
          </button>
        );
      })}
    </div>
  );
}
