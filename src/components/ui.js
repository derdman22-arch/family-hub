import { Link } from 'react-router-dom';

// The app's shared building blocks, so every page has the same header, cards,
// buttons and empty/loading/error states. Sizes follow Apple's 44pt minimum
// tap target for anything a thumb presses.

// ── Page header ──────────────────────────────────────────────────────────────

export function PageHeader({ eyebrow, title, subtitle, action }) {
  return (
    <header className="flex items-end justify-between gap-3 mb-4 px-1">
      <div className="min-w-0">
        {eyebrow && <div className="text-sm text-gray-400">{eyebrow}</div>}
        <h1 className="text-2xl font-bold text-white leading-tight">{title}</h1>
        {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}

// ── Sections and cards ───────────────────────────────────────────────────────

export function Section({ id, title, icon, action, children, className = 'mb-7' }) {
  return (
    <section id={id} className={`scroll-mt-32 ${className}`}>
      {title && (
        <div className="flex items-center justify-between min-h-[2.25rem] mb-1.5 px-1">
          <h2 className="text-sm font-semibold text-gray-300">
            {icon && <span className="mr-1.5" aria-hidden="true">{icon}</span>}{title}
          </h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export const Panel = ({ className = '', children }) => (
  <div className={`bg-gray-900 border border-gray-800 rounded-2xl ${className}`}>{children}</div>
);

// A small text link in a section header, padded out to a comfortable tap size
export function SectionLink({ to, children }) {
  return (
    <Link to={to} className="-my-2 -mr-2 px-2 py-2.5 text-xs font-medium text-blue-400 active:text-blue-300">
      {children}
    </Link>
  );
}

// ── Buttons ──────────────────────────────────────────────────────────────────

const BUTTON_VARIANTS = {
  primary: 'bg-blue-600 text-white hover:bg-blue-500 active:bg-blue-700',
  secondary: 'bg-gray-800 text-gray-100 border border-gray-700 hover:bg-gray-700 active:bg-gray-700',
  ghost: 'text-gray-300 hover:bg-gray-800 active:bg-gray-800',
  danger: 'text-red-400 hover:bg-red-950 active:bg-red-950',
};
const BUTTON_SIZES = {
  md: 'min-h-[44px] px-4 text-sm',
  sm: 'min-h-[36px] px-3 text-sm',
};

export function buttonClass(variant = 'primary', size = 'md') {
  return `inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]}`;
}

export function Button({ variant, size, className = '', type = 'button', ...props }) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...props} />;
}

// The same look for the text inputs at the top of To-dos and Grocery
export const inputClass = 'flex-1 min-w-0 bg-gray-900 border border-gray-700 text-white rounded-xl px-4 py-3 placeholder-gray-500 focus:outline-none focus:border-blue-500';

// ── States ───────────────────────────────────────────────────────────────────

export function EmptyState({ icon, title, children }) {
  return (
    <div className="text-center py-10 px-6">
      {icon && <div className="text-4xl mb-2" aria-hidden="true">{icon}</div>}
      <p className="text-gray-200 font-medium">{title}</p>
      {children && <p className="text-sm text-gray-500 mt-1">{children}</p>}
    </div>
  );
}

export function ErrorNote({ children, onRetry, className = 'mb-4' }) {
  if (!children) return null;
  return (
    <div role="alert" className={`flex items-center gap-3 rounded-xl bg-red-950/40 border border-red-900/60 px-4 py-2.5 text-sm text-red-300 ${className}`}>
      <span className="flex-1 min-w-0">{children}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="shrink-0 -my-1 px-2 py-1.5 rounded-lg font-medium text-red-200 active:bg-red-900/50">
          Try again
        </button>
      )}
    </div>
  );
}

export function SkeletonRows({ rows = 3, height = 'h-14' }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <div key={i} className={`${height} bg-gray-900 rounded-xl animate-pulse`} />)}
    </div>
  );
}

// ── Round check button (to-dos) ──────────────────────────────────────────────
// The visible circle is 24px; the button around it is 44px so it's easy to hit.

export function CheckCircle({ done = false, onClick, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={done}
      className="group -m-2.5 p-2.5 shrink-0"
    >
      <span className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
        done ? 'bg-green-600 border-green-600 text-white' : 'border-gray-600 group-hover:border-green-500 group-active:bg-green-600/40'
      }`}>
        {done && <svg viewBox="0 0 20 20" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="3"><path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" /></svg>}
      </span>
    </button>
  );
}
