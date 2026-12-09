import { useState } from 'react'
import { ActivationCode, Tracker } from '../../api/types'
import { useCreateActivationCode } from '../../hooks/useTrackers'
import { useToast } from '../../hooks/useToast'
import { trackerName } from '../../utils/tracking'
import { Btn, Dialog } from '../ui/kit'

/** Écran de l'app mobile où le parent saisit le code. */
const APP_PATH = 'Profil › Mes enfants › Ajouter un enfant'
const SLIP_FRAME_ID = 'activation-slip-frame'

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Imprime le bon à remettre au parent, depuis un cadre caché : aucune fenêtre surgissante à autoriser. */
function printSlip({ code, child }: ActivationCode) {
  document.getElementById(SLIP_FRAME_ID)?.remove()
  const frame = document.createElement('iframe')
  frame.id = SLIP_FRAME_ID
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  frame.srcdoc = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Code d'activation BAAWA</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #101828; margin: 0; }
  main { max-width: 440px; margin: 32px auto; padding: 28px; border: 2px dashed #98a2b3; border-radius: 16px; }
  .brand { margin: 0; font-weight: 800; letter-spacing: .12em; color: #2563eb; }
  h1 { margin: 6px 0 14px; font-size: 22px; }
  .code { margin: 18px 0; padding: 14px; text-align: center; font: 800 30px/1.2 'Courier New', monospace;
    letter-spacing: .16em; border: 1px solid #d0d5dd; border-radius: 12px; }
  ol { padding-left: 20px; line-height: 1.6; }
  .note { margin-top: 16px; font-size: 13px; color: #475467; }
</style></head>
<body><main>
  <p class="brand">BAAWA</p>
  <h1>Code d'activation</h1>
  <p>Pour suivre <strong>${escapeHtml(`${child.firstName} ${child.lastName}`)}</strong> dans l'application BAAWA.</p>
  <p class="code">${escapeHtml(code)}</p>
  <ol>
    <li>Installez l'application BAAWA et créez votre compte.</li>
    <li>Ouvrez <strong>${escapeHtml(APP_PATH)}</strong>.</li>
    <li>Saisissez ce code. Il ne sert qu'une seule fois.</li>
  </ol>
  <p class="note">Ne communiquez ce code à personne d'autre : il permet de suivre la position de votre enfant.</p>
</main></body></html>`
  frame.onload = () => {
    const win = frame.contentWindow
    if (!win) return
    win.addEventListener('afterprint', () => frame.remove())
    win.focus()
    win.print()
  }
  document.body.appendChild(frame)
}

/**
 * Crée le code qui permet au parent d'ajouter l'enfant à son compte dans l'app, puis l'affiche une
 * seule fois. Une confirmation précède la création, car un nouveau code annule celui déjà remis.
 */
export function ActivationCodeDialog({ tracker, scope, onClose }: {
  tracker: Tracker
  scope: 'fleet' | 'school'
  onClose: () => void
}) {
  const create = useCreateActivationCode(scope)
  const { toast } = useToast()
  const [copied, setCopied] = useState(false)
  const result = create.data
  const child = result?.child ?? tracker.student
  const childName = child ? `${child.firstName} ${child.lastName}` : "l'enfant"

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      toast.error('Copie impossible : sélectionnez le code pour le copier')
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      icon="key"
      title="Code d'activation"
      subtitle={`${childName} · ${trackerName(tracker)}`}
      footer={
        result ? (
          <Btn onClick={onClose}>Fermer</Btn>
        ) : (
          <>
            <Btn variant="secondary" onClick={onClose} disabled={create.isPending}>Annuler</Btn>
            <Btn icon="key" loading={create.isPending} onClick={() => create.mutate(tracker.id)}>Créer le code</Btn>
          </>
        )
      }
    >
      {result ? (
        <div className="flex flex-col gap-4">
          {result.alreadyLinked && (
            <div className="flex gap-3 rounded-xl border border-[#fedf89] bg-[#fffaeb] px-4 py-3 text-[13.5px] font-semibold text-[#b54708]">
              <span className="material-symbols-outlined text-[19px]">warning</span>
              <span>
                Ce boîtier est déjà rattaché au compte d'un parent : aucun autre compte ne pourra utiliser ce code tant
                que ce rattachement n'est pas retiré.
              </span>
            </div>
          )}
          <div className="rounded-2xl border border-[#d1e0ff] bg-[#f5f8ff] px-5 py-6 text-center">
            <p className="text-[12px] font-bold uppercase tracking-wide text-[#667085]">Code à remettre au parent</p>
            <p className="mt-2 font-mono text-[30px] font-extrabold tracking-[0.16em] text-[#101828] select-all">{result.code}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Btn size="sm" variant="secondary" icon={copied ? 'check' : 'content_copy'} onClick={() => copy(result.code)}>
              {copied ? 'Copié' : 'Copier'}
            </Btn>
            <Btn size="sm" variant="secondary" icon="print" onClick={() => printSlip(result)}>Imprimer le bon</Btn>
          </div>
          <p className="text-[13px] leading-relaxed text-[#667085]">
            Dans l'application, le parent ouvre <strong className="text-[#475467]">{APP_PATH}</strong> et saisit ce code.
            Il ne sert qu'une fois et il est annulé si le boîtier change d'enfant ou de parent.{' '}
            <strong className="text-[#475467]">Il ne sera plus affiché.</strong>
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3 text-[14px] leading-relaxed text-[#475467]">
          <p>
            Avec ce code, le parent de <strong className="text-[#101828]">{childName}</strong> ajoute son enfant à son
            compte dans l'application BAAWA, sans vérification de son numéro par SMS.
          </p>
          <p>
            Le code ne sera affiché qu'une fois : copiez-le ou imprimez-le pour le remettre au parent. Si un code a
            déjà été créé pour ce boîtier, il ne fonctionnera plus.
          </p>
        </div>
      )}
    </Dialog>
  )
}
