import type { Task, TaskProof } from '@/types';
import type { Ctx, Route } from '../core';
import { find, inScope, logActivity, logTask, managers, notify, required, requireMember } from '../core';
import { ApiError } from '../../errors';
import { endpoints as e } from '../../endpoints';
import { addDays, today, uid } from '@/lib/date';
import { applyTask } from '../effects';

function taskFor(ctx: Ctx) {
  const task = find(ctx.db.tasks, ctx.params.taskId, 'Tâche');
  const { user, member } = requireMember(ctx, task.farmId);
  if (member.role === 'agent' && task.assigneeId !== user.id) {
    const batch = ctx.db.batches.find((b) => b.id === task.batchId);
    if (!batch || !inScope(member, batch)) throw new ApiError(403, 'Cette tâche n’est pas dans votre périmètre.');
  }
  return { task, user, member };
}

const openStatus = ['todo', 'rejected', 'missed'];

export const taskRoutes: Route[] = [
  ['POST', e.tasks(':farmId'), (ctx) => {
    const { user } = requireMember(ctx, ctx.params.farmId, ['admin', 'supervisor']);
    const b = ctx.body;
    const title = required(b.title, 'Le titre');
    const step = Number(b.repeatDays) || 0;
    const until = step ? addDays(b.date, Math.min(Number(b.repeatFor) || 30, 180)) : b.date;
    const created: Task[] = [];
    for (let date = required(b.date, 'La date'); date <= until; date = addDays(date, step || 1)) {
      created.push({
        id: uid('t'), farmId: ctx.params.farmId, batchId: b.batchId || null, title, description: b.description ?? '', category: b.category || 'other',
        date, time: b.time || '08:00', status: 'todo', critical: !!b.critical, proofRequired: !!b.proofRequired, assigneeId: b.assigneeId || null,
        history: [], plannedKg: b.plannedKg ? Number(b.plannedKg) : undefined,
      });
      if (!step) break;
    }
    ctx.db.tasks.push(...created);
    if (b.assigneeId) notify(ctx.db, ctx.params.farmId, [b.assigneeId], { title: 'Nouvelle tâche', body: `${title} · ${b.time}`, level: 'info', href: `tasks/${created[0].id}` });
    logTask(created[0], user.id, 'Créée');
    return { count: created.length };
  }],
  ['PATCH', e.task(':taskId'), (ctx) => {
    const { task, user, member } = taskFor(ctx);
    if (member.role === 'agent') throw new ApiError(403, 'Modification réservée au responsable.');
    const { title, time, date, assigneeId } = ctx.body;
    Object.assign(task, JSON.parse(JSON.stringify({ title, time, date, assigneeId })));
    if (date && date >= today() && task.status === 'missed') task.status = 'todo';
    logTask(task, user.id, 'Modifiée');
    if (task.assigneeId) notify(ctx.db, task.farmId, [task.assigneeId], { title: 'Tâche modifiée', body: `${task.title} · ${task.time}`, level: 'info', href: `tasks/${task.id}` });
    return task;
  }],
  ['DELETE', e.task(':taskId'), (ctx) => {
    const { task, member } = taskFor(ctx);
    if (member.role === 'agent') throw new ApiError(403, 'Suppression réservée au responsable.');
    ctx.db.tasks = ctx.db.tasks.filter((t) => t.id !== task.id);
    return { ok: true };
  }],
  ['POST', e.taskSubmit(':taskId'), (ctx) => {
    const { task, user, member } = taskFor(ctx);
    if (!openStatus.includes(task.status)) throw new ApiError(409, 'Cette tâche a déjà été envoyée.');
    if (task.date > today()) throw new ApiError(409, 'Cette tâche n’est pas encore à faire.');
    const proof = (ctx.body.proof ?? {}) as TaskProof;
    if (member.role === 'agent') {
      if (task.proofRequired && !proof.photo && !proof.note && proof.kg === undefined && proof.count === undefined && proof.temp === undefined)
        throw new ApiError(422, 'Une preuve est demandée : photo, mesure ou commentaire.');
      if (task.category === 'weighing' && !(proof.count! > 0 && proof.totalKg! > 0)) throw new ApiError(422, 'Indiquez le nombre pesé et le poids total.');
    }
    task.proof = proof;
    logActivity(ctx.db, user.id, task.farmId, 'task');
    task.comment = undefined;
    const direct = member.role !== 'agent' || !task.proofRequired;
    task.status = direct ? 'done' : 'submitted';
    logTask(task, user.id, direct ? 'Faite' : 'Envoyée pour validation');
    if (direct) applyTask(ctx.db, task, user);
    if (member.role === 'agent') notify(ctx.db, task.farmId, managers(ctx.db, task.farmId), {
      title: direct ? `Tâche faite par ${user.name}` : `À valider : ${task.title}`, body: proof.note || task.title, level: direct ? 'info' : 'warning', href: direct ? 'tasks' : 'validations',
    });
    return task;
  }],
  ['POST', e.taskPostpone(':taskId'), (ctx) => {
    const { task, user } = taskFor(ctx);
    if (!openStatus.includes(task.status)) throw new ApiError(409, 'Cette tâche ne peut plus être reportée.');
    task.comment = required(ctx.body.reason, 'Le motif');
    task.newTime = required(ctx.body.newTime, 'La nouvelle heure');
    task.status = 'postpone';
    logTask(task, user.id, `Report demandé à ${task.newTime} : ${task.comment}`);
    notify(ctx.db, task.farmId, managers(ctx.db, task.farmId), { title: `Report demandé : ${task.title}`, body: task.comment, level: task.critical ? 'urgent' : 'warning', href: 'validations' });
    return task;
  }],
  ['POST', e.taskReview(':taskId'), (ctx) => {
    const { task, user, member } = taskFor(ctx);
    if (member.role === 'agent') throw new ApiError(403, 'Validation réservée au responsable.');
    const approve = ctx.body.decision === 'approve';
    const comment = String(ctx.body.comment ?? '').trim();
    let title: string;
    if (task.status === 'postpone') {
      if (approve) { task.time = task.newTime!; title = `Report accepté : ${task.title}`; }
      else title = `Report refusé : ${task.title}`;
      task.status = 'todo';
      task.comment = comment || undefined;
    } else if (task.status === 'submitted') {
      if (approve) {
        task.status = 'done';
        applyTask(ctx.db, task, find(ctx.db.users, task.assigneeId ?? user.id));
        title = `Validée : ${task.title}`;
      } else {
        task.comment = required(comment, 'Le commentaire de refus');
        task.status = 'rejected';
        title = `À refaire : ${task.title}`;
      }
    } else throw new ApiError(409, 'Cette tâche a déjà été traitée.');
    logTask(task, user.id, `${title}${comment ? ` — ${comment}` : ''}`);
    notify(ctx.db, task.farmId, [task.assigneeId], { title, body: comment || (approve ? 'Merci.' : ''), level: approve ? 'info' : 'warning', href: `tasks/${task.id}` });
    return task;
  }],
];
