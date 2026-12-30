import { useRef, useState } from 'react'
import { fullExport, fullImport, importPreview, restoreFile } from '../lib/admin'
import { desktop, partitionOf } from '../lib/desktop'
import { shown } from '../lib/errors'
import { fileKind, previewSections, type ImportSummary } from '../lib/importPreview'
import { confirmDialog } from './ConfirmHost'

const MIN = 8
const when = (ts: number) => new Date(ts * 1000).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
const hasCookies = !!desktop?.features?.includes('full-export')

/** Sessions d'onglets de la config : la commune, et une par compte (Réglages → Mes sites). */
async function partitions(): Promise<string[]> {
  try {
    const cfg = (await (await fetch('api/config', { cache: 'no-store' })).json()) as { tabSessions?: { id: string }[] }
    return [partitionOf(undefined), ...(cfg.tabSessions ?? []).map((s) => partitionOf(s.id))]
  } catch {
    return [partitionOf(undefined)]
  }
}

type Picked = { name: string; text: string; kind: 'simple' | 'full' }

/**
 * Changer de machine (#61, #201) : l'export complet (jetons et cookies des sites, donc seulement chiffré par un mot de
 * passe) et le seul bouton d'import, qui reconnaît l'export `.homedash` comme la sauvegarde `.json`. L'aperçu liste ce
 * qui sera repris, remplacé, à reconnecter ; rien n'est écrit avant la confirmation.
 */
export default function SetFullExport() {
  const [pass, setPass] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [file, setFile] = useState<Picked | null>(null)
  const [inPass, setInPass] = useState('')
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const forget = () => {
    setFile(null)
    setSummary(null)
    setInPass('')
  }

  const doExport = async () => {
    setBusy(true)
    setMsg(null)
    try {
      const cookies = hasCookies ? await desktop?.exportCookies?.(await partitions()) : null
      const blob = await fullExport(pass, cookies ?? {})
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `homedash-${new Date().toISOString().slice(0, 10)}.homedash`
      a.click()
      // Pas tout de suite : le téléchargement lit encore l'adresse.
      window.setTimeout(() => URL.revokeObjectURL(a.href), 5000)
      setMsg({
        ok: true,
        text: hasCookies
          ? 'export complet téléchargé : garde le mot de passe, il ne se retrouve pas'
          : "export complet téléchargé, sans les connexions des sites (seule l'appli de bureau les a) : garde le mot de passe, il ne se retrouve pas",
      })
      setPass('')
    } catch (e) {
      setMsg({ ok: false, text: shown('export complet', e) })
    } finally {
      setBusy(false)
    }
  }

  const preview = async (picked: Picked, password?: string) => {
    setBusy(true)
    setMsg(null)
    try {
      setSummary(await importPreview(picked.text, password))
    } catch (e) {
      setSummary(null)
      setMsg({ ok: false, text: shown('aperçu', e) })
    } finally {
      setBusy(false)
    }
  }

  const choose = async (f: File) => {
    forget()
    setMsg(null)
    setBusy(true)
    try {
      const text = await f.text().catch(() => {
        throw new Error('Ce fichier ne se lit pas : vérifie qu’il est toujours là, puis réessaie.')
      })
      const kind = fileKind(text)
      if (!kind) return setMsg({ ok: false, text: "Ce fichier n'est ni une sauvegarde ni un export homedash." })
      const picked: Picked = { name: f.name, text, kind }
      setFile(picked)
      if (kind === 'simple') await preview(picked)
    } catch (e) {
      setMsg({ ok: false, text: shown('import', e) })
    } finally {
      setBusy(false)
    }
  }

  const doImport = async () => {
    if (!file || !summary) return
    const full = file.kind === 'full'
    const ok = await confirmDialog({
      title: full ? 'Importer cet export complet ?' : `Importer « ${file.name} » ?`,
      body: [
        full
          ? 'Liens, infos, réglages, notes, compteurs et comptes connectés (GitHub, Basecamp, Trello) sont remplacés par ceux du fichier.'
          : 'Liens, infos, réglages, notes et compteurs sont remplacés par ceux du fichier.',
        full
          ? 'Réglages et notes actuels sont sauvegardés juste avant (Sauvegardes) et les jetons actuels gardés à part.'
          : "L'état actuel est sauvegardé juste avant : rien n'est perdu.",
        ...(full && hasCookies && summary.cookies
          ? ["Les connexions des sites contenues dans le fichier remplacent celles d'ici, sans retour possible."]
          : []),
      ],
      confirmLabel: 'Importer',
    })
    if (!ok) return
    setBusy(true)
    try {
      let extra = ''
      if (full) {
        const done = await fullImport(file.text, inPass, { settings: true, secrets: true, cookies: hasCookies })
        if (hasCookies && Object.keys(done.cookies || {}).length) {
          const r = await desktop?.importCookies?.(done.cookies)
          if (r) extra = ` · ${r.ok} cookie(s) de sites repris${r.failed ? `, ${r.failed} refusé(s)` : ''}`
        }
      } else {
        await restoreFile(JSON.parse(file.text))
      }
      setMsg({ ok: true, text: `importé${extra} — rechargement…` })
      window.setTimeout(() => window.location.reload(), 1200)
    } catch (e) {
      setMsg({ ok: false, text: shown('import', e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="set-block set-transfer">
      <header>
        <span className="set-block-icon" aria-hidden="true">
          🔐
        </span>
        <div>
          <h3>Changer de machine</h3>
          <p>
            L'export complet met tout homedash dans un fichier chiffré par un mot de passe : réglages, jetons
            {hasCookies ? ' et cookies des sites' : " (les connexions des sites ne partent que depuis l'appli de bureau)"}. Garde-le pour
            toi : avec le mot de passe, il ouvre tes comptes.
          </p>
        </div>
      </header>
      <p className="set-hint">
        Les sites qui gardent leur connexion ailleurs que dans les cookies (Discord, WhatsApp, Telegram…) ne la transmettent pas : il
        faudra les reconnecter sur l'autre machine.
      </p>
      <div className="set-add">
        <input
          type="password"
          placeholder={`Mot de passe (${MIN} caractères au moins)`}
          aria-label="Mot de passe de l'export à créer"
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          autoComplete="new-password"
          data-1p-ignore
          data-bwignore
          data-lpignore="true"
        />
        <button onClick={() => void doExport()} disabled={busy || pass.length < MIN}>
          🔐 Export complet
        </button>
      </div>
      <div className="set-add">
        <button onClick={() => fileRef.current?.click()} disabled={busy}>
          ⬆ Importer un fichier…
        </button>
        <span className="set-hint">Export complet (.homedash) ou sauvegarde (.json)</span>
        <input
          ref={fileRef}
          type="file"
          accept=".homedash,.json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void choose(f)
          }}
        />
      </div>
      {file ? (
        <div className="set-add">
          <span className="set-hint">{file.name}</span>
          {file.kind === 'full' ? (
            <>
              <input
                type="password"
                placeholder="Mot de passe de l'export"
                aria-label="Mot de passe de l'export à importer"
                value={inPass}
                onChange={(e) => setInPass(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && inPass && !busy) void preview(file, inPass)
                }}
                autoComplete="off"
                data-1p-ignore
                data-bwignore
                data-lpignore="true"
              />
              <button onClick={() => void preview(file, inPass)} disabled={busy || !inPass}>
                Aperçu
              </button>
            </>
          ) : null}
          <button onClick={forget} disabled={busy}>
            Annuler
          </button>
        </div>
      ) : null}
      {summary ? (
        <div className="set-preview">
          <p className="set-hint">
            Fichier du {when(summary.created)}
            {summary.version ? ` (homedash ${summary.version})` : ''}
          </p>
          {previewSections(summary, hasCookies).map((s) => (
            <div key={s.title}>
              <h4>{s.title}</h4>
              <ul>
                {s.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
          <div className="set-add">
            <button onClick={() => void doImport()} disabled={busy}>
              Importer
            </button>
          </div>
        </div>
      ) : null}
      {msg ? <p className={`set-hint ${msg.ok ? 'set-ok' : 'set-bad'}`}>{msg.ok ? '✓' : '✗'} {msg.text}</p> : null}
    </section>
  )
}
