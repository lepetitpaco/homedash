import { useEffect, useState } from 'react'
import { desktop, type ExtensionInfo, type ExtensionRequest } from '../lib/desktop'
import { confirmDialog } from './ConfirmHost'

/** L'appli sait-elle installer des extensions depuis le Chrome Web Store ? Sinon, ce bloc n'existe pas. */
export const extensionsAvailable = () => !!desktop?.extensions && !!desktop.features?.includes('extension-store')

/**
 * Réglages → Mes sites → Extensions (#132, #203) : des extensions du Chrome Web Store dans les sites. Appliqué tout
 * de suite, propre à cette machine (profil de l'appli), rien par défaut.
 */
export default function SetExtensions() {
  const [list, setList] = useState<ExtensionInfo[] | null>(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  // L'avertissement vient de l'appli : le même que celui de la confirmation d'ajout.
  const [warning, setWarning] = useState('')
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (req: ExtensionRequest) => {
    if (!desktop?.extensions) return false
    setBusy(true)
    try {
      const r = await desktop.extensions(req)
      if (!r) return false
      setList(r.list)
      if (r.warning) setWarning(r.warning)
      setError(r.error ?? '')
      setNote(r.note ?? '')
      return !r.error
    } catch {
      setError("L'appli n'a pas répondu : réessaie.")
      return false
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    void run({ action: 'list' })
    // Une installation faite dans la fenêtre du Store arrive ici.
    return desktop?.onExtensionsChange?.(() => {
      void desktop?.extensions?.({ action: 'list' }).then((r) => r && setList(r.list))
    })
  }, [])

  if (!extensionsAvailable()) return null
  return (
    <div className="set-ext">
      {warning ? <p className="set-hint set-ext-warn">{warning}</p> : null}
      <p className="set-hint">
        Depuis le Chrome Web Store. Leur icône s'affiche en haut quand un site est ouvert, leurs entrées dans son clic
        droit ; <strong>⚙</strong> ouvre leurs réglages (sites sans compte à part). Certaines extensions marchent mal
        hors de Chrome : voir le guide.
      </p>
      {list?.length ? (
        <ul className="set-ext-list">
          {list.map((x) => (
            <li key={x.id} className={x.error ? 'is-bad' : ''}>
              <span className="set-ext-name">
                {x.icon ? <img src={x.icon} alt="" /> : null}
                {x.name}
                {x.version ? <em> {x.version}</em> : null}
              </span>
              <span className="set-ext-state">{x.error ? `✗ ${x.error}` : x.loaded ? '✓ chargée' : '… au prochain site ouvert'}</span>
              {x.settings && !x.error ? (
                <button type="button" disabled={busy} onClick={() => void run({ action: 'settings', id: x.id })} title={`Réglages de ${x.name}, dans leur fenêtre`}>
                  ⚙ Réglages
                </button>
              ) : null}
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void confirmDialog({
                    title: `Retirer ${x.name} ?`,
                    body: 'Elle est désinstallée de tes sites (déjà ouverts : au prochain chargement). Tu pourras la réinstaller.',
                    confirmLabel: 'Retirer',
                  }).then((ok) => {
                    if (ok) void run({ action: 'remove', id: x.id })
                  })
                }
              >
                Retirer
              </button>
            </li>
          ))}
        </ul>
      ) : list ? (
        <p className="set-state">Aucune extension.</p>
      ) : null}
      {error ? <p className="set-ext-error">{error}</p> : null}
      {note ? <p className="set-state">{note}</p> : null}
      <form
        className="set-add"
        onSubmit={(e) => {
          e.preventDefault()
          if (link.trim()) void run({ action: 'install', link }).then((ok) => ok && setLink(''))
        }}
      >
        <button type="button" disabled={busy} onClick={() => void run({ action: 'store' })}>
          ＋ Ouvrir le Chrome Web Store
        </button>
        <input
          className="set-ext-link"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="ou colle le lien d'une extension"
          aria-label="Lien d'une extension du Chrome Web Store"
          autoComplete="off"
          data-1p-ignore
        />
        <button type="submit" disabled={busy || !link.trim()}>
          Installer
        </button>
      </form>
      {list?.length ? (
        <div className="set-add">
          <button type="button" disabled={busy} onClick={() => void run({ action: 'reload' })} title="Une extension ne s'applique qu'au prochain chargement de la page">
            ↻ Recharger les sites ouverts
          </button>
          <button type="button" disabled={busy} onClick={() => void run({ action: 'update' })}>
            Chercher des mises à jour
          </button>
        </div>
      ) : null}
    </div>
  )
}
