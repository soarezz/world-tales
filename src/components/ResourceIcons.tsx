import type { ResourceId } from '../game/types';

/**
 * Ícones SVG autorais 1:1 com a silhueta e cor dos recursos 3D da Ilha Bruma.
 */
export function ResourceIcon({
  id,
  className = 'w-7 h-7',
}: {
  id: ResourceId;
  className?: string;
}) {
  switch (id) {
    case 'madeira':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <g stroke="#3f2818" strokeWidth="2" strokeLinejoin="round">
            <rect x="4" y="15" width="22" height="8" rx="4" fill="#9c6639" />
            <circle cx="24" cy="19" r="4" fill="#e2bd89" />
            <rect x="7" y="9" width="20" height="8" rx="4" fill="#b37846" />
            <circle cx="25" cy="13" r="4" fill="#ebd0a2" />
            <circle cx="25" cy="13" r="1.4" fill="none" stroke="#9c6639" strokeWidth="1.2" />
          </g>
        </svg>
      );
    case 'pedra':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <g stroke="#384047" strokeWidth="2" strokeLinejoin="round">
            <path d="M5 23 L8 13 L17 9 L26 14 L27 23 Z" fill="#9aa7b2" />
            <path d="M8 13 L17 9 L21 17 L11 19 Z" fill="#cbd5dc" />
            <path d="M11 19 L21 17 L27 23 L5 23 Z" fill="#7d8a96" />
          </g>
        </svg>
      );
    case 'fruta_brilha':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <g stroke="#502a14" strokeWidth="1.8" strokeLinejoin="round">
            <path d="M16 10 C15 6 19 4 22 6 C21 9 18 11 16 10 Z" fill="#46a35a" />
            <path d="M16 10 C14 7 10 6 8 8 C10 11 13 12 16 10 Z" fill="#58b96a" />
            <circle cx="16" cy="18.5" r="8.5" fill="#ff8a3d" />
            <circle cx="13.2" cy="15.4" r="2.2" fill="#ffd6a1" stroke="none" />
          </g>
        </svg>
      );
    case 'flor_solar':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <g stroke="#5f3f13" strokeWidth="1.8" strokeLinejoin="round">
            <path d="M16 17 L16 28" stroke="#428e42" strokeWidth="3" strokeLinecap="round" />
            <circle cx="16" cy="8.5" r="4" fill="#ffd24c" />
            <circle cx="22.5" cy="13.5" r="4" fill="#ffd24c" />
            <circle cx="20" cy="21" r="4" fill="#f7b932" />
            <circle cx="12" cy="21" r="4" fill="#f7b932" />
            <circle cx="9.5" cy="13.5" r="4" fill="#ffd24c" />
            <circle cx="16" cy="15.2" r="4.2" fill="#fff4c4" />
          </g>
        </svg>
      );
    case 'cristal_bruma':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <g stroke="#1b4d5c" strokeWidth="1.9" strokeLinejoin="round">
            <polygon points="16,3 23,12 20,27 12,27 9,12" fill="#46dbd4" />
            <polygon points="16,3 23,12 16,14 12,27 9,12" fill="#8df5ef" />
            <polygon points="16,14 23,12 20,27 16,27" fill="#2ab0be" />
            <polygon points="7,17 11,15 12,26 6,25" fill="#5ce8e0" />
            <polygon points="25,18 21,16 20,26 26,25" fill="#2da5b8" />
          </g>
        </svg>
      );
  }
}

/**
 * Lockup tipográfico SVG exclusivo para a tela inicial de Ilha Bruma.
 */
export function IlhaBrumaLogo({ className = 'w-full max-w-[460px]' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 500 150"
      className={className}
      role="img"
      aria-label="World Tales"
    >
      <defs>
        <filter id="logoShadow" x="-10%" y="-15%" width="120%" height="140%">
          <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#1c2f3b" floodOpacity="0.45" />
        </filter>
      </defs>
      {/* Emblema solar / arco antigo */}
      <g transform="translate(250 34)" filter="url(#logoShadow)">
        <circle cx="0" cy="0" r="18" fill="#ffe082" stroke="#5b3e22" strokeWidth="3" />
        <path
          d="M-36 10 Q-18 2 0 10 Q18 2 36 10"
          fill="none"
          stroke="#fbf4e4"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <polygon points="0,-11 6,0 0,11 -6,0" fill="#46dbd4" stroke="#1b4d5c" strokeWidth="2" />
      </g>

      {/* Letreiro principal */}
      <g filter="url(#logoShadow)">
        <text
          x="250"
          y="108"
          textAnchor="middle"
          fontSize="62"
          fontWeight="900"
          letterSpacing="3"
          fill="#fbf4e4"
          stroke="#3b2b1f"
          strokeWidth="11"
          paintOrder="stroke fill"
          style={{ fontFamily: 'ui-rounded, "SF Pro Rounded", "Trebuchet MS", system-ui, sans-serif' }}
        >
          WORLD TALES
        </text>
        {/* Faixa de acento inferior dourada */}
        <path
          d="M96 124 Q250 135 404 124"
          fill="none"
          stroke="#f0b646"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
