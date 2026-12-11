# Workflow Automation — Technical Documentation

## 1. Architecture Overview

Workflow Automation is a modular monolith with three runtime layers:

```text
Angular 20 frontend
       │
       │ HTTP /api with credentials
       ▼
Express 5 + TypeScript backend
       │
       ├── GitHub OAuth + MongoDB sessions
       ├── User-scoped Zap CRUD
       ├── GitHub webhook verification and idempotency
       ├── Octokit GitHub actions
       ├── Discord and Slack Incoming Webhooks
       └── Optional Groq Copilot
       ▼
MongoDB 8 + Mongoose 8
```

Supporting services:

| Service | Purpose |
| --- | --- |
| `mongo` | MongoDB 8 with persistent volume and healthcheck. |
| `mongo-express` | Authenticated MongoDB administration UI on port 8081. |
| `server` | Express API on port 3000 with Swagger UI. |
| `client` | Angular development server on port 4200 with `/api` proxy. |
| `tunnel` | Optional Cloudflare Quick Tunnel for public GitHub webhooks. |

The application is not a microservice system. It deliberately keeps one Express backend, one Angular frontend, and one MongoDB database.

## 2. Runtime and Development Flow

### Browser Authentication and CRUD

```text
Browser → Angular → /api proxy → Express session middleware → MongoDB users/sessions/zaps
```

- Angular uses HTTP cookies with credentials.
- `express-session` stores sessions in MongoDB through `connect-mongo`.
- `requireAuth` loads the session user and attaches it to `request.authUser`.
- Zap queries derive `userId` from the session, never from request input.

### GitHub Event Execution

```text
GitHub repository
  → POST /api/webhooks/github through Cloudflare Tunnel
  → express.raw({ type: 'application/json', limit: '1mb' })
  → HMAC SHA-256 verification with constant-time comparison
  → event/action filtering
  → unique WebhookEvent reservation
  → active Zap lookup by exact repository
  → GitHub, Discord, or Slack action execution
  → WebhookEvent status update
```

The webhook route is registered **before** the general JSON parser so the signature is calculated over the exact received bytes.

### Copilot Flow

```text
Angular prompt → authenticated /api/copilot/zap-draft
  → Zod prompt validation
  → Groq OpenAI-compatible chat completion
  → JSON extraction and parsing
  → strict Zap schema validation
  → inactive draft returned to Angular
  → user edits and explicitly saves/activates
```

No `ZapModel.create` is called during draft generation.

## 3. Data Model

### `users`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | User identifier used by Zaps. |
| `githubId` | String, unique | GitHub account ID. |
| `username` | String | GitHub login. |
| `avatarUrl` | String, optional | GitHub avatar URL. |
| `accessTokenEncrypted` | String | AES-256-GCM encrypted token, excluded from default queries. |
| `createdAt` / `updatedAt` | Date | Mongoose timestamps. |

### `zaps`

| Field | Type | Notes |
| --- | --- | --- |
| `userId` | ObjectId ref `User` | Required owner and isolation key. |
| `name` | String | Required, trimmed, maximum 100 characters. |
| `status` | `active` or `inactive` | Controls webhook execution. |
| `trigger` | Embedded object | GitHub app/event/config. |
| `action` | Embedded object | GitHub, Discord, or Slack variant. |
| `createdAt` / `updatedAt` | Date | Mongoose timestamps. |

Supported trigger:

```ts
{
  app: 'github',
  event: 'pull_request.opened',
  config: {
    repository: 'owner/repository'
  }
}
```

Supported actions:

```ts
// GitHub
{
  app: 'github',
  event: 'pull_request.create_comment',
  config: {
    commentTemplate: string
  }
}

// Discord
{
  app: 'discord',
  event: 'discord.post_message',
  config: {
    commentTemplate: string,
    webhookUrlEncrypted: string
  }
}

// Slack
{
  app: 'slack',
  event: 'slack.post_message',
  config: {
    commentTemplate: string,
    webhookUrlEncrypted: string
  }
}
```

Responses never include `webhookUrl` or `webhookUrlEncrypted`; Discord/Slack responses expose only `hasWebhookUrl`.

### `webhookevents`

| Field | Type | Notes |
| --- | --- | --- |
| `deliveryId` | String, unique | `X-GitHub-Delivery` value used for idempotency. |
| `repository` | String | `payload.repository.full_name` or `unknown`. |
| `event` | String | GitHub event header, such as `pull_request`. |
| `action` | String, optional | Usually `opened`. |
| `status` | `processed`, `ignored`, or `failed` | Final processing state. |
| `createdAt` | Date | Reservation timestamp. |

A delivery is initially reserved as `failed` and updated after processing. This prevents two concurrent deliveries from both executing an action.

### `sessions`

Managed by `connect-mongo` with a seven-day TTL. Session data includes `userId` and the OAuth `state` during login. GitHub tokens are not stored in sessions.

## 4. API Reference

All routes are prefixed with `/api`.

### Authentication

| Method | Route | Auth | Description and responses |
| --- | --- | --- | --- |
| `GET` | `/auth/github` | Public | Starts OAuth, stores a random state in the session, and redirects to GitHub. |
| `GET` | `/auth/github/callback` | Public, state required | Validates `state`, exchanges the code, retrieves the GitHub profile, encrypts the token, creates/updates the user, regenerates the session, and redirects to `/dashboard`. Invalid state returns to Login with an error. |
| `GET` | `/auth/me` | Session | Returns `{ id, githubId, username, avatarUrl }` with no token. Returns **401** without a valid session. |
| `POST` | `/auth/logout` | Session | Destroys the session and clears `workflow.sid`. Returns **204**. |

OAuth scopes:

```text
read:user public_repo
```

Private repositories would require a separate scope decision and implementation.

### Zap CRUD

| Method | Route | Auth | Behavior |
| --- | --- | --- | --- |
| `GET` | `/zaps` | Session | Lists only Zaps with `userId` from the session, sorted by `createdAt` descending. |
| `POST` | `/zaps` | Session | Validates and creates a user-owned Zap. Defaults to inactive GitHub trigger/action. Returns **201** with a safe response. |
| `GET` | `/zaps/:id` | Session | Reads a Zap only if `_id` and `userId` match. Returns **404** for missing or foreign Zaps. |
| `PATCH` | `/zaps/:id` | Session | Applies a partial, validated update. Returns **400** for invalid data, **404** for missing/foreign Zaps, or **409** for concurrent changes. |
| `DELETE` | `/zaps/:id` | Session | Deletes only an owned Zap. Returns **204**, or **404** for missing/foreign Zaps. |

Ownership rules:

- `userId` always comes from the server-side session.
- A browser-provided `userId` is rejected by strict Zod schemas.
- Every read/update/delete uses `{ _id, userId }`.
- Responses expose only the fields needed by Angular, not ownership internals or encrypted URLs.

Validation rules:

- Name is required, trimmed, and limited to 100 characters.
- Status must be `active` or `inactive`.
- Repository must match `owner/repository`.
- `owner/repository` cannot be active.
- GitHub comment templates are limited to 10,000 characters.
- Discord and Slack templates are limited to 2,000 characters.
- Discord requires an official HTTPS Discord webhook URL.
- Slack requires an official HTTPS `hooks.slack.com/services/...` URL.
- Blank or omitted webhook URLs in a PATCH preserve the existing encrypted secret.
- Switching applications without a required new secret returns **400**.

### GitHub connection status

| Method | Route | Auth | Behavior |
| --- | --- | --- | --- |
| `GET` | `/github/status` | Session | Calls `GET /user` with the decrypted token and returns `{ "status": "connected" }`, `{ "status": "token_expired" }`, or `{ "status": "not_configured" }`. Other failures return **502**. |

No access token or encrypted token is included in the response.

### Copilot

| Method | Route | Auth | Behavior |
| --- | --- | --- | --- |
| `POST` | `/copilot/zap-draft` | Session | Generates a structured inactive draft from natural language. |

Request example:

```json
{
  "prompt": "When a pull request is opened, comment thanks"
}
```

Processing rules:

- Prompt is trimmed and must contain 5–1000 characters.
- Groq `openai/gpt-oss-120b` is called with JSON response format and a 20-second timeout.
- The model must return a valid Zap JSON object.
- Output is validated against `zapCreateSchema`.
- Status is forced to `inactive`.
- Non-GitHub actions are rejected with **502** and the generic message `AI returned an invalid draft`.
- No Zap is saved or activated by the endpoint.
- Missing `GROQ_API_KEY` returns **503** without affecting other routes.
- Rate limit: **5 requests per user per minute**, with **429** and `Retry-After` afterward.
- Completion is capped at **600 tokens**.
- Provider, parsing, validation, and network failures use sanitized errors without raw prompts, tokens, or response bodies.

Response example:

```json
{
  "draft": {
    "name": "Thank contributors",
    "status": "inactive",
    "trigger": {
      "app": "github",
      "event": "pull_request.opened",
      "config": { "repository": "yahyadev10/zap-webhook-demo" }
    },
    "action": {
      "app": "github",
      "event": "pull_request.create_comment",
      "config": { "commentTemplate": "Thanks for opening this PR!" }
    }
  }
}
```

### GitHub webhook

| Method | Route | Auth | Behavior |
| --- | --- | --- | --- |
| `POST` | `/webhooks/github` | HMAC only, no browser session | Verifies and processes GitHub deliveries. |

Required headers:

```text
X-Hub-Signature-256: sha256=<64 hex characters>
X-GitHub-Event: pull_request
X-GitHub-Delivery: <delivery GUID>
```

Processing steps:

1. Require a raw JSON `Buffer`.
2. Validate `X-Hub-Signature-256` with `GITHUB_WEBHOOK_SECRET`.
3. Reject missing or invalid signatures with **401**.
4. Require event and delivery headers with **400** when missing.
5. Parse JSON and validate the payload shape with Zod.
6. Process only `pull_request` with `action === 'opened'`.
7. Reserve the delivery ID with a unique index. Existing IDs return **duplicate**.
8. Extract `repository.full_name` and `pull_request.number`.
9. Find active Zaps matching the exact repository.
10. Execute the configured actions with a 10-second timeout.
11. Store `processed`, `ignored`, or `failed` and return a safe result.

Responses:

| Status | Meaning |
| --- | --- |
| `processed` | At least one action completed and the delivery was recorded. |
| `ignored` | Unsupported event/action or no active matching Zap. |
| `duplicate` | The delivery ID was already recorded; no new action is executed. |
| `failed` | An upstream or processing error occurred. |

Additional constraints:

- Bodies larger than 1 MiB return **413**.
- Invalid signatures never create a delivery or execute an action.
- Failed deliveries are not automatically retried.
- GitHub comments use `POST /repos/{owner}/{repo}/issues/{issue_number}/comments` on the exact PR number.
- Discord receives `{ "content": "message text" }` through its encrypted Incoming Webhook URL.
- Slack receives `{ "text": "message text" }` through its encrypted Incoming Webhook URL.

### Health

| Method | Route | Auth | Behavior |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Returns `status`, `database`, and `timestamp`; **200** when connected, **503** when disconnected. |

Example:

```json
{
  "status": "healthy",
  "database": "connected",
  "timestamp": "2026-12-11T12:00:00.000Z"
}
```

## 5. Security Implementation

### OAuth and Sessions

- Random single-use OAuth `state` is stored in the session before redirecting to GitHub.
- State comparison uses a constant-time comparison where appropriate.
- Successful login regenerates the session ID to prevent fixation.
- Sessions are persisted in MongoDB with a seven-day expiry.
- Cookies are `httpOnly`, `sameSite=lax`, and `secure` in production.
- CORS is limited to `FRONTEND_URL` and allows credentials.
- `/api/auth/me` returns only public profile fields.

### Token and Secret Protection

- GitHub access tokens and Discord/Slack webhook URLs are encrypted with AES-256-GCM.
- Random initialization vectors are generated for every encryption.
- Encrypted GitHub tokens are excluded from default user queries.
- API responses never return plaintext or encrypted secrets.
- Logs never include tokens, OAuth secrets, webhook secrets, session secrets, or encryption keys.
- Error messages are sanitized and do not include raw provider responses.
- Angular never stores GitHub tokens in `localStorage`.

### Ownership and Input Validation

- `requireAuth` verifies the session user before protected routes.
- Strict Zod schemas reject unexpected fields and unsupported applications.
- Every Zap operation uses the authenticated session `userId`.
- Foreign Zap access returns **404** rather than revealing resource existence.
- Configuration and secret changes include optimistic preconditions where necessary; concurrent modifications return **409**.

### Webhook Verification and Idempotency

- Signature verification uses the exact raw request body and constant-time HMAC comparison.
- GitHub delivery IDs are reserved before action execution with a unique index.
- Duplicate deliveries return `duplicate` without publishing again.
- A failure after comment creation but before success recording can require manual inspection; this is not an exactly-once delivery system.

## 6. Docker and Environment Configuration

### Required Variables

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Usually `development` locally. |
| `PORT` | Host port for Express, default 3000. |
| `FRONTEND_URL` | Angular origin for CORS, default `http://localhost:4200`. |
| `MONGODB_URI` | Docker-network MongoDB URI, default `mongodb://mongo:27017/workflow_automation`. |
| `MONGO_EXPRESS_USERNAME` | Mongo Express basic-auth username. |
| `MONGO_EXPRESS_PASSWORD` | Mongo Express basic-auth password; change locally. |
| `GITHUB_CLIENT_ID` | OAuth App client ID. |
| `GITHUB_CLIENT_SECRET` | OAuth App client secret. |
| `GITHUB_CALLBACK_URL` | OAuth callback URL, default `http://localhost:3000/api/auth/github/callback`. |
| `GITHUB_WEBHOOK_SECRET` | Shared secret for GitHub HMAC verification. |
| `SESSION_SECRET` | Session cookie signing secret; at least 32 characters. |
| `TOKEN_ENCRYPTION_KEY` | Base64-encoded 32-byte AES key. |
| `GROQ_API_KEY` | Optional Groq key for Copilot; empty disables only Copilot. |

The `.env.example` file deliberately leaves secret values empty. Never commit `.env`.

Generate independent secrets with:

```bash
docker run --rm node:22-bookworm-slim node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Run it once for each of `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, and `GITHUB_WEBHOOK_SECRET`.

### Compose Services and Ports

| Service | Port | Notes |
| --- | --- | --- |
| Angular | `127.0.0.1:4200` | Development server with `/api` proxy to `server:3000`. |
| Express | `127.0.0.1:3000` | API and Swagger UI. |
| MongoDB | `127.0.0.1:27017` | Persistent `mongo_data` volume. |
| Mongo Express | `127.0.0.1:8081` | Basic authentication required. |
| Cloudflare Tunnel | No host port | Optional profile `tunnel` for public webhooks. |

The backend uses `mongodb://mongo:27017/...` inside Docker, not `localhost`. The browser calls Express through the Angular proxy.

### Volumes

- `mongo_data`: MongoDB data persists across restarts.
- `server_node_modules`: backend dependencies.
- `client_node_modules`: frontend dependencies.

Development containers run `npm install` on startup and then start the TypeScript development servers. Nothing needs to be installed with npm on the host.

## 7. Local Setup Options

### Manual Setup

```bash
cp .env.example .env
# Fill .env with OAuth credentials and generated secrets
docker compose up --build -d
docker compose ps
```

### Optional `setup-local.sh`

The included Bash script supports macOS, Linux, and Git Bash/WSL:

```bash
./setup-local.sh
```

To also start Cloudflare Tunnel:

```bash
./setup-local.sh --with-tunnel
```

Script guarantees:

- `.env` is created only when missing.
- Existing secrets are preserved.
- Missing secrets are generated inside a Node 22 Docker container.
- OAuth placeholders trigger interactive credential input.
- Secret values are not printed.
- Docker Desktop/Engine status is checked before startup.
- `docker compose up --build -d` is executed with no host npm installation.
- No `.ps1` file is required.

## 8. Build and Test Commands

Run all commands from the project root with services running:

```bash
# Backend tests
docker compose exec server npm test

# TypeScript checks
docker compose exec server npm run typecheck
docker compose exec client npm run typecheck

# Builds
docker compose exec server npm run build
docker compose exec client npm run build

# Logs
docker compose logs -f server client

# Stop without deleting MongoDB data
docker compose down

# Stop the optional public tunnel
docker compose stop tunnel
```

The backend tests use Vitest and Supertest to cover OAuth state, public user responses, token encryption, session authentication, Zap ownership, Zod validation, HTTP isolation, webhook signatures, duplicate deliveries, action execution, and upstream failures.

## 9. Project Structure

```text
client/
  src/app/core/          Auth/interceptors and HTTP services
  src/app/features/      Login, dashboard, and Zap builder
  src/app/shared/        Angular models
server/
  src/config/            Environment, MongoDB, sessions, Swagger
  src/middleware/        Auth, validation, and error handling
  src/models/            User, Zap, WebhookEvent
  src/modules/
    auth/                OAuth, state, session helpers, encryption
    copilot/             Groq service, validation, and rate limiting
    discord/             Discord Incoming Webhook delivery
    github/              GitHub status, comments, repositories/API helpers
    health/              Health endpoint
    slack/               Slack Incoming Webhook delivery
    webhooks/            Signature, filtering, reservation, processing
    zaps/                Ownership-safe CRUD and validation
  tests/                 Vitest and Supertest suites
docker-compose.yml       Services and optional Cloudflare tunnel
setup-local.sh           Optional local setup automation
fonctionneldoc.md        Functional user guide
technicquedoc.md         Technical guide
README.md                Main project documentation
```

## 10. Known Limitations and Operational Notes

- Only public GitHub repositories are supported by the current OAuth scopes.
- Jira and GitLab are placeholders, not executable integrations.
- Discord and Slack support Incoming Webhooks only; bot tokens and other APIs are out of scope.
- Repository validation does not verify existence, token access, or channel permissions before activation; failures are recorded when an action is attempted.
- Failed deliveries are not automatically retried. Inspect the delivery before any manual replay.
- Cloudflare Quick Tunnel is for development, not production, and its public URL can change after restart.
- The Docker setup uses development servers and is not a production deployment.
- Token-encryption key rotation is not implemented.
- The server dependency audit reports MongoDB SRV-validation advisories in the Mongoose 8/connect-mongo 5 tree. This application uses `mongodb://`, not `mongodb+srv://`, so that vector is not used. Forcing major-version upgrades would violate the pinned exercise versions.
- Client production dependency audit currently reports no vulnerabilities.

## 11. Troubleshooting for Developers

- **Missing required environment variable**: fill the required OAuth/session/webhook values in `.env`, then run `docker compose up --build -d` again.
- **Docker daemon unavailable**: start Docker Desktop before using the scripts.
- **Port already allocated**: stop the conflicting container or local service on `3000`, `4200`, `8081`, or `27017`.
- **Backend or Swagger unavailable**: inspect `docker compose logs -f server` for missing environment variables.
- **Angular cannot reach Express**: inspect `docker compose ps` and the Angular `/api` proxy configuration in `client/proxy.conf.json`.
- **GitHub cannot reach localhost**: start the tunnel and use its public HTTPS URL, not `localhost`.
- **Tunnel URL changed**: update the repository webhook payload URL from the new tunnel logs.
- **PowerShell Docker resolution issue on Windows**: use `docker.exe` instead of `docker` where appropriate.
