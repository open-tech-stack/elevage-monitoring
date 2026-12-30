# Élevage Manager — frontend

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4. Deux modes : **fausse API locale** (par défaut) ou **vrai backend** NestJS (branchement par étapes).

## Lancer
```bash
npm install
npm run dev        # http://localhost:3000
```
Node.js 20.9 ou plus récent.

## Brancher le vrai backend
Créez `.env.local` à la racine :
```bash
NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1   # passerelle du backend (ELEVAGE_MANAGE)
```
Sans cette variable, tout reste sur la fausse API locale. Avec elle, les écrans déjà reliés parlent au serveur ; les autres affichent « pas encore relié au serveur » (ils seront branchés écran par écran). Le serveur doit autoriser l'origine du frontend (`CORS_ORIGINS`).

| Étape | Branché au serveur |
|---|---|
| 1 | Connexion, inscription, session (jetons renouvelés tout seuls), choix de la formule et paiement Orange Money, création de ferme, lots (création, clôture), équipe (ajout avec code remis une fois), notifications, annonces |
| 2 | Tâches : création (avec répétition), modification, suppression, « c’est fait », envoi avec preuve à valider, refus, demandes de report et leur décision, score de la ferme |
| 3 | Santé : décès (avec cause) et sujets malades saisis depuis le lot, signalement et clôture d’incident, traitements avec délai d’attente ; effectif et mortalité du tableau de bord calculés depuis le serveur |
| 4 | Production : alimentation (débite le stock), pesées, suivi de l’eau, notes, ajouts et pertes ; stock (ajout d’article, entrées notées, mouvements, prévision de rupture) ; protocole de l’espèce appliqué à la création d’un lot (tâches créées et assignées) ; photos de preuve envoyées dans le stockage privé et affichées avec la connexion |
| 5 | Finances et paie : dépenses (un superviseur propose, le propriétaire valide ou rejette), part déjà payée, ventes avec alerte de délai d’attente, achats de stock notés en dépense, fiches de paie du mois générées depuis les salaires de l’équipe, avance et prime, paiement noté |
| 6 | Assistant IA : questions envoyées à la passerelle IA du serveur (quota de la formule du propriétaire, filtre médicament/dose), historique gardé dans l’onglet seulement, notes utile/inutile |
| 7 | Console Open Numeric : abonnements par propriétaire (vérification des paiements Orange Money déclarés, activation en espèces, prolongation, suspension, résiliation), utilisateurs (code, blocage, signalement), formules, annonces, fermes et journal d’audit lus depuis les services |
| 8 | Guides : catalogue adapté aux espèces et à l’âge des lots, lecteur avec sections et étapes, badge de vérification (vétérinaire ou norme) ; console : création, modification, publication et vérification ; progression gardée dans le navigateur (quiz et simulations pas encore côté serveur) |
| 9 | Incidents : signalement avec photo, prise en charge, liste de contrôle, discussion et clôture avec résultat, reliés au service santé |
| à venir | Finances et paie, guides, assistant IA, espace Open Numeric ; discussion et photos d’incident |

Le code du branchement est dans `src/lib/api/real/` (client HTTP, jetons, correspondances serveur ↔ écrans).

## Interface
- Barre latérale **rétractable** (bouton en haut, ou touche `[`), mémorisée ; le contenu occupe tout l'espace restant.
- Mode **clair** : bordures pleines bien marquées. Mode **sombre** : bordures pointillées (classe `keep-solid` pour garder un trait plein).
- Tout se règle par les variables CSS de `src/app/globals.css` (`--border`, `--sidebar-w`…).

## Comptes de démonstration (fausse API)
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
