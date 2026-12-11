# GEMINI.md — Dialektos Web (Mémoire projet & Guide d'architecture)

Ce document est la **source de vérité technique et fonctionnelle** du projet **Dialektos Web**. Il permet à toute IA ou développeur reprenant le dépôt de comprendre immédiatement ce que fait l'application, toutes les fonctionnalités implémentées, la structure exacte des fichiers, les choix technologiques, les règles de design et les consignes à respecter pour la suite (Phases 3 à 6).

---

## 1. Ce que l'application fait

**Dialektos** est un SaaS B2B de suivi opérationnel et financier pour des cohortes d'apprenants d'anglais (salariés d'entreprises en Afrique, Europe, Amériques et Asie : BBVA, Siemens Energy, Schneider Electric, Samsung SDS, Orange MEA, MTN Group, OCP Group, Ecobank, TotalEnergies Africa, Capgemini, etc.).

L'application permet à l'équipe **L&D Operations / Staff** de :
- Suivre les apprenants inscrits, leur niveau CEFR (`A1`–`C2`), leur plan d'abonnement (`Booster`, `Booster+`, `CEP` ou plans personnalisés), leur pays, leur entreprise et leur statut (`Active`, `Paused`, `Churn`).
- Détecter immédiatement les abonnements arrivant à échéance (`Expiring ≤ 7d`) et les retards de paiement (`Expired -X days`), et envoyer des rappels par e-mail.
- Gérer les paiements en **1 versement** ou **2 échelonnements** (acompte + solde à payer à 30 jours ou date personnalisée) et enregistrer les **compléments d'abonnement** (`Completions`).
- Gérer le répertoire des **Teachers** (coordonnées avec indicatif pays, classes CEFR enseignées, moyens de paiement locaux `Cash`, `OM`, `MoMo`, `Wave`, `Djamo`, et apprenants assignés dynamiquement).
- Créer et modifier les **Subscription Plans** avec tarifs en **Francs CFA (`FCFA` / `XOF`)** et durées flexibles (`30`, `90`, `Custom`).
- Piloter la trésorerie et la croissance mensuelle dans **Finance** (revenus encaissés par mois ou plage de dates, comparaison période précédente, `Due Completions`, `Scheduled Renewals and Completions`, `Expired — Payment Overdue`) et consulter les indicateurs globaux dans **Dashboard**.

---

## 2. État d'avancement & Roadmap

- **Phases 0, 1, 2 (UI, domaine, logique métier & dépôt mock en mémoire)** : **Terminées**.
- **Phase 3 (Supabase Cloud `dialektos-dev` / `dialektos-prod`, migrations SQL, RLS, types générés, tests d'intégration)** : **À venir** (prête grâce à l'abstraction `src/lib/data/`).
- **Phase 4 (Auth Supabase SSR, rôles `admin / ops / teacher / learner`, invitations admin, portails `/teach` et `/me`)** : **À venir**.
- **Phase 5 (Landing page marketing `(marketing)/page.tsx`)** : **À venir**.
- **Phase 6 (Playwright E2E, durcissement sécurité, déploiement Vercel)** : **À venir**.

> **Important (données actuelles)** : L'application fonctionne actuellement avec un dépôt **mock en mémoire** attaché à `globalThis.__dialektosMockStore` (`src/lib/data/mock/`). Les créations, modifications, renouvellements, compléments et éditions de plans persistent pendant toute la session serveur Node, puis seront basculés vers Supabase via `src/lib/data/index.ts` en Phase 3 sans changer l'UI.

---

## 3. Toutes les fonctionnalités implémentées

### A. Navigation & En-tête (`AppHeader`)
- Logo officiel Dialektos en SVG vectoriel en haut à gauche : grand **`D`** bleu (`#002E9E`) avec découpe bulle de dialogue + pastille rouge (`#E11D24`).
- Navigation principale : **`Learners`**, **`Teachers`**, **`Plans`**, **`Finance`**, **`Dashboard`** (anciennement `Reports` ; `/reports` redirige vers `/dashboard`).
- Menu utilisateur (`Hannah Richter — L&D Operations`) avec accès à `/settings` et à `/_styleguide` (en dev uniquement).
- Menu mobile responsive (`< md`) avec tiroir de navigation.

### B. Onglet `Learners` (`/learners` & `/learners/[id]`)
- **URL = source de vérité** : `?q=&level=&plan=&country=&status=&renewal=&sort=name.asc&page=1&size=10`.
- **Statut par défaut = `Active`** : à l'arrivée sur `/learners`, seuls les apprenants `active` sont affichés. Cliquer sur `All learners` ou choisir `All statuses` passe explicitement `?status=all`.
- **Onglets / boutons de filtre rapide (sans compteurs chiffrés)** :
  - `All learners`, `Active`, `Paused`, `Churn`, **`Expiring ≤ 7d`** (`0..7` jours restants), **`Expired`** (`< 0` jours).
  - Tous ces boutons sont **mutuellement exclusifs** : cliquer sur `Expiring ≤ 7d` ou `Expired` désélectionne les onglets de statut ; cliquer sur un onglet de statut retire automatiquement `Expiring ≤ 7d` et `Expired`.
- **Filtres avancés (Desktop uniquement)** :
  - `Email or name` (recherche debouncée 300 ms, conservée sur mobile), `English level`, `Subscription plan`, `Country` (sélecteur avec recherche couvrant ~195 pays dont toute l'Afrique, l'Europe, pays francophones, anglophones et États-Unis), `Renewal`, `Status`.
  - **Sur mobile (`< md`)** : seules les pilules de filtre et la barre de recherche `Email or name` sont affichées (`hidden md:block` sur les listes déroulantes) ; les lignes passent en cartes empilées 2×2 lisibles.
- **Tableau triable & badges** :
  - Colonnes triables côté serveur : `Name`, `Email`, `English level`, `Subscription plan`, `Renewal`, `Country`, `Status`.
  - `LevelBadge` en police monospace (`A1 Beginner` … `C2 Proficient`).
  - `RenewalBadge` :
    - `> 7 days` : texte gris discret (`18 days left`).
    - `0..7 days` : pilule rouge avec horloge (`3 days left`, `1 day left`, `0 days left`).
    - `< 0 days` : pilule rouge avec horloge affichant le retard exact (`Expired -1 day`, `Expired -2 days`, `Expired -10 days`).
  - `CountryCell` : badge ISO-2 (`ES`, `FR`, `SN`, `CI`, `MA`, `NG`, `US`…) + nom du pays.
  - Pagination `10 / 25 / 50` lignes par page.
- **Ajout / Édition d'apprenant (`LearnerFormDrawer`)** :
  - Champs : Nom, Email, Niveau CEFR, Statut, Plan (avec prix FCFA), **Enrollment / Payment date** (`enrolledAt`), **Renewal date**, Pays (sélecteur avec recherche sur tous les pays), **Company en texte libre** (pas de dropdown), Teacher assigné, Notes.
  - **Options de paiement à l'inscription** :
    - **`Full payment`** (1 versement intégral) ;
    - **`2 installments`** : saisie du montant versé maintenant (`Amount paid now (FCFA)`), calcul automatique en direct du **`Remaining balance`** (`prix plan - montant payé`), et échéance du 2ᵉ versement (**`After 30 days`** ou **`Custom date`**).
- **Menu d'actions `…` (`RowActions`) & Fiche `/learners/[id]`** :
  - `View profile`, `Edit learner`.
  - **`Send mail`** (sous-menu dans `RowActions` et bouton menu sur `/learners/[id]`) :
    - **`Send payment reminder`** : ouvre `mailto:` avec un e-mail déjà rédigé reprenant automatiquement le prénom/nom, le plan et la date de renouvellement de l'apprenant (+ action toast `Open in Gmail`).
    - **`Send custom email`** : ouvre `SendEmailDialog` avec éditeur sujet/corps, modèle de rappel optionnel, et ouverture directe dans **Gmail** ou l'application **Mail**.
  - `Reactivate` / `Pause learner` / `Mark as churn`.
  - **`Record completion`** (affiché si `pendingCompletionFcfa > 0`) : ouvre `RecordCompletionDialog` pour solder le 2ᵉ échelonnement à une date choisie.
  - **`Renew subscription`** : ouvre `RenewSubscriptionDialog` permettant de choisir le plan (`Booster`, `Booster+`, `CEP`, etc.), la date de paiement (`startDate`), la durée (**`30 days`**, **`90 days`**, **`180 days`** ou **`Custom`**), et le mode de paiement (`Full` ou `2 installments`).
  - `Delete learner` avec dialogue de confirmation.
- **Export Excel (`.xlsx`)** :
  - Bouton **`Export Excel`** (côté client via `fetch` + `Blob` `.xlsx` avec nom garanti ; côté serveur `GET /api/learners/export` via `exceljs`) respectant les filtres et le tri actifs, avec en-têtes `Content-Disposition` RFC 5987, `Content-Length`, `X-Content-Type-Options: nosniff` et **neutralisation des injections de formules** (`=`, `+`, `-`, `@`, `\t`, `\r` préfixés par `'`).

### C. Onglet `Teachers` (`/teachers` & `/teachers/[id]`)
- **Liste `/teachers`** dans le même langage visuel que `Learners` :
  - Statut par défaut sur `Active` ; onglets `All teachers`, `Active`, `Churn`.
  - Colonnes : **Name**, **Email**, **Phone** (indicatif pays + numéro), **Status** (`Active` / `Churn`), **Actions** (`View profile`, `Edit teacher`, `Reactivate`, `Mark as churn`, `Remove`).
  - **Vue mobile (`< md`)** : listes déroulantes masquées (`hidden md:block`), uniquement onglets statut + recherche `Name, email, or phone`, et cartes empilées avec lien `tel:`, classes et moyens de paiement.
- **Profil enseignant `/teachers/[id]`** :
  - **Classes Taught (CEFR)** : sélection multiple `A1` à `C2` avec bouton d'enregistrement dédié (**`Save classes`**).
  - **Payment Methods & Payout Numbers** (`Cash`, `OM`, `MoMo`, `Wave`, `Djamo`) :
    - Les moyens existants sont **verrouillés par défaut** (lecture seule) pour éviter les modifications accidentelles.
    - Bouton **`Edit payment method`** par carte pour déverrouiller et modifier son numéro (avec `Save payment method` / `Cancel`).
    - Bouton distinct **`Add payment method`** pour ajouter un nouveau moyen et son numéro dédié.
  - **Assigned Learners** : calculé **dynamiquement** selon `teacher.classesTaught` (`teacher.classesTaught.includes(learner.englishLevel)`). Toute modification des classes enseignées met immédiatement à jour la liste et le nombre d'apprenants assignés.

### D. Onglet `Plans` (`/plans`)
- Plans initiaux en **Francs CFA (`FCFA` / `XOF`)** :
  - **`Booster`** : `75 000 FCFA / 30 days` — `4 live calls per month`.
  - **`Booster+`** : `135 000 FCFA / 30 days` — `8 live calls per month`.
  - **`CEP`** : `250 000 FCFA / 30 days` — `4 live calls per month`.
- **`Add plan`** & **`Edit plan`** (`PlanFormDrawer`) : modification du nom, du prix en `FCFA`, de la durée (**`30 days`**, **`90 days`**, ou **`Custom`** manuel de 1 à 730 jours), du nombre d'appels/mois (`calls`), de la description et du statut actif/archivé. Les changements se répercutent immédiatement dans `Learners`, `Renew subscription`, `Finance` et `Dashboard`.

### E. Onglet `Finance` (`/finance`)
- **Filtres par période** : sélecteur de mois (`March 2026`, `December 2026`, `Full Year`…), plage libre **`From date` / `To date`**, **`Transaction type`** (`All transactions`, `New enrollments`, `Renewals`, `Completions`), et **`Subscription plan`**.
- **6 cartes KPI** :
  1. **Collected Revenue** (somme réellement encaissée sur la période + variation `%` par rapport à la période précédente).
  2. **New Enrollments** (montant encaissé + nombre d'inscriptions sur la période).
  3. **Paid Renewals** (montant encaissé des renouvellements et compléments + compteurs).
  4. **Due Completions** *(remplace Avg. Transaction)* : montant restant à solder (`remainingAmountFcfa`) et nombre d'apprenants dont l'échéance du 2ᵉ versement tombe sur la période.
  5. **Due Renewals** : montant attendu des renouvellements non expirés prévus sur la période.
  6. **Expired (Unpaid)** : montant total des renouvellements et 2ᵉ échelonnements déjà expirés (`daysLeft < 0`) sur la période et non payés.
- **Panneaux opérationnels** :
  - **`Scheduled Renewals and Completions`** : regroupe les réabonnements à venir et les compléments d'échelonnement dus sur la période (avec bouton **`Settle`** pour encaisser un complément).
  - **`Expired — Payment Overdue`** : liste les retards de renouvellement et de complément sur la période avec boutons **`Settle`** et **`Remind`** (envoi direct du rappel de paiement).
- **Graphique mensuel interactif** (cliquer sur un mois filtre la période sur ce mois), **répartition par plan** et **registre des transactions encaissées**.

### F. Onglet `Dashboard` (`/dashboard`)
- Vue globale des effectifs (`All learners`, `Active`, `Paused`, `Churn`, `Expiring ≤ 7 days`), distribution CEFR (`A1`–`C2`) et répartition par plan (`Booster`, `Booster+`, `CEP`…).

---

## 4. Structure des fichiers

```text
Dialektos Web/
├── GEMINI.md                          # Ce guide de référence projet
├── package.json                       # Scripts & dépendances
├── tailwind.config.ts                 # Tokens design (brand #0B1F4D, surface, polices)
├── tsconfig.json                      # TypeScript strict + alias @/*
├── vitest.config.ts                   # Configuration tests unitaires Vitest + jsdom
├── .prettierrc                        # Formatage Prettier + Tailwind plugin
├── src/
│   ├── app/
│   │   ├── globals.css                # Base Tailwind, focus-visible, overscroll modal
│   │   ├── layout.tsx                 # RootLayout (Inter, JetBrains_Mono, Toaster Sonner)
│   │   ├── page.tsx                   # Redirection / -> /learners
│   │   ├── not-found.tsx              # Page 404
│   │   ├── %5Fstyleguide/page.tsx     # Styleguide UI (dev uniquement, /_styleguide)
│   │   ├── api/learners/export/route.ts # Route Handler export .xlsx
│   │   └── (staff)/
│   │       ├── layout.tsx             # Shell staff (AppHeader + main max-w-[1280px])
│   │       ├── learners/
│   │       │   ├── page.tsx           # Liste Learners (Server Component)
│   │       │   ├── actions.ts         # Server Actions Learners (CRUD, statut, renew, completion)
│   │       │   ├── loading.tsx        # Skeletons de chargement
│   │       │   ├── error.tsx          # Error boundary
│   │       │   └── [id]/page.tsx      # Fiche apprenant
│   │       ├── teachers/
│   │       │   ├── page.tsx           # Liste Teachers
│   │       │   ├── actions.ts         # Server Actions Teachers (CRUD, classes, paiements, statut)
│   │       │   └── [id]/page.tsx      # Profil enseignant
│   │       ├── plans/
│   │       │   ├── page.tsx           # Gestion des plans en FCFA
│   │       │   └── actions.ts         # Server Actions Plans (create, update, updatePrice)
│   │       ├── finance/
│   │       │   ├── page.tsx           # Suivi financier par période
│   │       │   └── loading.tsx        # Skeleton Finance
│   │       ├── dashboard/page.tsx     # KPIs globaux & répartitions
│   │       ├── reports/page.tsx       # Redirection /reports -> /dashboard
│   │       └── settings/page.tsx      # Profil ops / paramètres (préparé Phase 4)
│   ├── components/
│   │   ├── ui/                        # Primitives réutilisables (Avatar, Badge, Button, Dialog, Drawer, DropdownMenu, EmptyState, Input, Pagination, Select, Skeleton, Table)
│   │   ├── layout/                    # AppHeader (logo D + nav), PageHeader
│   │   ├── learners/                  # CountryCell, CountrySelect, LearnerDetailView, LearnerFormDrawer, LearnersFilters, LearnersTable, LearnersWorkspace, LevelBadge, RecordCompletionDialog, RenewSubscriptionDialog, RenewalBadge, RowActions, SendEmailDialog, StatusBadge, StatusTabs
│   │   ├── teachers/                  # TeacherDetailView, TeacherFormDrawer, TeacherRowActions, TeacherStatusBadge, TeachersFilters, TeachersTable, TeachersWorkspace
│   │   ├── plans/                     # PlanFormDrawer, PlansManager
│   │   └── finance/                   # FinanceWorkspace
│   ├── hooks/
│   │   └── use-update-search-params.ts # Synchronisation filtres/tri/pagination <-> URL
│   └── lib/
│       ├── utils.ts                   # cn(), getInitials()
│       ├── domain/                    # cefr.ts, countries.ts, payment-methods.ts, phone-codes.ts, renewal.ts (Europe/Paris), status.ts
│       ├── validation/                # Schémas Zod (filters.ts, finance.ts, learner.ts, plan.ts, teacher.ts)
│       ├── email/learner-mail.ts      # Génération drafts + liens mailto: & Gmail compose
│       ├── export/learners-excel.ts   # Génération ExcelJS + sanitisation formules
│       └── data/
│           ├── types.ts               # Contrats & interfaces Repository
│           ├── index.ts               # Fabriques getLearnerRepository / getTeacherRepository / getFinanceRepository
│           └── mock/                  # seed.ts + implémentations en mémoire (globalThis.__dialektosMockStore)
└── tests/
    ├── setup.ts
    └── unit/                          # 8 fichiers, 31 tests (components, domain, email, export, finance-and-plans, repository, teachers, validation)
```

---

## 5. Technologies & environnement technique

- **Framework** : Next.js `14.2.35` (App Router, Server Components, Server Actions), React `18`, TypeScript `5` (`strict: true`).
- **Styling & UI** : Tailwind CSS `3.4.1`, `clsx`, `tailwind-merge`, Radix UI (`@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-select`), `lucide-react`, `sonner` (toasts).
- **Formulaires & Validation** : `react-hook-form` `7.54.2`, `@hookform/resolvers`, `zod` `3.24+`.
- **Dates & Export** : `date-fns` `4.x`, `date-fns-tz` (fuseau de référence `Europe/Paris`), `exceljs` `4.4.0`.
- **Tests & Qualité** : Vitest `2.1.x`, Testing Library (`@testing-library/react`, `@testing-library/jest-dom`), `jsdom`, ESLint (`eslint-config-next`), Prettier + `prettier-plugin-tailwindcss`.
- **Spécificités Windows du poste** :
  - Node.js `v26.14.0` installé via `winget`.
  - L'exécution des scripts `.ps1` étant désactivée par la stratégie PowerShell locale, **toujours utiliser `npm.cmd` et `npx.cmd`** (ex. `npm.cmd run dev`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run test`, `npm.cmd run build`).
  - Sur ce réseau, préférer `NODE_OPTIONS="--dns-result-order=ipv4first"` lors d'installations `npm.cmd install`.
  - Éviter d'exécuter `npm.cmd run build` pendant qu'un `next dev` tourne sur `.next` (arrêter le serveur dev avant le build, puis le relancer).

---

## 6. Décisions de design & instructions pour un futur modèle IA

### Identité visuelle & Design Tokens
- **Langue** : Interface et code **100 % en anglais** ; échanges avec l'utilisateur **en français**.
- **Palette** (`tailwind.config.ts` & `globals.css`) :
  - Primaire (`brand`) : Navy `#0B1F4D` (hover `#142E6B`, soft `#E8EEF8`).
  - Logo SVG : `#002E9E` (lettre `D` avec bulle) + point rouge `#E11D24`.
  - Fonds : toile `#F6F7FA` (`surface-canvas`), cartes `#FFFFFF`, bordures `slate-200` (`#E2E8F0`), ombres douces `shadow-card`.
  - Statuts : `Active` vert émeraude (`emerald-50/700`), `Paused` ambre (`amber-50/700`), `Churn` & renouvellements urgents/expirés rouge rose (`rose-50/700`).
- **Typographie** : `Inter` (`--font-inter`) pour l'UI générale et `JetBrains Mono` (`--font-jetbrains-mono`) pour les badges CEFR (`B2 Upper-Int`), jours restants (`3 days left`, `Expired -2 days`), indicatifs téléphoniques, montants `FCFA` et dates ISO.
- **Devise & vocabulaire métier** :
  - Tarifs exclusivement en **Francs CFA (`FCFA` / `XOF`)**, formatés avec séparateur français (`75 000 FCFA`).
  - Les séances sont appelées **`calls`** (et non `sessions`) dans l'UI : `Booster` (`4 calls/mo`), `Booster+` (`8 calls/mo`), `CEP` (`4 calls/mo`).

### Règles d'architecture & comportement à préserver impérativement
1. **URL = source de vérité** : Ne jamais stocker les filtres/tri/pagination de listes uniquement en state React local. Toujours passer par `useUpdateSearchParams` + `searchParams` côté Server Component.
2. **Défauts des listes** : `/learners` et `/teachers` s'ouvrent par défaut sur `status = "active"` ; cliquer sur `All learners` / `All teachers` écrit explicitement `?status=all`.
3. **Onglets statut propres & mutuellement exclusifs** : Ne pas remettre de compteurs chiffrés sur les boutons de statut de `/learners` (les chiffres vivent dans `/dashboard` et `/finance`). Garder `Expiring ≤ 7d` et `Expired` mutuellement exclusifs avec `All learners / Active / Paused / Churn`.
4. **Responsive mobile (`< md`)** : Sur `/learners` et `/teachers`, conserver les listes déroulantes masquées en mobile (`hidden md:block`), garder `Expiring ≤ 7d` et `Expired` dans le même conteneur flex (`contents md:flex`) sur mobile, et soigner les cartes empilées.
5. **Entreprise en texte libre** : Ne jamais transformer le champ Company d'un apprenant en dropdown fermé.
6. **Sécurité des moyens de paiement Teacher** : Sur `/teachers/[id]`, les moyens de paiement existants doivent rester verrouillés par défaut et nécessiter un clic explicite sur `Edit payment method` (ou `Add payment method`) pour être modifiés, avec des boutons de sauvegarde séparés pour les classes (`Save classes`) et pour les paiements.
7. **Couche d'accès aux données abstraite** : Toujours passer par les interfaces dans `src/lib/data/types.ts` et les fabriques `src/lib/data/index.ts`. En Phase 3 (Supabase), implémenter `src/lib/data/supabase/*` derrière les mêmes interfaces sans casser les Server Actions ni l'UI, et activer la RLS sur toutes les tables (`admin`, `ops`, `teacher`, `learner`) sans Docker (`supabase link` + `supabase db push`).
8. **Sécurité & Vérification systématique** :
   - Validation Zod client + serveur sur toutes les Server Actions.
   - Sanitisation anti-injection de formules dans l'export Excel (`= + - @ \t \r`).
   - Après toute modification, exécuter et vérifier 0 erreur / 0 warning sur :
     `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run test` et `npm.cmd run build`.
