export function Badge({ className = '', style, children }) {
  return (
    <span
      style={style}
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${className}`}
    >
      {children}
    </span>
  );
}
