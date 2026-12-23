import type { Database } from '@/types';
import type { Route } from '../core';
import { find, inScope, logActivity, planOf, required, requireFeature, requireMember, requireUser, stamp } from '../core';
import { ApiError } from '../../errors';
import { endpoints as e } from '../../endpoints';
import { batchStats, finance, forecast, stockDays } from '@/lib/calc';
import { fmtDate, money, num, today, uid } from '@/lib/date';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

/** Assistant SIMULÉ : règles sur les données de la ferme. Il ne modifie rien et ne donne ni médicament ni dose. */
function answer(db: Database, farmId: string, userId: string, question: string): { text: string; sources: string[] } {
  const q = norm(question);
  const member = db.memberships.find((m) => m.userId === userId && m.farmId === farmId)!;
  const batches = db.batches.filter((b) => b.farmId === farmId && b.status === 'active' && inScope(member, b));
  const stats = batches.map((b) => ({ b, s: batchStats(b, db.events, db.templates.find((t) => t.code === b.species)!) }));
  const has = (...words: string[]) => words.some((w) => q.includes(w));

  if (has('medicament', 'antibiotique', 'dose', 'traitement', 'soigner', 'vermifuge', 'vaccin'))
    return { text: 'Je ne peux pas proposer de médicament ni de dose. Isolez les sujets atteints, signalez-le dans l’application et appelez votre vétérinaire : seule son ordonnance fait foi.', sources: ['Règle de sécurité'] };
  if (has('mort', 'malade', 'urgence', 'meurt'))
    return { text: `${stats.map(({ b, s }) => `${b.code} : ${s.deaths} morts depuis le début (${num(s.mortalityPct, 1)} %).`).join(' ')} Si la mortalité augmente aujourd’hui, c’est une urgence : retirez les morts avec des gants, isolez les faibles, vérifiez l’eau et la chaleur, puis appelez le vétérinaire.`, sources: ['Données de la ferme', 'Guide : Reconnaître un problème de santé'] };
  if (has('marge', 'benefice', 'argent', 'depense', 'caisse', 'rentab', 'cout', 'gagne')) {
    if (member.role !== 'admin') return { text: 'Les finances sont réservées au propriétaire de la ferme.', sources: ['Droits d’accès'] };
    const f = finance(db.transactions.filter((t) => t.farmId === farmId));
    return { text: `Encaissé : ${money(f.income)}. Décaissé : ${money(f.expense)}. Solde : ${money(f.balance)}. ${stats.map(({ b }) => `Marge prévue ${b.code} : ${money(forecast(b).margin)}.`).join(' ')} La prévision dépend de vos hypothèses, elle n’est pas garantie.`, sources: ['Finances de la ferme', 'Simulateur'] };
  }
  if (has('stock', 'aliment restant', 'reste')) {
    const items = db.stock.filter((s) => s.farmId === farmId && batches.some((b) => b.species === s.species));
    return { text: items.map((s) => `${s.name} : ${s.qty} ${s.unit}, soit environ ${stockDays(s)} jours.`).join(' ') || 'Aucun stock enregistré.', sources: ['Stock'] };
  }
  if (has('tache', 'faire', 'aujourd', 'programme')) {
    const list = db.tasks.filter((t) => t.farmId === farmId && t.date === today() && t.status !== 'done' && (member.role !== 'agent' || t.assigneeId === userId)).sort((a, b) => a.time.localeCompare(b.time));
    return { text: list.length ? `Il reste ${list.length} tâche(s) : ${list.slice(0, 6).map((t) => `${t.time} ${t.title}`).join(' ; ')}.` : 'Tout est fait pour aujourd’hui.', sources: ['Calendrier'] };
  }
  if (has('poids', 'croissance', 'grossi', 'pese'))
    return { text: stats.map(({ b, s }) => `${b.code} : ${num(s.weightG)} g au dernier contrôle, objectif ${num(s.targetG)} g (${s.gapPct >= 0 ? '+' : ''}${num(s.gapPct, 1)} %).`).join(' '), sources: ['Pesées', 'Courbe de référence'] };
  if (has('vente', 'vendre', 'recolte'))
    return { text: stats.map(({ b, s }) => `${b.code} : sortie prévue le ${fmtDate(s.saleDate)} (${num(s.present)} sujets).`).join(' '), sources: ['Lots'] };
  const guide = db.guides.find((g) => g.published && norm(`${g.title} ${g.summary} ${g.category}`).split(/\W+/).some((w) => w.length > 3 && q.includes(w)));
  if (guide) return { text: `${guide.sections[0].body} ${guide.sections[0].steps?.join(' · ') ?? guide.sections[1]?.body ?? ''}`.trim(), sources: [`Guide : ${guide.title}`] };
  return { text: 'Je réponds sur vos tâches, vos lots, la croissance, le stock, la vente, et à partir des guides validés. Reformulez votre question ou demandez à votre responsable.', sources: [] };
}

const MEDICINE = /medicament|antibiotique|dose|soigner|vermifuge|vaccin|posologie|injecter/;
const REFUSAL = 'Je ne peux pas proposer de médicament ni de dose. Isolez les sujets atteints, signalez-le dans l’application et appelez votre vétérinaire : seule son ordonnance fait foi.';

/** Contexte factuel remis au modèle réel : données de la ferme et guides, jamais les finances d'un agent. */
function contextFor(db: Database, farmId: string, userId: string) {
  const member = db.memberships.find((m) => m.userId === userId && m.farmId === farmId)!;
  const batches = db.batches.filter((b) => b.farmId === farmId && b.status === 'active' && inScope(member, b));
  const lines = batches.map((b) => { const s = batchStats(b, db.events, db.templates.find((t) => t.code === b.species)!); return `Lot ${b.code} (${b.species}) jour ${s.day}: ${s.present} présents, mortalité ${s.mortalityPct.toFixed(1)} %, poids ${s.weightG} g, objectif ${s.targetG} g.`; });
  const tasks = db.tasks.filter((t) => t.farmId === farmId && t.date === today() && t.status !== 'done' && (member.role !== 'agent' || t.assigneeId === userId)).slice(0, 10).map((t) => `${t.time} ${t.title}`);
  const stock = db.stock.filter((s) => s.farmId === farmId).map((s) => `${s.name}: ${s.qty} ${s.unit} (~${stockDays(s)} j)`);
  const guides = db.guides.filter((g) => g.published).map((g) => `[${g.verification.status}] ${g.title}: ${g.sections.map((x) => x.body).join(' ').slice(0, 300)}`);
  return [`Rôle de l'utilisateur: ${member.role}.`, ...lines, `Tâches du jour: ${tasks.join('; ') || 'aucune'}`, `Stock: ${stock.join('; ')}`, 'Guides:', ...guides].join('\n');
}

export const assistantRoutes: Route[] = [
  ['POST', e.assistant(':farmId'), (ctx) => {
    const { user } = requireMember(ctx, ctx.params.farmId);
    requireFeature(ctx.db, ctx.params.farmId, 'assistant');
    const text = required(ctx.body.text, 'La question');
    const plan = planOf(ctx.db, ctx.params.farmId);
    const month = today().slice(0, 7);
    const used = ctx.db.aiMessages.filter((m) => m.farmId === ctx.params.farmId && m.role === 'user' && m.at.startsWith(month)).length;
    if (used >= plan.limits.aiQuota) throw new ApiError(429, `Quota de ${plan.limits.aiQuota} questions atteint ce mois-ci (formule ${plan.name}).`);
    ctx.db.aiMessages.push({ id: uid('ai'), userId: user.id, farmId: ctx.params.farmId, role: 'user', text, at: stamp() });
    logActivity(ctx.db, user.id, ctx.params.farmId, 'ai');
    const live = ctx.db.config.ai.mode === 'live' && !MEDICINE.test(norm(text));
    if (live) {
      const { apiKey, ...ai } = ctx.db.config.ai;
      return { live: true, config: { ...ai, apiKey }, context: contextFor(ctx.db, ctx.params.farmId, user.id) };
    }
    const reply = MEDICINE.test(norm(text)) ? { text: REFUSAL, sources: ['Règle de sécurité'] } : answer(ctx.db, ctx.params.farmId, user.id, text);
    ctx.db.aiMessages.push({ id: uid('ai'), userId: user.id, farmId: ctx.params.farmId, role: 'assistant', at: stamp(), ...reply });
    return { live: false, ...reply };
  }],
  ['POST', e.assistantReply(':farmId'), (ctx) => {
    const { user } = requireMember(ctx, ctx.params.farmId);
    // Garde-fou : même si le modèle répond avec une dose, on ne la transmet pas.
    const raw = String(ctx.body.text ?? '').slice(0, 4000);
    const text = /\b\d+([.,]\d+)?\s?(mg|ml|ui|g\/l|mg\/kg)\b/i.test(raw) ? REFUSAL : raw;
    ctx.db.aiMessages.push({ id: uid('ai'), userId: user.id, farmId: ctx.params.farmId, role: 'assistant', at: stamp(), text, sources: ctx.body.sources ?? ['Modèle IA configuré'] });
    return { ok: true };
  }],
  ['PATCH', e.aiRating(':id'), (ctx) => {
    requireUser(ctx);
    find(ctx.db.aiMessages, ctx.params.id, 'Message').rating = ctx.body.rating;
    return { ok: true };
  }],
];
