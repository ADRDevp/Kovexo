import type { JSX } from 'react';

interface KovexoLogoProps {
  className?: string;
}

export function KovexoLogo({ className = '' }: KovexoLogoProps): JSX.Element {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="8" fill="#121622" stroke="#5b5cf6" strokeWidth="1.5" />
        <path
          d="M10 8V24M10 16L21 8M14 13L22 24"
          stroke="#22d3ee"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span translate="no" className="text-lg font-bold tracking-tight text-white">
        Kov<span className="text-kovexo-cyan">exo</span>
      </span>
    </div>
  );
}
