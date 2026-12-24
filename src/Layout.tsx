import {
  ArrowLeftIcon, BirdIcon, CoffeeIcon, LampIcon, MonitorIcon, MoonIcon, PottedPlantIcon, SunIcon,
} from '@phosphor-icons/react'
import { useState, type ReactNode } from 'react'

const modes = [
  { name: 'Light', Icon: SunIcon },
  { name: 'Dark', Icon: MoonIcon },
  { name: 'System', Icon: MonitorIcon },
]

function ThemeSwitcher() {
  const [choice, setChoice] = useState(document.documentElement.dataset.theme)

  function choose(theme: string) {
    setChoice(theme)
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('theme', theme) } catch { /* Storage can be disabled. */ }
  }

  return (
    <div className="themes" role="radiogroup" aria-label="Theme">
      {modes.map(({ name, Icon }) => (
        <label key={name} title={name}>
          <input type="radio" name="theme" aria-label={name} checked={choice === name} onChange={() => choose(name)} />
          <Icon size={18} weight={choice === name ? 'bold' : 'regular'} aria-hidden />
        </label>
      ))}
    </div>
  )
}

export function Layout({ handbook, children }: { handbook?: ReactNode; children: ReactNode }) {
  return (
    <div className="page">
      <header className="header">
        <div className="brand"><BirdIcon weight="fill" aria-hidden />Tansy &amp; Rook</div>
        <nav>
          {handbook}
          {handbook
            ? <><a className="how-link" href="#how-this-works">How this works</a><a href="/results">Test results</a></>
            : <a href="/"><ArrowLeftIcon aria-hidden />Ask the Handbook</a>}
        </nav>
        <ThemeSwitcher />
      </header>
      <main>{children}</main>
    </div>
  )
}

export function Cover({ title, children, compact }: { title: ReactNode; children: ReactNode; compact?: boolean }) {
  return (
    <div className={compact ? 'cover compact' : 'cover'}>
      <div className="shelf" aria-hidden>
        <CoffeeIcon weight="light" />
        <LampIcon weight="thin" />
        <PottedPlantIcon weight="light" />
      </div>
      <h1>{title}</h1>
      <p>{children}</p>
    </div>
  )
}
