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
