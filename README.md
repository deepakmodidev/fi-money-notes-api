# Notes API

Multi-user notes backend with JWT auth, ownership-scoped CRUD, and note sharing.

Built for the Fi Money Engineering Internship assignment.

## Stack

- **Node.js + Express** — REST framework
- **PostgreSQL (Neon)** — data store
- **bcryptjs** — password hashing
- **jsonwebtoken** — JWT issuance / verification
- **zod** — request validation

## Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/register` | — | Create a new user |
| POST | `/login` | — | Exchange credentials for a JWT |
| GET | `/notes` | Bearer | List notes the user can access (owned + shared) |
| GET | `/notes/{id}` | Bearer | Fetch a specific accessible note |
| POST | `/notes` | Bearer | Create a note |
| PUT | `/notes/{id}` | Bearer | Update a note (owner only) |
| DELETE | `/notes/{id}` | Bearer | Delete a note (owner only) |
| POST | `/notes/{id}/share` | Bearer | Share a note with another user by email |
| GET | `/notes/trash` | Bearer | **(custom)** List soft-deleted notes (owner only) |
| POST | `/notes/{id}/restore` | Bearer | **(custom)** Restore a note from trash |
| GET | `/notes/{id}/history` | Bearer | **(custom)** Version history (owner only) |
| POST | `/notes/{id}/restore/{version}` | Bearer | **(custom)** Revert to a prior version |
| GET | `/about` | — | Author info + custom features |
| GET | `/openapi.json` | — | OpenAPI 3.0 specification |

## Custom features

### Note Versioning
Every `POST /notes` seeds version 1, and every `PUT /notes/{id}` snapshots the new state as the next version. History is preserved indefinitely (cap retention if scaling).

- `GET /notes/{id}/history` — newest first, owner only
- `POST /notes/{id}/restore/{version}` — reverts content to that version, creates a new version entry so the revert itself is auditable

### Soft Delete + Trash
`DELETE /notes/{id}` sets `deleted_at` instead of removing the row. Trashed notes are excluded from `GET /notes`, `GET /notes/{id}`, sharing, and updates.

- `GET /notes/trash` — list trashed notes (owner only)
- `POST /notes/{id}/restore` — un-trash

## Local development

### Prerequisites
- Node.js 18+
- A Postgres database (Neon free tier recommended)

### Setup

```bash
npm install
cp .env.example .env
# Fill in DATABASE_URL and JWT_SECRET in .env
npm start
```

The server creates the schema (users, notes, note_shares) on startup if it does not exist.

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string (Neon URL with `?sslmode=require`) |
| `JWT_SECRET` | yes | Secret used to sign JWTs |
| `JWT_EXPIRES_IN` | no | Token lifetime (default `7d`) |
| `PORT` | no | HTTP port (default `3000`; Render sets this automatically) |

Generate a strong JWT secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Deployment (Render.com)

1. Push this repo to GitHub.
2. On Render: **New → Web Service** → connect the repo.
3. Render reads `render.yaml` and pre-fills:
   - Build: `npm install`
   - Start: `npm start`
4. Add environment variables in the Render dashboard:
   - `DATABASE_URL` — your Neon connection string
   - `JWT_SECRET` — a random secret
5. Deploy. The schema initializes automatically on first boot.

## Design notes

- **Auth**: bcrypt for password hashing (10 rounds, salt embedded in hash); JWTs signed with `HS256`, payload is `{ sub: userId }`.
- **Ownership vs sharing**: `notes.owner_id` enforces ownership; `note_shares` is a join table granting read access. Only owners can update/delete/share.
- **Email enumeration**: `/login` returns the same `401` message whether the email is unknown or the password is wrong.
- **404 vs 403**: notes return `404` if the ID is missing entirely, `403` if the note exists but the user has no access — keeps error semantics honest.
- **UUID validation**: invalid path UUIDs return `404` instead of letting Postgres throw a type error.
- **Idempotent sharing**: re-sharing a note with the same user returns `200` without duplicate rows (`ON CONFLICT DO NOTHING`).
- **No ORM**: raw `pg` keeps the surface small and the SQL explicit.

## Project structure

```
src/
├── server.js           # entry: init schema + listen
├── app.js              # express wiring + error handlers
├── config.js           # env loading + validation
├── db.js               # pg pool + initSchema()
├── openapi.js          # OpenAPI 3.0 spec
├── validators.js       # zod request schemas
├── auth/
│   ├── password.js     # bcrypt hash/verify
│   ├── jwt.js          # sign/verify
│   └── middleware.js   # requireAuth (extracts req.userId)
└── routes/
    ├── auth.routes.js  # /register, /login
    ├── notes.routes.js # /notes CRUD + share
    └── meta.routes.js  # /about, /openapi.json
```

## Author

**Deepak Modi** — deepakmodi8676@gmail.com
