import { ZapAction, ZapCreateInput, ZapTrigger } from './zap';

export interface ZapDraft extends ZapCreateInput {
  trigger: ZapTrigger;
  action: ZapAction;
}

export interface CopilotDraftResponse {
  draft: ZapDraft;
}
