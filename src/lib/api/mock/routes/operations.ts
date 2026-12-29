import type { Route } from '../core';
import { audit, batchFor, find, managers, notify, positive, required, requireFeature, requireMember, requireUser } from '../core';
import { ApiError } from '../../errors';
import { endpoints as e } from '../../endpoints';
import { addDays, money, nowTime, today, uid } from '@/lib/date';
import { applyEvent } from '../effects';

export const operationRoutes: Route[] = [
  ['POST', e.transactions(':farmId'), (ctx) => {
    const { user, member } = requireMember(ctx, ctx.params.farmId, ['admin', 'supervisor']);
    requireFeature(ctx.db, ctx.params.farmId, 'finance');
    const { db, body: b } = ctx;
    const type = b.type === 'income' ? 'income' : 'expense';
    if (type === 'income' && member.role !== 'admin') throw new ApiError(403, 'Seul le propriétaire note les ventes.');
    const amount = positive(b.amount, 'Le montant');
    if (type === 'income' && b.batchId && Number(b.quantity) > 0) {
      const { batch } = batchFor(ctx, b.batchId);
      applyEvent(db, batch, user, { type: 'sale', quantity: Number(b.quantity), note: b.label });
    }
    const paid = b.paid === '' || b.paid === undefined ? amount : Math.min(Number(b.paid), amount);
    const status = member.role === 'admin' ? 'validated' : 'pending';
    db.transactions.push({ id: uid('tx'), farmId: ctx.params.farmId, batchId: b.batchId || null, type, category: b.category || 'Divers', label: required(b.label, 'Le libellé'), amount, paid, date: b.date || today(), by: user.id, status });
    if (status === 'pending') notify(db, ctx.params.farmId, managers(db, ctx.params.farmId).filter((x) => x !== user.id), { title: 'Dépense à valider', body: `${b.label} · ${money(amount)}`, level: 'warning', href: 'finance' });
    return { ok: true };
  }],
  ['POST', e.transactionReview(':id'), (ctx) => {
    const tx = find(ctx.db.transactions, ctx.params.id, 'Écriture');
    const { user } = requireMember(ctx, tx.farmId, ['admin']);
    if (ctx.body.decision === 'approve') tx.status = 'validated';
    else ctx.db.transactions = ctx.db.transactions.filter((t) => t.id !== tx.id);
    audit(ctx.db, tx.farmId, user.id, `${ctx.body.decision === 'approve' ? 'Dépense validée' : 'Dépense rejetée'} : ${tx.label}`);
    return { ok: true };
  }],
  ['POST', e.purchases(':farmId'), (ctx) => {
    const { user, member } = requireMember(ctx, ctx.params.farmId, ['admin', 'supervisor']);
    const item = find(ctx.db.stock, ctx.body.itemId, 'Article');
    if (item.farmId !== ctx.params.farmId) throw new ApiError(403, 'Article d’une autre ferme.');
    const qty = positive(ctx.body.qty, 'La quantité');
    const amount = Number(ctx.body.amount) || Math.round(qty * item.unitCost);
    item.qty = Math.round((item.qty + qty) * 10) / 10;
    ctx.db.stockMoves.unshift({ id: uid('mv'), farmId: item.farmId, itemId: item.id, qty, date: today(), label: 'Achat noté' });
    ctx.db.transactions.push({ id: uid('tx'), farmId: item.farmId, batchId: null, type: 'expense', category: 'Aliment', label: `${qty} ${item.unit} · ${item.name}`, amount, paid: amount, date: today(), by: user.id, status: member.role === 'admin' ? 'validated' : 'pending' });
    return item;
  }],
  ['POST', e.treatments(':farmId'), (ctx) => {
    const { user } = requireMember(ctx, ctx.params.farmId, ['admin', 'supervisor']);
    const { batch } = batchFor(ctx, ctx.body.batchId);
    const days = Math.max(0, Number(ctx.body.withdrawalDays) || 0);
    ctx.db.treatments.unshift({
      id: uid('tr'), farmId: batch.farmId, batchId: batch.id, product: required(ctx.body.product, 'Le produit'),
      prescriber: required(ctx.body.prescriber, 'Le prescripteur'), date: today(), withdrawalUntil: addDays(today(), days), note: ctx.body.note ?? '',
    });
    audit(ctx.db, batch.farmId, user.id, `Traitement enregistré sur ${batch.code} (attente ${days} j)`);
    return { ok: true };
  }],
  ['POST', e.incidents(':farmId'), (ctx) => {
    const { user } = requireMember(ctx, ctx.params.farmId);
    const b = ctx.body;
    if (b.batchId) batchFor(ctx, b.batchId);
    const text = required(b.text, 'La description');
    const incident = {
      id: uid('i'), farmId: ctx.params.farmId, batchId: b.batchId || null, type: b.type || 'Autre', severity: b.severity === 'urgent' ? 'urgent' as const : 'normal' as const,
      status: 'open' as const, openedBy: user.id, date: today(), time: nowTime(), messages: [{ by: user.id, at: nowTime(), text, photo: b.photo }],
      checklist: ['Constater sur place', 'Mettre en sécurité', 'Informer le responsable'].map((label) => ({ label, done: false })),
    };
    ctx.db.incidents.unshift(incident);
    notify(ctx.db, ctx.params.farmId, managers(ctx.db, ctx.params.farmId).filter((x) => x !== user.id), { title: `Signalement : ${incident.type}`, body: text, level: incident.severity === 'urgent' ? 'urgent' : 'warning', href: 'health' });
    return incident;
  }],
  ['PATCH', e.incident(':id'), (ctx) => {
    const incident = find(ctx.db.incidents, ctx.params.id, 'Incident');
    const { user, member } = requireMember(ctx, incident.farmId);
    if (incident.batchId) batchFor(ctx, incident.batchId);
    const { message, photo, toggle, status, outcome } = ctx.body;
    if (incident.status === 'closed') throw new ApiError(409, 'Incident clôturé.');
    if (message || photo) {
      incident.messages.push({ by: user.id, at: nowTime(), text: message ?? '', photo });
      const others = [incident.openedBy, ...managers(ctx.db, incident.farmId)].filter((x) => x !== user.id);
      notify(ctx.db, incident.farmId, others, { title: `Message de ${user.name}`, body: message || 'Photo ajoutée', level: 'info', href: 'health' });
    }
    if (toggle !== undefined) incident.checklist[toggle].done = !incident.checklist[toggle].done;
    if (status) {
      if (member.role === 'agent') throw new ApiError(403, 'Seul un responsable change le statut.');
      if (status === 'closed') incident.outcome = required(outcome, 'Le résultat');
      incident.status = status;
    }
    return incident;
  }],
  ['POST', e.payslips(':farmId'), (ctx) => {
    requireMember(ctx, ctx.params.farmId, ['admin']);
    requireFeature(ctx.db, ctx.params.farmId, 'payroll');
    const month = String(ctx.body.month || today().slice(0, 7));
    const mine = ctx.db.payslips.filter((p) => p.farmId === ctx.params.farmId);
    const latest = new Map(mine.map((p) => [p.userId, p]));
    const fresh = [...latest.values()].filter((p) => !mine.some((x) => x.userId === p.userId && x.month === month));
    if (!fresh.length) throw new ApiError(422, 'Toutes les fiches de ce mois existent déjà.');
    fresh.forEach((p) => ctx.db.payslips.push({ id: uid('ps'), farmId: p.farmId, userId: p.userId, month, salary: p.salary, advance: 0, bonus: 0, paid: false }));
    return { ok: true, created: fresh.length };
  }],
  ['POST', e.payslip(':id'), (ctx) => {
    const slip = find(ctx.db.payslips, ctx.params.id, 'Fiche');
    const { user } = requireMember(ctx, slip.farmId, ['admin']);
    requireFeature(ctx.db, slip.farmId, 'payroll');
    const { advance, bonus, pay } = ctx.body;
    if (slip.paid) throw new ApiError(409, 'Déjà payé.');
    if (advance !== undefined) slip.advance = Math.max(0, Number(advance));
    if (bonus !== undefined) slip.bonus = Math.max(0, Number(bonus));
    if (pay) {
      slip.paid = true;
      const net = slip.salary + slip.bonus - slip.advance;
      const who = find(ctx.db.users, slip.userId);
      ctx.db.transactions.push({ id: uid('tx'), farmId: slip.farmId, batchId: null, type: 'expense', category: 'Salaires', label: `Salaire ${who.name}`, amount: net, paid: net, date: today(), by: user.id, status: 'validated' });
      notify(ctx.db, slip.farmId, [slip.userId], { title: 'Salaire noté comme payé', body: money(net), level: 'info', href: 'me' });
    }
    return slip;
  }],
  ['POST', e.notifications, (ctx) => {
    const user = requireUser(ctx);
    const ids: string[] | undefined = ctx.body.ids;
    ctx.db.notifications.forEach((n) => { if (n.userId === user.id && (!ids || ids.includes(n.id))) n.read = true; });
    return { ok: true };
  }],
  ['POST', e.progress, (ctx) => {
    const user = requireUser(ctx);
    const { guideId, score } = ctx.body;
    let p = ctx.db.progress.find((x) => x.userId === user.id && x.guideId === guideId);
    if (!p) ctx.db.progress.push((p = { userId: user.id, guideId, read: true, score: null }));
    p.read = true;
    if (score !== undefined) p.score = Math.max(score, p.score ?? 0);
    return p;
  }],
  ['POST', e.partnerContact(':id'), (ctx) => {
    requireUser(ctx);
    const partner = find(ctx.db.partners, ctx.params.id, 'Partenaire');
    partner.contacts += 1;
    return partner;
  }],
];
