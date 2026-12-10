import { z } from 'zod';

export const githubWebhookPayloadSchema = z.object({
  action: z.string().optional(),
  repository: z
    .object({
      full_name: z.string(),
    })
    .optional(),
  pull_request: z
    .object({
      number: z.number().int().positive(),
      html_url: z.string().url().optional(),
    })
    .optional(),
});

export type GitHubWebhookPayload = z.infer<typeof githubWebhookPayloadSchema>;
