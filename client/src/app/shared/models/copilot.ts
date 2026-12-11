import { GitHubZapAction, ZapCreateInput, ZapTrigger } from './zap';

export interface ZapDraft extends ZapCreateInput {
  trigger: ZapTrigger;
  action: GitHubZapAction;
}

export interface CopilotDraftResponse {
  draft: ZapDraft;
}
