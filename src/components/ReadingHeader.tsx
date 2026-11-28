import { asset } from '../data/edition'

export function ReadingHeader({ current, total, icon = asset('paths.svg') }: { current?: number; total: number; icon?: string }) {
  return <header className="masthead strip-masthead">
    <div className="edition-mark">
      <img src={icon} width="25" height="25" alt="" />
      <span>Cinematic Web Edition</span>
    </div>
    <span className="folio" data-current-scene={current}>{total} scenes</span>
  </header>
}
