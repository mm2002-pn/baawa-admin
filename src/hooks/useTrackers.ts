import { useQuery, useMutation, useQueryClient, QueryClient } from '@tanstack/react-query'
import { commandTemplatesService, trackersService, mySchoolTrackersService } from '../api/services/trackersService'
import {
  AlarmStatusFilter, CommandTemplateInput, CreateTrackerDto, SendCommandDto, TrackerCommandStatus, TrackerFilters, UpdateTrackerDto,
} from '../api/types'
import { useToast } from './useToast'

const errorMessage = (e: any, fallback: string) => {
  const message = e.response?.data?.message
  return (Array.isArray(message) ? message[0] : message) || fallback
}

// ========== Parc (admin BAAWA) ==========

/** Tout changement du parc touche aussi les compteurs des écoles. */
function invalidateFleet(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['trackers'] })
  qc.invalidateQueries({ queryKey: ['schools'] })
}

export function useTrackers(filters: TrackerFilters) {
  return useQuery({
    queryKey: ['trackers', 'list', filters],
    queryFn: () => trackersService.getAll(filters),
    placeholderData: (previous) => previous,
  })
}

export function useTrackerStats() {
  return useQuery({ queryKey: ['trackers', 'stats'], queryFn: trackersService.getStats })
}

export function useFleetPositions(schoolId?: string) {
  return useQuery({
    queryKey: ['trackers', 'positions', schoolId],
    queryFn: () => trackersService.getPositions(schoolId),
    refetchInterval: 30_000,
  })
}

export function useCreateTracker() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: (data: CreateTrackerDto) => trackersService.create(data),
    onSuccess: (tracker) => {
      invalidateFleet(qc)
      if (tracker.traccarDeviceId === null) {
        toast.warning('Boîtier enregistré, mais pas encore relié au serveur de géolocalisation')
      } else {
        toast.success('Boîtier enregistré')
      }
    },
    onError: (e: any) => toast.error(errorMessage(e, "Erreur lors de l'enregistrement")),
  })
}

export function useBulkCreateTrackers() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: trackersService.bulkCreate,
    onSuccess: () => invalidateFleet(qc),
    onError: (e: any) => toast.error(errorMessage(e, "Erreur lors de l'import")),
  })
}

export function useUpdateTracker() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateTrackerDto }) => trackersService.update(id, data),
    onSuccess: () => {
      invalidateFleet(qc)
      toast.success('Boîtier mis à jour')
    },
    onError: (e: any) => toast.error(errorMessage(e, 'Erreur lors de la mise à jour')),
  })
}

export function useSetTrackerSchool() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: ({ id, schoolId }: { id: string; schoolId: string | null }) =>
      trackersService.setSchool(id, schoolId),
    onSuccess: (_, { schoolId }) => {
      invalidateFleet(qc)
      toast.success(schoolId ? "Boîtier affecté à l'école" : 'Boîtier remis en stock')
    },
    onError: (e: any) => toast.error(errorMessage(e, "Erreur lors de l'affectation")),
  })
}

export function useSyncTracker() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: (id: string) => trackersService.sync(id),
    onSuccess: () => {
      invalidateFleet(qc)
      toast.success('Boîtier relié au serveur de géolocalisation')
    },
    onError: (e: any) => toast.error(errorMessage(e, 'Synchronisation impossible')),
  })
}

export function useDeleteTracker() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: (id: string) => trackersService.remove(id),
    onSuccess: () => {
      invalidateFleet(qc)
      toast.success('Boîtier supprimé')
    },
    onError: (e: any) => toast.error(errorMessage(e, 'Erreur lors de la suppression')),
  })
}

// ========== Commandes (admin BAAWA) ==========

export function useSendCommand() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: (data: SendCommandDto) => trackersService.sendCommand(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trackers', 'commands'] }),
    onError: (e: any) => toast.error(errorMessage(e, "Erreur lors de l'envoi de la commande")),
  })
}

/**
 * Commandes d'un lot ou d'un boîtier. Rafraîchi toutes les 4 secondes tant que
 * des réponses sont attendues : elles arrivent après l'envoi, parfois bien après.
 */
export function useTrackerCommands(
  params: { batchId?: string; trackerId?: string; status?: TrackerCommandStatus },
  enabled = true,
) {
  return useQuery({
    queryKey: ['trackers', 'commands', params],
    queryFn: () => trackersService.getCommands({ ...params, limit: 200 }),
    placeholderData: (previous) => previous,
    enabled: enabled && !!(params.batchId || params.trackerId),
    refetchInterval: (query) => {
      const counts = query.state.data?.counts
      return counts && counts.SENT + counts.QUEUED > 0 ? 4_000 : false
    },
  })
}

// ========== Catalogue de commandes (admin BAAWA) ==========

export function useCommandTemplates(activeOnly = false) {
  return useQuery({
    queryKey: ['command-templates', activeOnly],
    queryFn: () => commandTemplatesService.getAll(activeOnly),
  })
}

export function useSaveCommandTemplate() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: ({ id, data }: { id?: string; data: Partial<CommandTemplateInput> }) =>
      id ? commandTemplatesService.update(id, data) : commandTemplatesService.create(data as CommandTemplateInput),
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: ['command-templates'] })
      toast.success(id ? 'Commande mise à jour' : 'Commande ajoutée au catalogue')
    },
    onError: (e: any) => toast.error(errorMessage(e, "Erreur lors de l'enregistrement")),
  })
}

export function useDeleteCommandTemplate() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: (id: string) => commandTemplatesService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['command-templates'] })
      toast.success('Commande retirée du catalogue')
    },
    onError: (e: any) => toast.error(errorMessage(e, 'Erreur lors de la suppression')),
  })
}

// ========== École ==========

/** Une attribution change à la fois les boîtiers, les élèves et la carte. */
function invalidateSchoolTracking(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['my-school'] })
  qc.invalidateQueries({ queryKey: ['students'] })
  qc.invalidateQueries({ queryKey: ['student-positions'] })
}

export function useMySchoolTrackers() {
  return useQuery({
    queryKey: ['my-school', 'trackers'],
    queryFn: mySchoolTrackersService.getAll,
    refetchInterval: 60_000,
  })
}

export function useUpdateMySchoolTracker() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Pick<UpdateTrackerDto, 'label' | 'state'> }) =>
      mySchoolTrackersService.update(id, data),
    onSuccess: () => {
      invalidateSchoolTracking(qc)
      toast.success('Boîtier mis à jour')
    },
    onError: (e: any) => toast.error(errorMessage(e, 'Erreur lors de la mise à jour')),
  })
}

export function useAssignTracker() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: ({ id, studentId }: { id: string; studentId: string }) =>
      mySchoolTrackersService.assign(id, studentId),
    onSuccess: () => {
      invalidateSchoolTracking(qc)
      toast.success('Boîtier attribué')
    },
    onError: (e: any) => toast.error(errorMessage(e, "Erreur lors de l'attribution")),
  })
}

export function useUnassignTracker() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: (id: string) => mySchoolTrackersService.unassign(id),
    onSuccess: () => {
      invalidateSchoolTracking(qc)
      toast.success('Boîtier retiré')
    },
    onError: (e: any) => toast.error(errorMessage(e, 'Erreur lors du retrait')),
  })
}

// ========== Code d'activation (admin BAAWA et école) ==========

/**
 * Crée le code d'activation d'un boîtier porté par un enfant, et annule le précédent.
 * `school` : boîtier de l'école du compte connecté ; `fleet` : n'importe quel boîtier du parc.
 */
export function useCreateActivationCode(scope: 'fleet' | 'school') {
  const { toast } = useToast()
  return useMutation({
    mutationFn: (id: string) =>
      scope === 'school' ? mySchoolTrackersService.createActivationCode(id) : trackersService.createActivationCode(id),
    onError: (e: any) => toast.error(errorMessage(e, "Erreur lors de la création du code d'activation")),
  })
}

// ========== Alarmes ==========

export function useAlarms(status: AlarmStatusFilter, page = 1) {
  return useQuery({
    queryKey: ['alarms', 'list', status, page],
    queryFn: () => mySchoolTrackersService.getAlarms(status, page),
    placeholderData: (previous) => previous,
    refetchInterval: 60_000,
  })
}

export function useOpenAlarmsCount(enabled = true) {
  return useQuery({
    queryKey: ['alarms', 'count'],
    queryFn: mySchoolTrackersService.getOpenAlarmsCount,
    enabled,
    refetchInterval: 60_000,
  })
}

export function useAcknowledgeAlarm() {
  const qc = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      mySchoolTrackersService.acknowledgeAlarm(id, note),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['alarms'] })
      toast.success('Alarme marquée comme traitée')
    },
    onError: (e: any) => toast.error(errorMessage(e, 'Erreur lors du traitement')),
  })
}
