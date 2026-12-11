export type ZapStatus = 'active' | 'inactive';
export type ZapActionApp = 'github' | 'discord' | 'slack';
export type ZapActionEvent =
  | 'pull_request.create_comment'
  | 'discord.post_message'
  | 'slack.post_message';

export interface ZapTrigger {
  app: 'github';
  event: 'pull_request.opened';
  config: {
    repository: string;
  };
}

export interface GitHubZapAction {
  app: 'github';
  event: 'pull_request.create_comment';
  config: {
    commentTemplate: string;
  };
}

export interface DiscordZapAction {
  app: 'discord';
  event: 'discord.post_message';
  config: {
    commentTemplate: string;
    hasWebhookUrl: boolean;
  };
}

export interface SlackZapAction {
  app: 'slack';
  event: 'slack.post_message';
  config: {
    commentTemplate: string;
    hasWebhookUrl: boolean;
  };
}

export interface DiscordZapActionCreateInput {
  app: 'discord';
  event: 'discord.post_message';
  config: {
    commentTemplate: string;
    webhookUrl: string;
  };
}

export interface DiscordZapActionUpdateInput {
  app: 'discord';
  event: 'discord.post_message';
  config: {
    commentTemplate: string;
    webhookUrl?: string;
  };
}

export interface SlackZapActionCreateInput {
  app: 'slack';
  event: 'slack.post_message';
  config: {
    commentTemplate: string;
    webhookUrl: string;
  };
}

export interface SlackZapActionUpdateInput {
  app: 'slack';
  event: 'slack.post_message';
  config: {
    commentTemplate: string;
    webhookUrl?: string;
  };
}

export type ZapAction = GitHubZapAction | DiscordZapAction | SlackZapAction;
export type ZapActionCreateInput =
  | GitHubZapAction
  | DiscordZapActionCreateInput
  | SlackZapActionCreateInput;
export type ZapActionUpdateInput =
  | GitHubZapAction
  | DiscordZapActionUpdateInput
  | SlackZapActionUpdateInput;

export interface Zap {
  id: string;
  name: string;
  status: ZapStatus;
  trigger: ZapTrigger;
  action: ZapAction;
  createdAt: string;
  updatedAt: string;
}

export interface ZapCreateInput {
  name: string;
  status: ZapStatus;
  trigger?: ZapTrigger;
  action?: ZapActionCreateInput;
}

export interface ZapUpdateInput {
  name?: string;
  status?: ZapStatus;
  trigger?: ZapTrigger;
  action?: ZapActionUpdateInput;
}
