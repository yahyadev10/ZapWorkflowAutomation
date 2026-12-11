import { AppError } from '../../middleware/error-handler.js';

export interface PostSlackMessageInput {
  webhookUrl: string;
  content: string;
}

export class SlackMessageService {
  constructor(private readonly fetchImplementation: typeof fetch = fetch) {}

  async postMessage(input: PostSlackMessageInput): Promise<void> {
    let response: Response;

    try {
      response = await this.fetchImplementation(input.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: input.content }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new AppError(502, 'Slack message delivery failed');
    }

    if (!response.ok) {
      throw new AppError(502, 'Slack message delivery failed');
    }
  }
}

export const slackMessageService = new SlackMessageService();
