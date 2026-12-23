# Élevage Manager — frontend

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4. Données locales en JSON, sans backend pour l’instant.

## Lancer
```bash
npm install
npm run dev        # http://localhost:3000
```
Node.js 20.9 ou plus récent.

## Comptes de démonstration
| Rôle | Téléphone | Code |
|---|---|---|
| Propriétaire | 70000001 | 111111 |
| Superviseur | 70000002 | 222222 |
| Agent volaille | 70000003 | 333333 |
| Agent poisson | 70000004 | 444444 |
| Open Numeric | 70000009 | 999999 |

Ouvrez deux ou trois onglets avec des rôles différents : la session est propre à chaque onglet, les données sont partagées.
Exemple : l’agent envoie une tâche → le superviseur la voit dans « Validations » → il valide ou refuse → l’agent est notifié, le stock et le journal du lot sont mis à jour.

Les données de démonstration sont datées par rapport au jour du premier lancement. « Réinitialiser les données » (page de connexion) repart de zéro.

## Espace Open Numeric (super admin)
Connexion avec le compte Open Numeric. Il gère : fermes (détail, usage, suspension), abonnements (activer, changer, prolonger, suspendre, résilier), formules (Découverte, Standard, Pro, Business : limites et fonctions), utilisateurs (créer un propriétaire, bloquer ou réactiver, marquer suspect, nouveau code), guides (création, pièces jointes, statut de vérification), modèles d’élevage, partenaires, configuration de l’IA (mode simulé ou réel) et des SMS (simulés, boîte d’envoi), automatisations, annonces et alertes (incendie, panne, maintenance) affichées en bandeau, réglages par défaut des nouvelles fermes, journal d’audit.

Statuts de vérification des guides : **Vérifié** (vétérinaire avec nom et contact, ou Open Numeric avec justificatif de norme, loi ou standard international), **En attente**, **À vérifier**, **Non vérifié**.

## Organisation
```
src/
  types/            modèles du domaine
  data/             données JSON (deux élevages : poulets de chair et silures)
  lib/              calculs, planification, dates
  lib/api/          client, endpoints, faux serveur (mock/)
  services/         appels métier utilisés par les écrans
  context/          thème, session, ferme, messages
  hooks/            lecture et écriture « API »
  config/           menus et libellés
  components/       ui, layout, features
  app/              routes (/login, /onboarding, /[role]/…)
```

## Brancher le backend
1. `src/lib/api/endpoints.ts` liste les routes à exposer.
2. Dans `src/lib/api/client.ts`, remplacer l’appel au faux serveur par `fetch`.
3. Remplacer `subscribeDb` (hooks/useApi.ts) par un WebSocket ou SSE.

`src/lib/api/mock/` montre les règles attendues côté serveur (droits par rôle, effets d’une validation).

## Limites de cette version
- La synchronisation entre rôles fonctionne entre onglets d’un même navigateur, pas entre appareils.
- Les droits et les codes sont simulés dans le navigateur : ce n’est pas une sécurité réelle.
- L’assistant IA est simulé par défaut. En mode réel (Open Numeric > Assistant IA), l’appel part du navigateur vers le point d’accès configuré : en production, il passera par une passerelle serveur pour protéger la clé.
- Les SMS sont simulés : ils sont gardés dans la boîte d’envoi, rien n’est envoyé ni facturé.
- Contenus techniques (courbes, rations, protocoles, guides) à faire valider par un technicien ou un vétérinaire.
