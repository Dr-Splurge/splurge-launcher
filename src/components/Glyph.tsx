// Controller button icon, drawn like Big Picture's on-screen hints.
const COLORS: Record<string, string> = { A: '#6cc24a', B: '#e2504b', X: '#3c8ce7', Y: '#e8b43a' }

export function Glyph({ k }: { k: string }) {
  const round = k.length === 1
  return (
    <span
      className={`inline-flex items-center justify-center font-bold text-[0.7rem] leading-none text-white bg-white/15 border border-white/30 ${
        round ? 'w-6 h-6 rounded-full' : 'h-6 px-2 rounded-md'
      }`}
      style={COLORS[k] ? { color: COLORS[k], borderColor: COLORS[k] + '99' } : undefined}>
      {k}
    </span>
  )
}
