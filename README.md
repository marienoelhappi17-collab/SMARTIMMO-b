# SmartImmo : API de gestion locative

API REST pour un bailleur qui gère ses bâtiments, ses logements, ses locataires, ses baux et ses loyers.
Express 5, TypeScript, Prisma 7, PostgreSQL, Zod, JWT, bcrypt, Nodemailer.

## Installation

```bash
npm install
cp .env.example .env        # puis compléter les valeurs
npx prisma migrate deploy
npm run seed
npm run dev
```

L'API écoute sur http://localhost:3005. `npm install` génère le client Prisma (script `postinstall`).
Les scripts : `npm run dev`, `npm run typecheck`, `npm run seed`.

## Variables d'environnement (`.env.example`)

| Variable | Rôle |
|---|---|
| PORT | Port de l'API (3005) |
| NODE_ENV | development ou production |
| DATABASE_URL | URL PostgreSQL |
| JWT_ACCESS_SECRET | Secret de l'access token |
| JWT_REFRESH_SECRET | Secret du refresh token (différent du précédent) |
| JWT_ACCESS_EXPIRES | Durée de l'access token (15m) |
| JWT_REFRESH_EXPIRES | Durée du refresh token (7d) |
| APP_URL | Adresse du frontend, utilisée dans les liens des e-mails |
| SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS | Serveur d'e-mail (facultatif en développement) |
| MAIL_FROM | Expéditeur des e-mails |

Générer un secret : `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

## E-mails

Les e-mails passent par Nodemailer. Sans `SMTP_HOST`, un compte de test **Ethereal** est créé automatiquement :
aucun message n'est réellement envoyé, et le lien d'aperçu s'affiche dans le terminal (`[MAIL] Aperçu : ...`).
Messages envoyés : vérification d'e-mail, mot de passe oublié, invitation du locataire, confirmation de paiement, rappel de loyer.

## Comptes de démonstration (mot de passe : `Password123!`)

| E-mail | Rôle | Remarque |
|---|---|---|
| bailleur@test.com | BAILLEUR | Deux bâtiments, trois baux, loyers payés, partiels et impayés |
| bailleur2@test.com | BAILLEUR | Aucun bien : sert à montrer le cloisonnement |
| locataire@test.com | LOCATAIRE | Sans fiche locataire |
| aicha@demo.test | LOCATAIRE | Compte lié à un bail : espace locataire en lecture seule |

## Règles métier

- **Cloisonnement** : un bailleur ne voit que ses biens. L'identifiant d'un bien d'un autre bailleur renvoie **404** (et non 403).
- **Un seul bail actif par logement**, garanti par un index unique partiel en base de données.
- **Bail transactionnel** : le logement passe à `OCCUPE`, le premier loyer (au prorata des jours restants) et la caution sont créés, ou rien n'est enregistré.
- **Loyer figé** à la signature du bail.
- **Génération des loyers** d'un mois : relançable sans doublon (contrainte unique bail, type, période).
- **Paiements** partiels ou complets, refusés au-delà du reste dû, enregistrés en transaction.
- **Résiliation** : le logement redevient libre, le solde de tout compte est calculé. L'historique des baux n'est jamais supprimé.
- Sécurité : mots de passe hachés (bcrypt), jetons à usage unique et expirables, réponses neutres pour ne pas révéler l'existence d'un compte.

## Routes

| Méthode | Route | Accès |
|---|---|---|
| POST | /api/auth/register | Public (rôle BAILLEUR uniquement) |
| POST | /api/auth/verify-email | Public |
| POST | /api/auth/resend-verification | Public |
| POST | /api/auth/login | Public (e-mail vérifié obligatoire) |
| POST | /api/auth/forgot-password | Public |
| POST | /api/auth/reset-password | Public |
| POST | /api/auth/accept-invite | Public (lien d'invitation) |
| POST | /api/auth/refresh-token | Public |
| POST | /api/auth/logout | Connecté |
| GET | /api/auth/me | Connecté |
| PATCH | /api/auth/password | Connecté |
| GET, POST | /api/buildings | BAILLEUR |
| GET, PATCH, DELETE | /api/buildings/:id | BAILLEUR (propriétaire) |
| GET, POST | /api/buildings/:id/units | BAILLEUR (propriétaire) |
| GET, PATCH, DELETE | /api/units/:id | BAILLEUR (propriétaire) |
| GET, POST | /api/tenants | BAILLEUR |
| GET, PATCH | /api/tenants/:id | BAILLEUR (propriétaire) |
| GET | /api/tenants/:id/situation | BAILLEUR (propriétaire) |
| POST | /api/tenants/:id/invite | BAILLEUR (propriétaire) |
| GET, POST | /api/leases | BAILLEUR |
| GET | /api/leases/:id | BAILLEUR (propriétaire) |
| POST | /api/leases/:id/terminate | BAILLEUR (propriétaire) |
| POST | /api/invoices/generate | BAILLEUR |
| GET | /api/invoices?periode=AAAA-MM | BAILLEUR |
| POST | /api/invoices/:id/payments | BAILLEUR (propriétaire) |
| POST | /api/invoices/:id/remind | BAILLEUR (propriétaire) |
| GET | /api/me/situation | LOCATAIRE (ses propres données) |

Le jeton est envoyé dans `Authorization: Bearer <token>`.

## Codes d'erreur

400 validation (Zod), 401 identifiants ou jeton invalide, 403 rôle insuffisant ou e-mail non vérifié, 404 ressource introuvable ou appartenant à un autre bailleur, 409 conflit (doublon, logement non libre, paiement supérieur au reste dû), 500 erreur interne (sans pile d'appels).

## Architecture

```
src/
├── config/        env, client Prisma
├── middlewares/   authenticate, authorize, validate, gestion des erreurs
├── utils/         jwt, mailer, AppError
└── modules/
    ├── auth/        inscription, connexion, jetons, e-mails
    ├── patrimoine/  bâtiments, logements, locataires, baux
    ├── billing/     loyers, paiements, situation du locataire
    └── test/        routes de démonstration des rôles
prisma/            schéma, migrations, seed
```

## Tests

Collection Postman fournie (`SmartImmo_v3.postman_collection.json`) : authentification, rôles, cloisonnement, baux, loyers et paiements.
