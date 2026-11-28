import { cn } from '#/lib/utils'

interface ArsLogoProps {
  className?: string
  compact?: boolean
}

export function ArsLogo({ className }: ArsLogoProps) {
  return (
    <svg
      viewBox="0 0 212 76"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="ARS Polska"
      className={cn('h-7 w-auto shrink-0 select-none', className)}
    >
      <path d="M8 50L24 26H43L36 36H29L20 50H8Z" fill="currentColor" />
      <path d="M31 15L38 4L68 50H54L31 15Z" fill="currentColor" />
      <path
        d="M47 4H106C122 4 132 12 132 24C132 33 125 40 114 42L127 50H147L141 40H169C177 40 182 37 182 32C182 28 178 26 168 25L156 24C142 23 135 17 135 10C135 6 138 4 144 4H189L183 13H153C149 13 147 14 147 16C147 18 150 19 159 20L171 21C187 22 195 27 195 35C195 45 185 50 167 50H113L97 38H83L76 28H104C113 28 118 25 118 20C118 15 113 13 104 13H53L47 4Z"
        fill="currentColor"
      />
      <text
        x="8"
        y="71"
        fill="currentColor"
        opacity="0.62"
        fontFamily="Inter, system-ui, sans-serif"
        fontWeight="600"
        fontSize="15.5"
        letterSpacing="12"
      >
        POLSKA
      </text>
    </svg>
  )
}
