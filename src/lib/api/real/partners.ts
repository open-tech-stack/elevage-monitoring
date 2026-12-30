import type { Partner } from '@/types';
import { http } from './http';
import { speciesOf, speciesToApi } from './mappers';

interface ApiPartner {
  id: string; kind: 'VENDOR' | 'BUYER'; name: string; region: string; species: string[]; description: string; visible: boolean;
  phone?: string; model?: 'AD' | 'COMMISSION'; fee?: number; contacts?: number; paid?: boolean;
}

export const partnerOf = (p: ApiPartner): Partner => ({
  id: p.id, kind: p.kind === 'BUYER' ? 'buyer' : 'vendor', name: p.name, phone: p.phone ?? '', region: p.region, species: p.species.map(speciesOf), description: p.description,
  model: p.model === 'COMMISSION' ? 'commission' : 'ad', fee: p.fee ?? 0, visible: p.visible, contacts: p.contacts ?? 0, paid: p.paid ?? false,
});

/** Annuaire montré à la ferme : le numéro n'arrive qu'avec la demande de contact. */
export const loadPartners = async (): Promise<Partner[]> => (await http<ApiPartner[]>('GET', '/content/partners')).map(partnerOf);
/** Annuaire complet pour Open Numeric (partenaires masqués et conditions comprises). */
export const loadAdminPartners = loadPartners;

export async function contactPartner(id: string): Promise<{ id: string; name: string; phone: string }> {
  return http('POST', `/content/partners/${id}/contact`);
}

const body = (b: Record<string, any>) => ({
  ...(b.kind !== undefined && { kind: b.kind === 'buyer' ? 'BUYER' : 'VENDOR' }), ...(b.name !== undefined && { name: String(b.name) }), ...(b.phone !== undefined && { phone: String(b.phone) }),
  ...(b.region !== undefined && { region: String(b.region) }), ...(b.species !== undefined && { species: (b.species as string[]).map(speciesToApi) }), ...(b.description !== undefined && { description: String(b.description) }),
  ...(b.model !== undefined && { model: b.model === 'commission' ? 'COMMISSION' : 'AD' }), ...(b.fee !== undefined && { fee: Math.round(Number(b.fee) || 0) }),
  ...(b.visible !== undefined && { visible: !!b.visible }), ...(b.paid !== undefined && { paid: !!b.paid }),
});

export const addPartner = async (b: Record<string, any>) => partnerOf(await http<ApiPartner>('POST', '/content/partners', body({ species: ['broiler', 'catfish'], ...b })));
export const updatePartner = async (id: string, b: Record<string, any>) => partnerOf(await http<ApiPartner>('PATCH', `/content/partners/${id}`, body(b)));
