// レアリティ表示。パラレル★は星だけ金色にする（DESIGN.md 5-2「パラレル★」）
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
