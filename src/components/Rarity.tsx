// レアリティ表示。★（特別イラスト版の印）は星だけ金色にする（DESIGN.md 5-2「パラレル★」。★はパラレルではなく特別イラスト版の印）
export function Rarity({ rarity }: { rarity: string }) {
  const starIndex = rarity.indexOf('★')
  if (starIndex === -1) return <>{rarity}</>

  return (
    <>
      {rarity.slice(0, starIndex)}
      <span className="text-parallel-gold">★</span>
      {rarity.slice(starIndex + 1)}
    </>
  )
}
