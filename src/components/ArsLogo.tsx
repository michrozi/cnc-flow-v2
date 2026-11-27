import { cn } from '#/lib/utils'

interface ArsLogoProps {
  className?: string
  compact?: boolean
}

/**
 * Vector reproduction of the official ARS Polska geometric monogram + POLSKA copper wordmark.
 */
export function ArsLogo({ className, compact = false }: ArsLogoProps) {
  if (compact) {
    return (
      <svg
        viewBox="0 0 120 72"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="ARS Polska"
        className={cn('h-6 w-auto select-none', className)}
      >
        <path
          d="M6 50L22 25H38L28 40H19L12 50H6ZM27 17L34 6L58 44H86C94 44 99 39 99 33C99 27 94 24 85 24H75L70 15H88C103 15 112 22 112 33C112 45 102 53 86 53H51L27 17ZM43 6H74C87 6 95 13 95 23C95 31 89 37 80 39L91 53H78L67 39H57L51 29H72C79 29 83 26 83 22C83 17 79 15 72 15H49L43 6Z"
          fill="currentColor"
        />
        <rect x="6" y="59" width="106" height="5" rx="1" fill="#D95B26" />
      </svg>
    )
  }

  return (
    <svg
      viewBox="0 0 212 76"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="ARS Polska"
      className={cn('h-7 w-auto select-none', className)}
    >
      {/* Geometric ARS Monogram */}
      <path
        d="M8 50L24 26H43L36 36H29L20 50H8Z"
        fill="currentColor"
      />
      <path
        d="M31 15L38 4L68 50H54L31 15Z"
        fill="currentColor"
      />
      <path
        d="M47 4H106C122 4 132 12 132 24C132 33 125 40 114 42L127 50H147L141 40H169C177 40 182 37 182 32C182 28 178 26 168 25L156 24C142 23 135 17 135 10C135 6 138 4 144 4H189L183 13H153C149 13 147 14 147 16C147 18 150 19 159 20L171 21C187 22 195 27 195 35C195 45 185 50 167 50H113L97 38H83L76 28H104C113 28 118 25 118 20C118 15 113 13 104 13H53L47 4Z"
        fill="currentColor"
      />
      {/* POLSKA Industrial Wordmark */}
      <text
        x="8"
        y="71"
        fill="#D95B26"
        fontFamily="IBM Plex Sans, system-ui, sans-serif"
        fontWeight="700"
        fontSize="16.5"
        letterSpacing="11.5"
      >
        POLSKA
      </text>
    </svg>
  )
}
