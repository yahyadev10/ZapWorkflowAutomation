import { z } from 'zod';

export const copilotPromptSchema = z
  .object({
    prompt: z
      .string()
      .trim()
      .min(5, 'Prompt must contain at least 5 characters')
      .max(1000, 'Prompt must contain at most 1000 characters'),
  })
  .strict();

export type CopilotPromptInput = z.infer<typeof copilotPromptSchema>;
