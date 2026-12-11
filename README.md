# Workflow Automation

Workflow Automation is a Zapier-inspired application that connects GitHub triggers to automated actions. When a pull request is opened in a configured repository, the application publishes a configurable comment on that same pull request.

For detailed documentation, see the [Functional Guide](fonctionneldoc.md) and the [Technical Documentation](technicquedoc.md).

## Features

- GitHub OAuth login with persistent sessions
- User-owned Zap list, creation, reading, editing, activation, and deletion
- GitHub trigger and action builder with honest `Coming soon` placeholders for other tools
- Repository and comment-template mapping
- Raw-body GitHub webhook signature verification
- Atomic webhook delivery deduplication with MongoDB
- Real comments created through Octokit on the originating pull request
- Real Discord channel messages through Incoming Webhooks
- Real Slack channel messages through Incoming Webhooks
- Swagger UI for local API documentation and testing
- Mongo Express for local database inspection
- Docker Compose for the complete development environment

## Architecture

```text
Browser → Angular → Express API → MongoDB
             │           │
             │           ├── GitHub OAuth and user sessions
             │           ├── User-scoped Zap CRUD
             │           └── Signed PR webhook processing
             │
             └── /api proxy in development

GitHub repository → Cloudflare Quick Tunnel → Express webhook → Octokit → Same pull request
```

The application is a modular monolith with separate Angular and Express applications. GitHub pull request comments, Discord channel messages, and Slack channel messages are executable. Jira and GitLab are displayed as unavailable integrations.

## Technology Stack

- Angular 20 and TypeScript 5 for the frontend
- Node.js 22, Express 5, and TypeScript 5 for the backend
- MongoDB 8 and Mongoose 8 for persistence
- Mongo Express 1 for local database inspection
- Swagger UI 5 for API documentation
- Octokit for GitHub API calls
- Zod for server-side input validation
- Vitest and Supertest for backend tests
- Docker Compose v2 for application services

## Data Model

| Collection | Purpose | Important fields |
| --- | --- | --- |
| `users` | GitHub identities and encrypted credentials | `githubId`, `username`, `avatarUrl`, `accessTokenEncrypted` |
| `zaps` | User-owned automation definitions | `userId`, `name`, `status`, `trigger`, `action` |
| `webhookevents` | Delivery deduplication and processing outcomes | `deliveryId`, `repository`, `event`, `action`, `status` |
| `sessions` | Persistent server-side login sessions | Session user identifier and expiry |

A Zap currently supports this configuration:

```text
Trigger: github / pull_request.opened / repository = owner/repository
Action: github / pull_request.create_comment / commentTemplate = text
Status: active or inactive
```

Discord actions use `discord.post_message` with a `commentTemplate` and an encrypted Discord Incoming Webhook URL. Slack actions use `slack.post_message` with a `commentTemplate` and an encrypted Slack Incoming Webhook URL.

## Functional Guide

### Login — `/login`

- **Continue with GitHub** starts OAuth with a random `state` stored in the session.
- The callback validates `state`, exchanges the code for a GitHub token, encrypts it, and opens a persistent session.
- Successful login redirects to `/dashboard`. OAuth failures display an error on the login page.

### Dashboard — `/dashboard`

- Shows the GitHub profile, token validity, API health, and MongoDB health.
- Lists only the current user's Zaps, with repository, trigger, action, and status.
- Supports creating, editing, activating, deactivating, and deleting Zaps.
- Offers **Sign out** and redirects to Login when the session expires.
- If the GitHub token is expired or missing, **Reconnect GitHub** is offered without destroying the application session.

### Zap builder — `/zaps/new` and `/zaps/:id/edit`

- **General**: name and active/inactive status.
- **Trigger**: GitHub `pull_request.opened` and repository in `owner/repository` format.
- **Actions**:
  - GitHub `pull_request.create_comment`;
  - Discord `discord.post_message`;
  - Slack `slack.post_message`.
- Discord and Slack URLs are write-only secrets encrypted before storage. On edit, leaving the URL blank preserves the existing secret.
- The Copilot can generate a draft from natural language. The draft is always **inactive** and only prefills the builder. Save and activation remain manual.
- The default Copilot repository is `yahyadev10/zap-webhook-demo`; replace it with your own public repository when needed.
- Jira and GitLab remain non-executable placeholders.

### Swagger UI — `/api-docs`

Interactive OpenAPI documentation is available at `http://localhost:3000/api-docs`. It lists request bodies, response schemas, authentication requirements, and allows **Try it out** calls from the browser.

### Mongo Express — `/8081`

Use the Mongo Express credentials from `.env` to inspect `users`, `zaps`, `webhookevents`, and `sessions`. It is bound to the local machine and protected by basic authentication.

## API Endpoints

`/api/auth/me`, `/api/auth/logout`, all `/api/zaps` routes, `/api/github/status`, and `/api/copilot/zap-draft` require an authenticated session cookie. OAuth initiation/callback, health, and Swagger UI are public; the webhook instead requires a valid GitHub HMAC signature.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/auth/github` | Start GitHub OAuth |
| `GET` | `/api/auth/github/callback` | Validate OAuth state and create a session |
| `GET` | `/api/auth/me` | Return public authenticated-user fields |
| `POST` | `/api/auth/logout` | Destroy the session |
| `GET` | `/api/zaps` | List the current user's Zaps |
| `POST` | `/api/zaps` | Create a user-owned Zap |
| `GET` | `/api/zaps/:id` | Read a user-owned Zap |
| `PATCH` | `/api/zaps/:id` | Update a user-owned Zap |
| `DELETE` | `/api/zaps/:id` | Delete a user-owned Zap |
| `GET` | `/api/github/status` | Check GitHub token validity and show a reconnect hint when needed |
| `POST` | `/api/webhooks/github` | Verify and process GitHub deliveries |
| `GET` | `/api/health` | Check API and MongoDB health |

Interactive documentation is available at `http://localhost:3000/api-docs`.

## Detailed API Behavior

### Authentication

- `GET /api/auth/github` stores a single-use OAuth `state` in the session and redirects to GitHub.
- `GET /api/auth/github/callback` rejects invalid `state`, exchanges the authorization code, retrieves the GitHub profile, encrypts the access token, and redirects to the dashboard. It never returns the token to the browser.
- `GET /api/auth/me` returns only `id`, `githubId`, `username`, and `avatarUrl` for the session user.
- `POST /api/auth/logout` destroys the server-side session and clears the cookie.

### Zap ownership and validation

- `GET /api/zaps` applies `userId` from the authenticated session, never from the browser.
- `POST /api/zaps` validates the body with Zod. It defaults to `inactive` and the GitHub trigger/action unless another supported action is supplied. `userId` in the request body is rejected.
- `GET /api/zaps/:id`, `PATCH /api/zaps/:id`, and `DELETE /api/zaps/:id` filter by both `_id` and `userId`. A missing or foreign Zap returns **404**, not another user's data.
- `PATCH` accepts name, status, trigger, and action changes. Empty patches and invalid integrations return **400**. Activation with `owner/repository` is rejected.
- Successful deletion returns **204**.

### GitHub connection status

- `GET /api/github/status` calls `GET /user` with the decrypted token and returns `connected`, `token_expired`, or `not_configured`. No token data is returned. Other GitHub failures return **502**.

### Copilot

- `POST /api/copilot/zap-draft` accepts `{ "prompt": "..." }` with 5–1000 characters after trimming.
- The backend calls Groq `openai/gpt-oss-120b`, validates the JSON against the Zap schema, and forces `status: inactive`. It does not call `ZapModel.create`.
- Only GitHub actions are accepted. Discord or Slack output is rejected as an invalid draft.
- Each user can generate at most **five drafts per minute**; further requests return **429**. Completion is capped at 600 tokens. Without `GROQ_API_KEY`, only this endpoint returns **503**.

### GitHub webhooks

- `POST /api/webhooks/github` requires `X-Hub-Signature-256`, `X-GitHub-Event`, and `X-GitHub-Delivery`.
- The raw body is verified with HMAC SHA-256 before JSON parsing. Invalid signatures return **401**; malformed JSON returns **400**; bodies over 1 MiB return **413**.
- Only `pull_request` + `opened` executes an action. Other events return **ignored**.
- The first delivery ID is reserved with a unique MongoDB index. Replays return **duplicate** without creating another comment or message.
- Active Zaps matching the exact repository are executed in order: GitHub comments use Octokit on the same PR number, while Discord and Slack use their encrypted Incoming Webhook URLs.
- Outcomes are stored as `processed`, `ignored`, or `failed`. Failed deliveries are not automatically retried.

### Health

- `GET /api/health` returns `status`, `database`, and `timestamp`. It returns **200** when MongoDB is connected and **503** when it is disconnected.

## Prerequisites

- Docker Desktop or Docker Engine
- Docker Compose v2
- A GitHub account and an OAuth App
- A public GitHub repository for the end-to-end demonstration

Node.js, npm, and MongoDB do not need to be installed on the host. Dependencies are installed and executed inside containers.

## Configuration

Create the local environment file:

```bash
cp .env.example .env
```

On PowerShell, use:

```powershell
Copy-Item .env.example .env
```

Replace every placeholder with a local value. `.env` is ignored by Git and must never be committed.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Application environment, normally `development` locally |
| `PORT` | Host port published for the Express backend |
| `FRONTEND_URL` | Angular origin allowed by CORS |
| `MONGODB_URI` | MongoDB connection string inside the Docker network |
| `MONGO_EXPRESS_USERNAME` | Mongo Express basic-auth username |
| `MONGO_EXPRESS_PASSWORD` | Mongo Express basic-auth password |
| `GITHUB_CLIENT_ID` | GitHub OAuth App client ID |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth App client secret |
| `GITHUB_CALLBACK_URL` | OAuth callback registered in the OAuth App |
| `GITHUB_WEBHOOK_SECRET` | Shared secret used for webhook HMAC verification |
| `SESSION_SECRET` | Secret used to sign session cookies |
| `TOKEN_ENCRYPTION_KEY` | Base64-encoded 32-byte AES key for GitHub tokens |
| `GROQ_API_KEY` | Optional Groq key for natural-language Zap drafts |

`SESSION_SECRET` must contain at least 32 characters. `TOKEN_ENCRYPTION_KEY` must decode to exactly 32 bytes. Run this command **three times**, once for each independent secret (`SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, and `GITHUB_WEBHOOK_SECRET`):

```bash
docker run --rm node:22-bookworm-slim node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

## First Local Run Checklist

Clone and enter the project if you have not already:

```bash
git clone https://github.com/yahyadev10/ZapWorkflowAutomation.git
cd ZapWorkflowAutomation
```

1. Make sure Docker Desktop or Docker Engine is running.
2. Copy `.env.example` to `.env` and replace the placeholders with your local values. The OAuth client ID/secret, `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, and `GITHUB_WEBHOOK_SECRET` are required. Mongo Express credentials should also be changed locally.
3. Generate the three independent secrets with the command above. Do not reuse the same value for different secrets and never commit `.env`.
4. Start all core services:

   ```bash
   docker compose up --build -d
   ```

5. Check the containers:

   ```bash
   docker compose ps
   ```

   MongoDB and the Express backend should report `healthy`. Angular and Mongo Express should be running.
6. Verify the local endpoints:
   - Angular: http://localhost:4200
   - Health: http://localhost:3000/api/health, which should return `healthy` and `connected`
   - Swagger UI: http://localhost:3000/api-docs
   - Mongo Express: http://localhost:8081, using `MONGO_EXPRESS_USERNAME` and `MONGO_EXPRESS_PASSWORD` from your `.env`
7. Open Angular and sign in with GitHub, then create a Zap. The default repository is `yahyadev10/zap-webhook-demo`, but you can change it to any public repository you can access.

The optional Cloudflare tunnel is only needed for real GitHub webhook deliveries. Start it with `docker compose --profile tunnel up --build -d` when you are ready to test webhooks.

## Automated Local Setup (Bash)

On macOS, Linux, or Git Bash/WSL on Windows, you can use the included setup script instead of doing the first steps manually:

```bash
./setup-local.sh
```

To start the application and the Cloudflare tunnel at the same time:

```bash
./setup-local.sh --with-tunnel
```

The script:

- creates `.env` from `.env.example` only when it is missing;
- generates only missing secrets inside a Node 22 Docker container and leaves existing secrets unchanged;
- asks for GitHub OAuth credentials when placeholders are still present;
- checks that Docker Desktop or Docker Engine is running;
- starts the application with `docker compose up --build -d`;
- displays the local service URLs without printing any secret.

The script is optional. The manual setup above works on every platform. Node.js, npm, and MongoDB are still not required on the host.

## GitHub OAuth Configuration

Create an OAuth App in **GitHub → Settings → Developer settings → OAuth Apps** with:

```text
Homepage URL: http://localhost:4200
Authorization callback URL: http://localhost:3000/api/auth/github/callback
```

Copy the client ID and client secret into `.env`.

The application requests `read:user` and `public_repo` scopes. These scopes support public-repository workflows without requesting the broader `repo` scope. Private repository support would require a separate scope decision and implementation.

## Running with Docker

Start MongoDB, Mongo Express, the backend, and the frontend:

```bash
docker compose up --build -d
```

Start the same services with the optional Cloudflare Quick Tunnel for GitHub webhooks:

```bash
docker compose --profile tunnel up --build -d
```

Development containers synchronize their dependencies on startup. MongoDB data and dependencies are stored in named volumes.

### Local Services

| Service | URL |
| --- | --- |
| Angular frontend | http://localhost:4200 |
| Express API healthcheck | http://localhost:3000/api/health |
| Swagger UI | http://localhost:3000/api-docs |
| Mongo Express | http://localhost:8081 |
| MongoDB | mongodb://localhost:27017 |

Use `MONGO_EXPRESS_USERNAME` and `MONGO_EXPRESS_PASSWORD` from `.env` to sign in to Mongo Express. Published service ports are bound to the local machine only.

## GitHub Webhook Configuration

Set `GITHUB_WEBHOOK_SECRET` in `.env`, then start the tunnel:

```bash
docker compose --profile tunnel up --build -d
docker compose logs -f tunnel
```

Copy the public `https://<random>.trycloudflare.com` URL from the tunnel logs. In the demonstration repository, open **Settings → Webhooks → Add webhook** and configure:

```text
Payload URL: https://<random>.trycloudflare.com/api/webhooks/github
Content type: application/json
Secret: the value of GITHUB_WEBHOOK_SECRET
Event selection: Let me select individual events → Pull requests
```

Keep the webhook active. If the tunnel restarts and its public URL changes, update the GitHub payload URL.

The tunnel exposes the Express backend temporarily. It does not expose Angular, MongoDB, or Mongo Express. Stop it after the demonstration to remove public access:

```bash
docker compose stop tunnel
```

## Discord Webhook Configuration

Create an Incoming Webhook in your Discord server:

1. Open the destination channel in Discord.
2. Open **Edit Channel → Integrations → Webhooks**.
3. Create a webhook and copy its URL.

In the Zap builder, select **Discord — Available** and **Send a channel message**, then paste the webhook URL and enter the message text. Save and activate the Zap.

Discord webhook URLs are encrypted with AES-256-GCM before storage. API responses expose only `hasWebhookUrl`, never the plaintext or encrypted URL. When editing an existing Discord Zap, leave the URL field blank to keep the current secret. Enter a new official Discord HTTPS URL only when replacing it.

When a matching pull request is opened, the backend posts the configured message as `{ "content": "message text" }` with a 10-second timeout. Discord messages are limited to 2000 characters.

## Slack Webhook Configuration

Create a Slack App in your workspace, enable **Incoming Webhooks**, and add a webhook to the destination channel. Copy the URL under `https://hooks.slack.com/services/...`.

In the Zap builder, select **Slack — Available** and **Post a channel message**, then paste the Slack Incoming Webhook URL and enter the message text. Save and activate the Zap.

Slack webhook URLs are encrypted with AES-256-GCM before storage. API responses expose only `hasWebhookUrl`, never the plaintext or encrypted URL. When editing an existing Slack Zap, leave the URL field blank to keep the current secret. Blank or omitted URLs in a PATCH are treated as unchanged.

When a matching pull request is opened, the backend posts the configured message as `{ "text": "message text" }` with a 10-second timeout. Slack messages are limited to 2000 characters in this application.

## Security Model

- OAuth uses a random, single-use `state`, and the session is regenerated after login.
- Sessions are persisted in MongoDB with HTTP-only, `SameSite=Lax` cookies. Cookies use `secure` in production.
- CORS is limited to `FRONTEND_URL` and allows credentials.
- GitHub access tokens are encrypted with AES-256-GCM and excluded from default database queries and API responses.
- Discord webhook URLs are encrypted with AES-256-GCM and returned only as a `hasWebhookUrl` flag, never as plaintext or ciphertext.
- Slack webhook URLs are encrypted with AES-256-GCM and returned only as a `hasWebhookUrl` flag, never as plaintext or ciphertext.
- Zod validates untrusted input and rejects unexpected ownership fields.
- Every Zap read, update, or deletion filters by both the Zap identifier and the authenticated session `userId`.
- Webhook HMAC verification uses the exact raw request body and a constant-time comparison.
- `X-GitHub-Delivery` is reserved with a unique MongoDB index before processing to prevent concurrent duplicates.
- Logs and API responses do not include access tokens, OAuth secrets, webhook secrets, session secrets, or encryption keys.
- The dashboard verifies the GitHub token on load and displays a reconnect link when it is expired or missing.
- The Angular HTTP interceptor clears the local user state and redirects to Login when an API response returns 401.

## Tests and Verification

Run the backend test suite:

```bash
docker compose exec server npm test
```

Run TypeScript checks:

```bash
docker compose exec server npm run typecheck
docker compose exec client npm run typecheck
```

Run production builds:

```bash
docker compose exec server npm run build
docker compose exec client npm run build
```

The tests cover OAuth state handling, public user responses, token encryption, session authentication, Zap validation and ownership, HTTP route isolation, webhook signatures, event filtering, duplicate deliveries, and Octokit comment creation and failures.

## End-to-End Demonstration

1. Start the application with the tunnel profile.
2. Sign in with GitHub at `http://localhost:4200`.
3. Create a Zap with the exact public `owner/repository` target and a comment template.
4. Save it as inactive, review the configuration, then activate it.
5. Configure the repository webhook with the tunnel URL and webhook secret.
6. Open a real pull request in the configured repository.
7. Verify that the configured comment appears on that pull request.
8. In GitHub's recent webhook deliveries, redeliver the same event. The result should be `duplicate`, with no second comment.
9. Deactivate the Zap and open another pull request. The result should be `ignored`, with no comment.
10. For Discord, create an Incoming Webhook, select the Discord action, and open another pull request to verify the message in the destination channel.
11. For Slack, create a Slack App with Incoming Webhooks, select the Slack action, and open another pull request to verify the message in the destination channel.

Webhook deliveries are recorded in `webhookevents` with `processed`, `ignored`, or `failed` status.

## Optional Groq Copilot

Set `GROQ_API_KEY` in `.env` to enable natural-language Zap drafts. The backend uses the available `openai/gpt-oss-120b` model through Groq's OpenAI-compatible API. The key is used only by the backend and is never returned to Angular.

On the **Create Zap** page, describe the automation and click **Generate draft**. The prompt is sent to Groq, so do not include credentials, tokens, or other secrets in it.

The generated JSON is validated against the Zap schema and always returned as **inactive**. It only prefills the builder. When no repository is provided in the prompt, the copilot uses `yahyadev10/zap-webhook-demo` as the default demo repository. Review the repository and comment, make any necessary changes, then save and activate the Zap manually. The copilot does not create or activate Zaps by itself.

The copilot generates GitHub actions only. Discord and Slack actions are configured manually by the user.

Without `GROQ_API_KEY`, the rest of the application remains available and only the copilot endpoint returns `503 AI copilot is not configured`.

To limit paid API usage, each authenticated user can generate at most five drafts per minute. Additional requests receive HTTP `429`, and Groq completions are capped at 600 tokens.

## Project Structure

```text
client/                  Angular application
  src/app/core/          Authentication and API services
  src/app/features/      Login, dashboard, and Zap builder
  src/app/shared/        Shared TypeScript models
server/                  Express application
  src/config/            Environment, database, sessions, Swagger
  src/middleware/        Authentication, validation, errors
  src/models/            User, Zap, and WebhookEvent models
  src/modules/           Auth, health, GitHub, webhooks, and Zaps
  tests/                 Vitest and Supertest suites
docker-compose.yml       Application services and optional tunnel
```

## Useful Commands

View backend and frontend logs:

```bash
docker compose logs -f server client
```

Stop the application without deleting MongoDB data:

```bash
docker compose down
```

Restart from the documented configuration:

```bash
docker compose --profile tunnel up --build -d
```

## Troubleshooting

- **The backend exits with `Missing required environment variable`** — a required value is missing or empty in `.env`. Fill the OAuth client ID/secret, `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, and `GITHUB_WEBHOOK_SECRET`, then run `docker compose up --build -d` again.
- **Docker cannot connect to the daemon** — start Docker Desktop and wait until the engine is ready before running `docker compose up --build -d`.
- **A port is already allocated** — another container or local service is using port `3000`, `4200`, `8081`, or `27017`. Stop the conflicting service before starting this project.
- **Swagger or health is unavailable** — inspect `docker compose logs -f server`. The backend may have stopped because a required variable is missing.
- **Angular cannot reach the backend** — check `docker compose ps` and `docker compose logs -f server client`. The browser uses the Angular `/api` proxy to reach Express through Docker Compose.
- **GitHub cannot reach the webhook** — do not use `localhost` in GitHub. Start the tunnel with `docker compose --profile tunnel up --build -d`, copy the public URL from `docker compose logs -f tunnel`, and update the payload URL after every tunnel restart.
- **PowerShell does not run `docker` correctly on this machine** — use `docker.exe` instead of `docker`.

## Known Limitations

- Only public GitHub repositories are supported by the current OAuth scopes.
- Jira and GitLab are placeholders and are not executable integrations.
- Discord supports Incoming Webhooks only; bot features and channel-permission prevalidation are outside the current scope.
- Slack supports Incoming Webhooks only; bot tokens, OAuth scopes, and other Slack APIs are outside the current scope.
- Repository activation validates the format and known placeholder, not repository existence or token access. GitHub API failures are recorded as `failed` deliveries.
- Failed deliveries are not automatically retried. This prevents duplicate comments when the result of a GitHub API call is uncertain. A failure between comment creation and success recording can still require manual inspection; the implementation is not an exactly-once delivery system.
- Cloudflare Quick Tunnel is a development aid, not production infrastructure. Its URL is temporary and can change.
- The Docker environment uses development servers and is not a production deployment configuration.
- Token-encryption key rotation is not implemented.
- The server dependency audit currently reports critical entries tied to the same MongoDB SRV-validation advisory in the Mongoose 8/connect-mongo 5 dependency tree. This application uses `mongodb://` and not `mongodb+srv://`, so the SRV vector is not used. The proposed npm remediation requires breaking upgrades outside the pinned exercise versions. The client production dependency audit reports no vulnerabilities.
