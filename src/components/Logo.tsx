export function Logo({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <img src={`${import.meta.env.BASE_URL}nijitool-icon.png`} alt="" className="h-8 w-8 rounded-md" />
      <span className="font-display text-xl font-extrabold italic text-primary">NIJITOOL</span>
    </div>
  )
}
