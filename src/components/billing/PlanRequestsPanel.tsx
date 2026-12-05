import { useState } from 'react'
import { PaymentMethod, PlanRequest } from '../../api/types'
import { useApprovePlanRequest, usePlanRequests, useRejectPlanRequest } from '../../hooks/useSubscriptions'
import { PAYMENT_LABELS, fcfa, zonesLabel } from '../../utils/billing'
import { timeAgo, trackerName } from '../../utils/tracking'
import { cn } from '../../utils/cn'
import { Btn, Dialog, Field, Panel, PanelHeader, Pill } from '../ui/kit'
import { inputClass } from '../ui/styles'

const parentOf = (r: PlanRequest) =>
  r.tracker.owner ? `${r.tracker.owner.firstName} ${r.tracker.owner.lastName}`.trim() : 'Parent'
const phoneOf = (r: PlanRequest) => r.tracker.owner?.phoneNumber ?? r.tracker.ownerPhone ?? ''
const coverOf = (r: PlanRequest) => `${r.periods * r.plan.periodMonths} mois`

/** Validation : le paiement reçu ouvre l'abonnement demandé. Monté uniquement quand il est ouvert. */
function ApproveDialog({ request, onClose }: { request: PlanRequest; onClose: () => void }) {
  const approve = useApprovePlanRequest()
  const [method, setMethod] = useState<PaymentMethod>('WAVE')
  const [amount, setAmount] = useState('')
  const [reference, setReference] = useState('')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    approve.mutate(
      {
        id: request.id,
        data: {
          paymentMethod: method,
          amount: amount === '' ? undefined : Number(amount),
          paymentReference: reference.trim() || undefined,
        },
      },
      { onSettled: onClose },
    )
  }

  return (
    <Dialog
      open
      onClose={onClose}
      icon="payments"
      title={`Activer la formule ${request.plan.name}`}
      subtitle={`${parentOf(request)} · ${trackerName(request.tracker)}`}
      footer={
        <>
          <Btn variant="secondary" onClick={onClose} disabled={approve.isPending}>Annuler</Btn>
          <Btn type="submit" form="approve-request-form" icon="check" loading={approve.isPending}>
            Paiement reçu, activer
          </Btn>
        </>
      }
    >
      <form id="approve-request-form" onSubmit={submit} className="flex flex-col gap-4">
        <div className="rounded-xl border border-[#eef1f5] bg-[#f9fafc] px-4 py-3 text-[13.5px] text-[#475467]">
          <strong className="text-[#101828]">{fcfa(request.amount)}</strong> attendus pour {coverOf(request)} ·{' '}
          {zonesLabel(request.plan.maxZones)}. L'abonnement démarre aujourd'hui, ou à la suite de celui en cours.
        </div>
        <Field label="Moyen de paiement *">
          <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className={inputClass}>
            {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((m) => <option key={m} value={m}>{PAYMENT_LABELS[m]}</option>)}
          </select>
        </Field>
        <Field label="Montant encaissé (FCFA)" hint="À remplir seulement s'il diffère du montant attendu.">
          <input type="number" min={0} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(request.amount)} className={inputClass} />
        </Field>
        <Field label="Référence du paiement" hint="Numéro de transaction ou de reçu.">
          <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} className={inputClass} />
        </Field>
      </form>
    </Dialog>
  )
}

function RejectDialog({ request, onClose }: { request: PlanRequest; onClose: () => void }) {
  const reject = useRejectPlanRequest()
  const [reason, setReason] = useState('')

  return (
    <Dialog
      open
      onClose={onClose}
      icon="block"
      title="Refuser cette demande ?"
      subtitle={`${parentOf(request)} · formule ${request.plan.name}`}
      footer={
        <>
          <Btn variant="secondary" onClick={onClose} disabled={reject.isPending}>Annuler</Btn>
          <Btn
            variant="danger"
            loading={reject.isPending}
            onClick={() => reject.mutate({ id: request.id, reason: reason.trim() || undefined }, { onSettled: onClose })}
          >
            Refuser
          </Btn>
        </>
      }
    >
      <Field label="Motif" hint="Transmis au parent dans sa notification. Le parent pourra refaire une demande.">
        <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Ex. Paiement non reçu" className={cn(inputClass, 'resize-none')} />
      </Field>
    </Dialog>
  )
}

/** Formules choisies par les parents dans l'app, en attente de leur paiement. */
export function PlanRequestsPanel() {
  const { data } = usePlanRequests('PENDING')
  const [approving, setApproving] = useState<PlanRequest | null>(null)
  const [rejecting, setRejecting] = useState<PlanRequest | null>(null)
  const requests = data?.data ?? []

  return (
    <Panel className="p-6">
      <PanelHeader
        icon="inbox"
        title="Demandes des parents"
        subtitle="Un parent choisit sa formule dans l'application ; elle s'active ici, une fois son paiement reçu."
        action={requests.length > 0 ? <Pill tone="amber" dot>{requests.length} en attente</Pill> : undefined}
      />
      {requests.length === 0 ? (
        <p className="text-[13.5px] text-[#98a2b3]">Aucune demande en attente.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {requests.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[13px] border border-[#eef1f5] bg-[#f9fafc] px-[14px] py-3">
              <div className="flex-1 min-w-[220px]">
                <p className="font-bold text-[14px] text-[#101828]">
                  {parentOf(r)}
                  {phoneOf(r) && <span className="font-mono font-semibold text-[12.5px] text-[#667085]"> · {phoneOf(r)}</span>}
                </p>
                <p className="text-[12.5px] text-[#98a2b3] mt-0.5">
                  {trackerName(r.tracker)}
                  {r.tracker.student && ` · ${r.tracker.student.firstName} ${r.tracker.student.lastName}`}
                  {r.tracker.school && ` · ${r.tracker.school.name}`}
                  {` · demandé ${timeAgo(r.createdAt)}`}
                </p>
              </div>
              <div className="text-right">
                <p className="font-extrabold text-[14.5px] text-[#101828]">{r.plan.name} · {fcfa(r.amount)}</p>
                <p className="text-[12.5px] text-[#98a2b3]">{coverOf(r)} · {zonesLabel(r.plan.maxZones)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Btn size="sm" variant="secondary" onClick={() => setRejecting(r)}>Refuser</Btn>
                <Btn size="sm" icon="check" onClick={() => setApproving(r)}>Activer</Btn>
              </div>
            </div>
          ))}
        </div>
      )}

      {approving && <ApproveDialog request={approving} onClose={() => setApproving(null)} />}
      {rejecting && <RejectDialog request={rejecting} onClose={() => setRejecting(null)} />}
    </Panel>
  )
}
