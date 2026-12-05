import type { CardStatus } from '../lib/cardStatus.ts'

const LABEL: Record<CardStatus, string> = {
  unentered: '未入力',
  entered: '入力済み',
  needsReview: '要確認',
}

const CLASS: Record<CardStatus, string> = {
  unentered: 'bg-gray-100 text-gray-600',
  entered: 'bg-green-100 text-green-700',
  needsReview: 'bg-amber-100 text-amber-800',
}

export function StatusBadge({ status }: { status: CardStatus }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${CLASS[status]}`}>{LABEL[status]}</span>
}
