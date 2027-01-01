export type Role = 'admin' | 'supervisor' | 'agent' | 'platform';
export type SpeciesCode = 'broiler' | 'catfish';
export type ScopeType = 'farm' | 'species' | 'batch';

export interface User {
  id: string; name: string; phone: string; code: string; isPlatform?: boolean;
  language: string; active: boolean; blockedReason?: string; suspicious?: boolean; lastLoginAt?: string; createdBy?: string;
}
export interface Farm {
  id: string; name: string; region: string; water: string; power: string; level: string;
  species: SpeciesCode[]; ownerId: string; status?: 'active' | 'suspended';
  settings: { dayStart: string; lateAfterHours: number; lowStockDays: number; mortalityAlertPct: number; supervisorSeesMargin: boolean; gpsOnProof: boolean };
}
export interface Membership {
  id: string; userId: string; farmId: string; role: Exclude<Role, 'platform'>;
  scopeType: ScopeType; scopeRefs: string[]; active: boolean;
}

export interface ScheduleItem {
  key: string; day: number; time: string; title: string; description: string;
  category: TaskCategory; critical?: boolean; proof?: boolean; everyDays?: number; untilDay?: number; guideId?: string;
}
export interface SpeciesTemplate {
  code: SpeciesCode; name: string; family: string; unit: string; tracking: string;
  cycleDays: number; targetWeightG: number; version: number; validatedBy: string | null;
  defaults: { initialCount: number; priceYoung: number; priceFeed: number; salePrice: number; mortalityPct: number; building: string };
  curve: { day: number; weightG: number }[];
  feeding: { fromDay: number; label: string; detail: string }[];
  schedule: ScheduleItem[];
  equipment: { icon: string; name: string; use: string; qty: string; price: number }[];
  zones: { name: string; detail: string; tone: 'main' | 'water' | 'store' | 'alert'; span: number }[];
  rules: string[];
  water?: { tempMin: number; tempMax: number; phMin: number; phMax: number; o2Min: number };
}

export type BatchStatus = 'active' | 'closed';
export interface Batch {
  id: string; farmId: string; species: SpeciesCode; code: string; name: string; building: string;
  startDate: string; initialCount: number; status: BatchStatus;
  params: { priceYoung: number; priceFeed: number; salePrice: number; saleDay: number };
  summary?: { mortalityPct: number; finalWeightG: number; fcr: number; margin: number };
}
export type EventType = 'death' | 'sale' | 'birth' | 'add' | 'loss' | 'sick' | 'weighing' | 'feeding' | 'water' | 'note';
export interface BatchEvent {
  id: string; farmId: string; batchId: string; type: EventType; quantity: number; date: string; time: string; by: string;
  note?: string; data?: { weightG?: number; temp?: number; ph?: number; o2?: number; color?: string };
}

export type TaskCategory = 'feeding' | 'water' | 'health' | 'cleaning' | 'weighing' | 'control' | 'sale' | 'other';
export type TaskStatus = 'todo' | 'submitted' | 'done' | 'rejected' | 'postpone' | 'missed';
export interface TaskProof { note?: string; photo?: string; kg?: number; count?: number; totalKg?: number; temp?: number; ph?: number; o2?: number }
export interface Task {
  id: string; farmId: string; batchId: string | null; key?: string; title: string; description: string;
  category: TaskCategory; date: string; time: string; status: TaskStatus; critical: boolean; proofRequired: boolean;
  assigneeId: string | null; guideId?: string; plannedKg?: number; proof?: TaskProof; comment?: string; newTime?: string;
  history: { at: string; by: string; action: string }[];
}

export interface Transaction { id: string; farmId: string; batchId: string | null; type: 'expense' | 'income'; category: string; label: string; amount: number; paid: number; date: string; by: string; status: 'validated' | 'pending' }
export interface StockItem { id: string; farmId: string; species: SpeciesCode; name: string; unit: string; qty: number; dailyUse: number; unitCost: number }
export interface StockMove { id: string; farmId: string; itemId: string; qty: number; date: string; label: string }
export interface Treatment { id: string; farmId: string; batchId: string; product: string; prescriber: string; date: string; withdrawalUntil: string; note: string }
export interface Incident { id: string; farmId: string; batchId: string | null; type: string; severity: 'urgent' | 'normal'; status: 'open' | 'progress' | 'closed'; openedBy: string; date: string; time: string; messages: { by: string; at: string; text: string; photo?: string }[]; checklist: { label: string; done: boolean }[]; outcome?: string }
export interface Notification { id: string; userId: string; farmId: string; title: string; body: string; at: string; read: boolean; level: 'info' | 'warning' | 'urgent'; href?: string }
export interface Payslip { id: string; farmId: string; userId: string; month: string; salary: number; advance: number; bonus: number; paid: boolean }

export interface Guide {
  id: string; species: SpeciesCode | 'all'; title: string; category: string; minutes: number; level: string; summary: string;
  roles: Role[]; published: boolean; sources: { label: string; url: string }[]; verification: GuideVerification; attachments: Attachment[]; updatedAt: string;
  sections: { title: string; body: string; steps?: string[] }[];
  quiz: { question: string; options: string[]; answer: number; explain: string }[];
  simulation?: { title: string; steps: { situation: string; choices: { label: string; good: boolean; feedback: string }[] }[] };
}
export interface CourseProgress { userId: string; guideId: string; read: boolean; score: number | null }

export interface Partner { id: string; kind: 'vendor' | 'buyer'; name: string; phone: string; region: string; species: SpeciesCode[]; description: string; model: 'ad' | 'commission'; fee: number; visible: boolean; contacts: number; paid: boolean }
export type PlanId = 'discovery' | 'standard' | 'pro' | 'business';
export type FeatureKey = 'assistant' | 'finance' | 'simulator' | 'payroll' | 'reports' | 'partners' | 'exports';
export interface Plan {
  id: PlanId; name: string; priceMonthly: number;
  limits: { farms: number; supervisors: number; agents: number; batches: number; aiQuota: number };
  features: Record<FeatureKey, boolean>;
}
export type SubscriptionStatus = 'active' | 'suspended' | 'terminated' | 'expired';
export interface Subscription {
  id: string; farmId: string; plan: PlanId; status: SubscriptionStatus; until: string | null; reference: string;
  history: { at: string; by: string; action: string }[];
}
export type VerificationStatus = 'verified' | 'pending' | 'to_check' | 'unverified';
export interface GuideVerification {
  status: VerificationStatus; kind: 'veterinarian' | 'open-numeric' | null;
  name?: string; contact?: string; justification?: string; date?: string;
}
export interface Attachment { id: string; name: string; type: string; size: number; data: string }
export interface PlatformConfig {
  ai: { mode: 'simulated' | 'live'; provider: string; endpoint: string; model: string; apiKey: string; systemPrompt: string; temperature: number; maxTokens: number };
  sms: { mode: 'simulated' | 'live'; enabled: boolean; provider: string; sender: string; endpoint: string; apiKey: string };
  defaults: Farm['settings'];
  status: { id: string; name: string; state: 'ok' | 'degraded' | 'down' }[];
}
export interface Automation { id: string; name: string; description: string; trigger: string; action: string; enabled: boolean; lastRun: string | null; lastResult: string }
export interface Announcement { id: string; title: string; body: string; level: 'info' | 'warning' | 'critical'; kind: 'info' | 'maintenance' | 'incident' | 'server' | 'fire'; audience: 'all' | 'admin' | 'supervisor' | 'agent'; active: boolean; at: string; by: string; resolvedAt?: string }
export interface OutboxMessage { id: string; at: string; channel: 'sms' | 'whatsapp' | 'inapp'; to: string; userId?: string; text: string; status: 'simulated' | 'queued' | 'sent' | 'failed' | 'skipped'; kind: string }
export interface Activity { id: string; at: string; userId: string; farmId: string | null; type: 'login' | 'task' | 'event' | 'ai' }
export interface PlatformAudit { id: string; at: string; by: string; action: string; target: string }
export interface AiMessage { id: string; userId: string; farmId: string; role: 'user' | 'assistant'; text: string; at: string; sources?: string[]; rating?: 'up' | 'down' }
export interface AuditEntry { id: string; farmId: string; by: string; at: string; action: string }

export interface Database {
  users: User[]; farms: Farm[]; memberships: Membership[]; templates: SpeciesTemplate[]; batches: Batch[];
  events: BatchEvent[]; tasks: Task[]; transactions: Transaction[]; stock: StockItem[]; stockMoves: StockMove[];
  treatments: Treatment[]; incidents: Incident[]; notifications: Notification[]; payslips: Payslip[];
  guides: Guide[]; progress: CourseProgress[]; partners: Partner[]; subscriptions: Subscription[];
  aiMessages: AiMessage[]; audit: AuditEntry[];
  plans: Plan[]; config: PlatformConfig; automations: Automation[]; announcements: Announcement[];
  outbox: OutboxMessage[]; activity: Activity[]; platformAudit: PlatformAudit[];
}
