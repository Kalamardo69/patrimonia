import { cn } from '@/lib/utils';

/** Logo de Patrimonia: diamante + flecha de crecimiento */
export function Logo({ size = 34, withText = true }: { size?: number; withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className="relative grid place-items-center rounded-xl"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(135deg, #34d399 0%, #0ea5a4 100%)',
          boxShadow: '0 4px 16px rgba(52, 211, 153, 0.35)',
        }}
      >
        <svg
          width={size * 0.58}
          height={size * 0.58}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#05261a"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 17l6-6 4 4 8-8" />
          <path d="M15 7h6v6" />
        </svg>
      </span>
      {withText && (
        <span className={cn('font-semibold tracking-tight text-ink')} style={{ fontSize: size * 0.5 }}>
          Patrimonia
        </span>
      )}
    </span>
  );
}
