export function Card({ className = '', children, ...props }) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white shadow-card dark:border-slate-800 dark:bg-slate-900 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className = '', children }) {
  return <div className={`flex items-start justify-between gap-4 p-5 pb-0 ${className}`}>{children}</div>;
}

export function CardTitle({ className = '', children }) {
  return <h3 className={`text-sm font-semibold text-slate-900 dark:text-slate-100 ${className}`}>{children}</h3>;
}

export function CardDescription({ className = '', children }) {
  return <p className={`mt-0.5 text-xs text-slate-500 dark:text-slate-400 ${className}`}>{children}</p>;
}

export function CardContent({ className = '', children }) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}
