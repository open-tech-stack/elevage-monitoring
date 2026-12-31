import type { AuditEntry } from '@/types';
import { http } from './http';

interface ApiAudit { id: string; type: string; actorId: string | null; farmId: string | null; occurredAt: string }

const LABELS: Record<string, string> = {
  'farms.farm.created': 'Ferme créée', 'farms.farm.updated': 'Ferme modifiée', 'farms.batch.started': 'Lot démarré', 'farms.batch.updated': 'Lot modifié', 'farms.batch.closed': 'Lot clôturé', 'farms.batch.deleted': 'Lot supprimé',
  'farms.member.added': 'Membre ajouté', 'farms.member.updated': 'Membre modifié', 'farms.member.removed': 'Membre retiré',
  'tasks.task.created': 'Tâche créée', 'tasks.task.assigned': 'Tâche assignée', 'tasks.task.updated': 'Tâche modifiée', 'tasks.task.submitted': 'Tâche soumise', 'tasks.task.completed': 'Tâche validée', 'tasks.task.rejected': 'Tâche refusée', 'tasks.task.cancelled': 'Tâche annulée', 'tasks.task.deleted': 'Tâche supprimée',
  'health.incident.reported': 'Incident signalé', 'health.incident.updated': 'Incident mis à jour', 'health.incident.resolved': 'Incident clôturé', 'health.incident.deleted': 'Incident supprimé',
  'health.mortality.recorded': 'Mortalité saisie', 'health.mortality.deleted': 'Mortalité supprimée', 'health.care.recorded': 'Soin enregistré', 'health.care.deleted': 'Soin supprimé',
  'finance.expense.recorded': 'Dépense enregistrée', 'finance.expense.submitted': 'Dépense proposée', 'finance.expense.reviewed': 'Dépense examinée', 'finance.expense.deleted': 'Dépense supprimée',
  'finance.sale.recorded': 'Vente enregistrée', 'finance.sale.deleted': 'Vente supprimée', 'finance.payroll.paid': 'Paie marquée payée',
  'production.protocol.applied': 'Protocole appliqué', 'production.stock.low': 'Stock bas', 'media.file.uploaded': 'Fichier ajouté', 'media.file.deleted': 'Fichier supprimé',
};

/** Journal de la ferme (propriétaire seulement) : le serveur ne donne que des identifiants, l'écran retrouve les noms dans l'équipe. */
export async function loadFarmAudit(farmId: string): Promise<AuditEntry[]> {
  const r = await http<{ items: ApiAudit[] }>('GET', `/analytics/farms/${farmId}/audit?pageSize=50`);
  return r.items.map((a) => ({ id: a.id, farmId, by: a.actorId ?? 'Système', at: a.occurredAt.replace('T', ' ').slice(0, 16), action: LABELS[a.type] ?? a.type }));
}
