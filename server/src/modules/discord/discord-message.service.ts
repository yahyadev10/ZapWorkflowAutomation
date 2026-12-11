import { AppError } from '../../middleware/error-handler.js';

export interface PostDiscordMessageInput {
  webhookUrl: string;
  content: string;
}

export class DiscordMessageService {
  constructor(private readonly fetchImplementation: typeof fetch = fetch) {}

  async postMessage(input: PostDiscordMessageInput): Promise<void> {
    let response: Response;

    try {
      response = await this.fetchImplementation(input.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: input.content }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new AppError(502, 'Discord message delivery failed');
    }

    if (!response.ok) {
      throw new AppError(502, 'Discord message delivery failed');
    }
  }
}

export const discordMessageService = new DiscordMessageService();
