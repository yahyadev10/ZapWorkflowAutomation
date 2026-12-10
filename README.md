# Workflow Automation

Workflow Automation is a Zapier-inspired application that connects GitHub triggers to automated actions. When a pull request is opened in a configured repository, the application publishes the selected comment on that pull request.

## Core Workflow

1. Sign in with GitHub.
2. Create and configure a user-owned Zap.
3. Select the GitHub `Pull request opened` trigger.
4. Select the GitHub `Create a comment` action.
5. Choose a repository and enter the comment text.
6. Activate the Zap and open a real pull request.
7. Verify the webhook signature and publish the comment on the originating pull request.

## Technology Stack

- Angular 20 and TypeScript 5 for the frontend
- Node.js 22, Express 5, and TypeScript 5 for the backend
- MongoDB 8 and Mongoose 8 for persistence
- Mongo Express 1 for local database inspection
- Swagger UI 5 for local API documentation
- Docker Compose v2 for all application services

## Prerequisites

- Docker Desktop or Docker Engine
- Docker Compose v2

Node.js, npm, and MongoDB do not need to be installed on the host.

## Configuration

Create a local `.env` file from `.env.example` and replace the placeholders with your local values. Keep credentials, tokens, and other secrets out of version control.

## GitHub OAuth Configuration

Create an OAuth App in your GitHub developer settings with these values:

```text
Homepage URL: http://localhost:4200
Authorization callback URL: http://localhost:3000/api/auth/github/callback
```

Copy the generated client ID and client secret into your local `.env` file. The application requests the `read:user` and `public_repo` scopes so it can read the GitHub profile and work with public repositories. Private repository support would require the broader `repo` scope.

`SESSION_SECRET` must contain at least 32 characters. `TOKEN_ENCRYPTION_KEY` must be a base64-encoded 32-byte key. Generate two independent values with this command:

```bash
docker run --rm node:22-bookworm-slim node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

GitHub access tokens are encrypted with AES-256-GCM before being stored in MongoDB. Sessions are persisted in MongoDB, and authentication cookies are HTTP-only.

## GitHub Webhook Configuration

Generate a random webhook secret and add it to your local `.env` file:

```bash
docker run --rm node:22-bookworm-slim node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

```env
GITHUB_WEBHOOK_SECRET=your-random-webhook-secret
```

Start the application with the optional Cloudflare Quick Tunnel:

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

Configure a Zap with the exact `owner/repository` name and activate it. Open a real pull request in that repository. The backend verifies the raw-body HMAC signature, deduplicates `X-GitHub-Delivery`, and uses the Zap owner's encrypted GitHub token to create an issue comment on the same pull request.

Webhook deliveries are recorded in the `webhookevents` collection with `processed`, `ignored`, or `failed` status. A delivery that has already been recorded is not processed again. Failed deliveries are not automatically retried, which prevents duplicate comments when the outcome of a GitHub API call is uncertain. Inspect the server logs and the delivery record before any manual replay.

## Running with Docker

Start all application services:

```bash
docker compose up --build
```

The frontend development server calls the backend through its `/api` proxy. MongoDB data and container-installed dependencies are stored in named Docker volumes. Development containers synchronize their dependencies on startup.

## Local Services

| Service | URL |
| --- | --- |
| Angular frontend | http://localhost:4200 |
| Express API healthcheck | http://localhost:3000/api/health |
| Swagger UI | http://localhost:3000/api-docs |
| Mongo Express | http://localhost:8081 |
| MongoDB | mongodb://localhost:27017 |

Use `MONGO_EXPRESS_USERNAME` and `MONGO_EXPRESS_PASSWORD` from your local `.env` file to sign in to Mongo Express. Published service ports are bound to the local machine only.

## Useful Commands

View backend and frontend logs:

```bash
docker compose logs -f server client
```

Run TypeScript checks:

```bash
docker compose exec server npm run typecheck
docker compose exec client npm run typecheck
```

Run backend tests:

```bash
docker compose exec server npm test
```

Stop the application:

```bash
docker compose down
```
