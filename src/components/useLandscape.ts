import { useLayoutEffect, useRef, useState } from 'react'
import { asset } from '../data/edition'

// Keep the matching painted preview until the full cut can actually decode.
export function useLandscape(near: boolean, name: string) {
  const plate = useRef<HTMLImageElement>(null)
  const [decoded, setDecoded] = useState(false)
  const [retry, setRetry] = useState(0)
  useLayoutEffect(() => {
    if (!near) { setDecoded(false); return }
    let mounted = true
    let failed = false
    const reconnect = () => { if (failed) setRetry(n => n + 1) }
    window.addEventListener('online', reconnect)
    void plate.current?.decode().then(() => { if (mounted) setDecoded(true) }).catch(() => { failed = true })
    return () => { mounted = false; window.removeEventListener('online', reconnect) }
  }, [near, name, retry])
  const url = near ? asset('cinema/' + name + '.webp') + (retry ? '?retry=' + retry : '') : undefined
  return { plate, decoded, url }
}
