import {
  Activity, BarChart3, Bell, BookOpen, Bot, Building2, Calculator, Calendar, CheckSquare, ClipboardCheck, CreditCard, History, Home,
  Layers, LayoutDashboard, ListTodo, Package, Settings, ShieldCheck, Stethoscope, Store, User, Users, Wallet, Banknote, Megaphone, type LucideIcon,
} from 'lucide-react';
import type { Role } from '@/types';

export interface NavItem { path: string; label: string; icon: LucideIcon; group?: string; bottom?: boolean }
const n = (path: string, label: string, icon: LucideIcon, group = '', bottom = false): NavItem => ({ path, label, icon, group, bottom });

export const navigation: Record<Role, NavItem[]> = {
  admin: [
    n('dashboard', 'Tableau de bord', LayoutDashboard, 'Pilotage', true), n('farms', 'Mes fermes', Building2, 'Pilotage'),
    n('batches', 'Lots', Layers, 'Élevage', true), n('tasks', 'Tâches', ListTodo, 'Élevage', true), n('validations', 'Validations', ClipboardCheck, 'Élevage'),
    n('calendar', 'Calendrier', Calendar, 'Élevage'), n('health', 'Santé', Stethoscope, 'Élevage'), n('stock', 'Stock', Package, 'Élevage'),
    n('production', 'Production', Activity, 'Élevage'),
    n('finance', 'Finances', Wallet, 'Gestion', true), n('simulator', 'Simulateur', Calculator, 'Gestion'), n('payroll', 'Paie', Banknote, 'Gestion'),
    n('reports', 'Rapports', BarChart3, 'Gestion'), n('team', 'Équipe', Users, 'Gestion'),
    n('guides', 'Guides et cours', BookOpen, 'Ressources'), n('assistant', 'Assistant IA', Bot, 'Ressources'), n('partners', 'Partenaires', Store, 'Ressources'),
    n('notifications', 'Notifications', Bell, 'Compte'), n('settings', 'Paramètres', Settings, 'Compte'),
  ],
  supervisor: [
    n('dashboard', 'Tableau de bord', LayoutDashboard, 'Pilotage', true), n('validations', 'Validations', ClipboardCheck, 'Pilotage', true),
    n('tasks', 'Tâches', ListTodo, 'Élevage', true), n('batches', 'Lots', Layers, 'Élevage', true), n('calendar', 'Calendrier', Calendar, 'Élevage'),
    n('health', 'Santé et incidents', Stethoscope, 'Élevage'), n('stock', 'Stock', Package, 'Élevage'), n('production', 'Production', Activity, 'Élevage'),
    n('finance', 'Dépenses', Wallet, 'Gestion'), n('reports', 'Rapports', BarChart3, 'Gestion'),
    n('guides', 'Guides et cours', BookOpen, 'Ressources'), n('assistant', 'Assistant IA', Bot, 'Ressources'), n('partners', 'Partenaires', Store, 'Ressources'),
    n('notifications', 'Notifications', Bell, 'Compte'), n('settings', 'Mon compte', Settings, 'Compte'),
  ],
  agent: [
    n('today', 'Aujourd’hui', Home, '', true), n('batches', 'Mes lots', Layers, '', true), n('report', 'Signaler', Megaphone, '', true),
    n('guides', 'Guides', BookOpen, '', true), n('me', 'Moi', User, '', true), n('history', 'Historique', History),
    n('assistant', 'Assistant IA', Bot), n('notifications', 'Notifications', Bell),
  ],
  platform: [
    n('overview', 'Vue d’ensemble', LayoutDashboard, 'Pilotage', true), n('farms', 'Fermes', Building2, 'Pilotage', true), n('audit', 'Journal d’audit', History, 'Pilotage'),
    n('subscriptions', 'Abonnements', CreditCard, 'Clients', true), n('plans', 'Formules', Layers, 'Clients'), n('users', 'Utilisateurs', ShieldCheck, 'Clients', true),
    n('guides', 'Guides et cours', BookOpen, 'Contenu', true), n('templates', 'Modèles d’élevage', CheckSquare, 'Contenu'), n('partners', 'Partenaires', Store, 'Contenu'),
    n('ai', 'Assistant IA', Bot, 'Technique'), n('messages', 'Messages et SMS', Megaphone, 'Technique'), n('automations', 'Automatisations', Activity, 'Technique'),
    n('announcements', 'Annonces et alertes', Bell, 'Technique'), n('system', 'Réglages par défaut', Calculator, 'Technique'), n('settings', 'Mon compte', Settings, 'Compte'),
  ],
};
import type { FeatureKey } from '@/types';
/** Écrans soumis à une fonctionnalité de la formule. */
export const featureOfPath: Record<string, FeatureKey> = { assistant: 'assistant', finance: 'finance', simulator: 'simulator', payroll: 'payroll', reports: 'reports', partners: 'partners' };
export const homeOf = (role: Role) => `/${role}/${navigation[role][0].path}`;

/** Écrans accessibles sans être dans le menu. */
const extra: Record<Role, string[]> = { admin: [], supervisor: [], agent: ['tasks'], platform: [] };
export const canOpen = (role: Role, segment: string) => navigation[role].some((i) => i.path === segment) || extra[role].includes(segment);
