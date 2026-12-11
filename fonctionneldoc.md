# Workflow Automation — Functional Guide

## 1. Product Overview

Workflow Automation lets a user create **Zaps** that connect a trigger to an action:

```text
GitHub pull request opened → GitHub comment, Discord message, or Slack message
```

The application supports:

- GitHub OAuth login with a persistent session;
- user-owned Zaps with create, read, update, activate/deactivate, and delete operations;
- GitHub pull request comments on the exact PR that triggered the event;
- Discord channel messages through Incoming Webhooks;
- Slack channel messages through Incoming Webhooks;
- optional Groq-generated Zap drafts reviewed by the user before saving;
- Swagger UI and Mongo Express for local development and inspection.

Only GitHub, Discord, and Slack execute real integrations. Jira and GitLab are displayed as unavailable placeholders.

## 2. Requirements for a Normal User

- A GitHub account that can authorize the OAuth App.
- A public GitHub repository where test pull requests can be opened.
- For Discord notifications: an Incoming Webhook URL from a Discord channel.
- For Slack notifications: a Slack App with Incoming Webhooks enabled for the destination channel.
- For the optional AI Copilot: a Groq API key configured by the application operator.

The normal user does not need Node.js, npm, or MongoDB installed locally. Docker Desktop or Docker Engine is required.

## 3. Login Page — `/login`

### What the User Does

1. Open `http://localhost:4200/login`.
2. Click **Continue with GitHub**.
3. Authorize the OAuth App with the `read:user` and `public_repo` scopes.
4. Return to the dashboard after GitHub redirects back to the application.

### What the Application Does

1. Creates a random OAuth `state` and stores it in the session.
2. Redirects the browser to GitHub.
3. Validates `state` on the callback to prevent OAuth CSRF.
4. Exchanges the code for a GitHub access token.
5. Retrieves `id`, `login`, and `avatar_url` from GitHub.
6. Creates or updates the MongoDB user and encrypts the token.
7. Regenerates the session ID to prevent session fixation.
8. Redirects to `/dashboard`.

### What Can Go Wrong

- Invalid OAuth `state`: the callback is rejected and the user returns to Login with an error.
- GitHub denies authorization: the user returns to Login with an error.
- Token exchange or profile retrieval fails: a generic OAuth failure is shown without exposing secrets.
- Session cookie expires: the next protected API call returns 401 and Angular redirects to Login.

### Session Behavior

- Sessions are persisted in MongoDB, not only in memory.
- Cookies are HTTP-only and `SameSite=Lax` for local development.
- Refreshing the browser keeps the user logged in while the session is valid.
- **Sign out** destroys the session and clears the cookie.

## 4. Dashboard — `/dashboard`

### User Information

The dashboard displays:

- GitHub username and avatar, or an initial fallback if the avatar cannot load;
- GitHub token status obtained from `GET /api/github/status`;
- API health and MongoDB health;
- all Zaps owned by the authenticated user.

### GitHub Token Status

- **GitHub connected**: `GET /user` succeeds with the decrypted token.
- **GitHub token needs renewal**: GitHub returns 401.
- **GitHub token unavailable**: no token is stored for the user.
- **Unable to verify GitHub connection**: the status request fails for another reason.

When renewal is needed, the user sees **Reconnect GitHub**. This refreshes the OAuth token without requiring deletion of the user's Zaps.

### Zap List Actions

Each Zap card shows:

- name;
- status (`active` or `inactive`);
- trigger application/event and repository;
- action application/event.

Available actions:

| Button | Result |
| --- | --- |
| **Create Zap** | Opens the builder at `/zaps/new`. |
| **Activate** | Changes an inactive Zap to active after validation. |
| **Deactivate** | Changes an active Zap to inactive and stops future executions. |
| **Edit** | Opens `/zaps/:id/edit` with the current configuration. |
| **Delete** | Deletes the Zap after confirmation. |

A Zap can only be read, updated, or deleted by its owner.

## 5. Zap Builder — `/zaps/new` and `/zaps/:id/edit`

### General Fields

| Field | Required | Behavior |
| --- | --- | --- |
| Name | Yes | Trimmed, non-empty, maximum 100 characters. |
| Status | Yes | `inactive` by default. Activation is explicit and validated. |

### Trigger

- Application: **GitHub — Available**.
- Event: **Pull request opened**.
- Repository: required `owner/repository` format.
- Default Copilot repository: `yahyadev10/zap-webhook-demo`.

The placeholder `owner/repository` is allowed only for inactive drafts. It cannot be activated.

### Actions

#### GitHub

- Event: `pull_request.create_comment`.
- Field: **Comment text**, required, maximum 10,000 characters.
- On a real PR event, the comment is created on the exact PR number received in the webhook.

#### Discord

- Event: `discord.post_message`.
- Fields:
  - **Discord message text**, required, maximum 2,000 characters;
  - **Discord webhook URL**, required for new Discord actions and validated as an official HTTPS Discord webhook URL.
- On edit, leaving the URL blank preserves the encrypted URL already stored.

#### Slack

- Event: `slack.post_message`.
- Fields:
  - **Slack message text**, required, maximum 2,000 characters in this application;
  - **Slack Incoming Webhook URL**, required for new Slack actions and validated as an official HTTPS `hooks.slack.com/services/...` URL.
- On edit, blank or omitted URLs preserve the existing secret.

### Save and Activation

- **Save** validates input both in Angular and on the backend with Zod.
- New Zaps default to **inactive**.
- The user can activate a valid Zap from the dashboard.
- Activation with the placeholder repository returns **400** with a clear message.
- **Cancel** returns to the dashboard without creating or changing a Zap.

## 6. Optional Groq Copilot

### User Flow

1. Open `/zaps/new`.
2. In **Natural-language assistant**, enter a request such as:

   ```text
   When a pull request is opened, comment thanks
   ```

3. Click **Generate draft**.
4. Review the generated name, repository, trigger, action, and comment text.
5. Change any field if necessary.
6. Click **Save**, then explicitly activate the Zap.

### Guarantees

- Groq is called only by the backend.
- The API key is never sent to Angular.
- Output is parsed and validated with the same Zod schema as normal Zap creation.
- The draft is always **inactive**.
- Copilot generates **GitHub actions only**. Discord and Slack are configured manually.
- Nothing is saved automatically and nothing is activated automatically.
- Each user can generate at most **five drafts per minute**. Further requests return **429**.
- Without `GROQ_API_KEY`, only the Copilot endpoint returns **503**; the rest of the application continues to work.

### Prompt Privacy

- The prompt is sent to Groq, so it must not contain tokens, webhook URLs, credentials, or private repository content.
- API responses contain only the structured draft, not the API key or internal prompts.

## 7. Real GitHub Workflow

### Configure the Integration

1. Configure a Zap with the exact public repository, for example `yahyadev10/zap-webhook-demo`.
2. Activate the Zap.
3. Start Cloudflare Tunnel:

   ```bash
   docker compose --profile tunnel up --build -d
   docker compose logs -f tunnel
   ```

4. In the repository, create a webhook with:
   - **Payload URL**: `https://<random>.trycloudflare.com/api/webhooks/github`;
   - **Content type**: `application/json`;
   - **Secret**: the value of `GITHUB_WEBHOOK_SECRET` from `.env`;
   - **Event**: only **Pull requests**.

### Open a Real Pull Request

1. Create a branch in the target repository.
2. Make a small change.
3. Open a pull request.
4. GitHub sends a signed webhook to the backend.

### Backend Result

- HMAC is verified using the exact raw body.
- Only `pull_request` with `action: opened` is processed.
- The delivery ID is deduplicated with a unique MongoDB index.
- Active Zaps for the exact repository run their configured actions.
- GitHub comments appear on the same PR that emitted the event.
- The delivery is stored as `processed`, `ignored`, or `failed`.

### Redelivery

Click **Redeliver** in GitHub for the same event:

- the result is `duplicate`;
- no second comment or message is created.

### Inactive Zap

Deactivate the Zap and open another PR:

- the result is `ignored`;
- no comment or message is created.

## 8. Discord Workflow

1. In Discord, open the destination channel.
2. Open **Edit Channel → Integrations → Webhooks**.
3. Create an Incoming Webhook and copy its URL.
4. In the builder, select **Discord — Available** and **Send a channel message**.
5. Paste the URL and enter the message text.
6. Save and activate the Zap.
7. Open a real PR and verify the message in Discord.

The URL is encrypted before storage and is never returned to Angular or written to logs.

## 9. Slack Workflow

1. In Slack, create a Slack App.
2. Enable **Incoming Webhooks**.
3. Add a webhook to the destination channel.
4. Copy the URL in the form `https://hooks.slack.com/services/...`.
5. In the builder, select **Slack — Available** and **Post a channel message**.
6. Paste the URL and enter the message text.
7. Save and activate the Zap.
8. Open a real PR and verify the message in Slack.

The backend sends exactly:

```json
{
  "text": "message text"
}
```

with a 10-second timeout.

## 10. Editing and Secret Preservation

- Existing GitHub/Discord/Slack configurations are loaded from the backend and prefilled.
- Secret fields are not returned to the frontend.
- On Discord or Slack edit, an empty URL means **keep the current secret**.
- Entering a new valid URL replaces the encrypted secret.
- Switching between GitHub, Discord, or Slack without providing a required new secret is rejected.
- Repository and comment changes remain ordinary editable fields.

## 11. Error and Loading States

- API errors display readable messages rather than raw stack traces or secrets.
- Loading indicators are shown while loading the user, Zaps, GitHub repositories, or Copilot output.
- **401** usually means the application session is missing or expired; Angular clears the user and redirects to Login.
- **400** indicates invalid input such as an empty name, invalid repository, invalid integration, or invalid webhook URL.
- **404** means the Zap does not exist or does not belong to the current user.
- **409** indicates a concurrent configuration or secret modification; reload and retry.
- **429** indicates too many Copilot requests.
- **500/502** indicate server or upstream failures without exposing secrets.

## 12. Manual Acceptance Checklist

- [ ] Docker services start with `docker compose up --build -d`.
- [ ] Angular opens at `http://localhost:4200`.
- [ ] GitHub login works and refresh preserves the session.
- [ ] Logout returns to Login.
- [ ] A Zap can be created and found after refresh.
- [ ] Name, repository, status, and comment text can be edited.
- [ ] Activation/deactivation works and rejects `owner/repository` when active.
- [ ] Jira and GitLab cannot be selected for execution.
- [ ] A real PR produces a comment on that exact PR.
- [ ] A real PR produces a Discord message when configured.
- [ ] A real PR produces a Slack message when configured.
- [ ] Redelivery returns `duplicate` without a second action.
- [ ] An inactive Zap returns `ignored` without an action.
- [ ] A bad signature returns 401 without storing a delivery.
- [ ] Copilot returns an inactive draft without saving or activating it.
- [ ] Swagger and Mongo Express are available locally.

## 13. Security Expectations for Users

- Never commit `.env` or real webhook URLs.
- Do not include secrets in a Copilot prompt.
- Do not use another user's repository or Zap identifiers to access data.
- Update the GitHub payload URL whenever Cloudflare Tunnel is recreated.
- Stop the tunnel after demonstrations with `docker compose stop tunnel`.
