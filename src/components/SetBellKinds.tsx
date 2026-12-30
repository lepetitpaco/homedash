import { BELL_FAMILIES, BELL_LEVELS, levelOf, type BellLevel, type BellPrefs } from '../lib/bellPrefs'

/**
 * Réglages → Notifications → « Ce qui compte dans la cloche » (issue #131) : un choix par type,
 * comme les réglages par canal de Slack. Défaut : tout, sauf les commentaires (discrets). Une famille d'activité seule (#204) n'est jamais comptée :
 * son premier choix dit « Notifier » (même valeur enregistrée).
 */
export default function SetBellKinds({ prefs, onChange }: { prefs: BellPrefs; onChange: (next: BellPrefs) => void }) {
  const set = (fam: string, level: BellLevel, def: BellLevel) => {
    const next: Record<string, BellLevel> = { ...prefs }
    if (level === def) delete next[fam]
    else next[fam] = level
    onChange(next as BellPrefs)
  }
  return (
    <div className="set-bell-kinds">
      {BELL_FAMILIES.map((f) => {
        const cur = levelOf(prefs, f.kinds[0])
        return [
          <span key={`${f.id}-l`}>
            <span className="set-bell-icon" aria-hidden="true">{f.icon}</span>
            {f.label}
          </span>,
          <span key={`${f.id}-c`} className="xs-seg" role="radiogroup" aria-label={f.label}>
            {BELL_LEVELS.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={cur === l.id}
                className={cur === l.id ? 'is-on' : ''}
                title={l.id === 'notify' && !f.todo ? 'Dans l’activité, jamais compté ; en notification du bureau si elles sont actives' : l.title}
                onClick={() => set(f.id, l.id, f.def ?? 'notify')}
              >
                {l.id === 'notify' && !f.todo ? 'Notifier' : l.label}
              </button>
            ))}
          </span>,
        ]
      })}
    </div>
  )
}
