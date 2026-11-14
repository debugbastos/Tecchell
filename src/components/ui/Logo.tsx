/**
 * Símbolo: um "T" grafite sobre o quadrado laranja de cantos de celular,
 * acompanhado de duas barras de sinal. No logotipo, as duas letras "l"
 * de "techcell" viram as mesmas barras de sinal.
 */
export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="Techcell"
    >
      <rect width="48" height="48" rx="13" fill="#FF6B1A" />
      <rect className="mark-bar mark-top" x="9" y="11" width="22" height="6.5" rx="3.25" fill="#1A1C1F" />
      <rect className="mark-bar mark-stem" x="16.75" y="11" width="6.5" height="26" rx="3.25" fill="#1A1C1F" />
      <rect className="mark-bar mark-sig1" x="27" y="27" width="5" height="10" rx="2.5" fill="#1A1C1F" />
      <rect className="mark-bar mark-sig2" x="34" y="20" width="5" height="17" rx="2.5" fill="#1A1C1F" />
    </svg>
  )
}

export function Logo({ size = 34, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`logo ${className}`}>
      <LogoMark size={size} />
      <span className="logo-word" aria-hidden="true">
        techce
        <span className="logo-bars">
          <i />
          <i />
        </span>
      </span>
    </span>
  )
}
