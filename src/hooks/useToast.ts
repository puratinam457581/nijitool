// トースト（CONTENTS.md 6 メッセージ文言一覧、DESIGN.md「トースト」）。3秒で消える
import { useEffect, useState } from 'react'

export function useToast() {
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), 3000)
    return () => clearTimeout(timer)
  }, [message])

  return { message, showToast: setMessage }
}
