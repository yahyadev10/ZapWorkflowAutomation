export type ZapStatus = 'active' | 'inactive';

export interface ZapTrigger {
  app: 'github';
  event: 'pull_request.opened';
  config: {
    repository: string;
  };
}

export interface ZapAction {
  app: 'github';
  event: 'pull_request.create_comment';
  config: {
    commentTemplate: string;
  };
}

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
  action?: ZapAction;
}

export interface ZapUpdateInput {
  name?: string;
  status?: ZapStatus;
  trigger?: ZapTrigger;
  action?: ZapAction;
}
