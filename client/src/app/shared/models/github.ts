export type GitHubConnectionStatus = 'connected' | 'token_expired' | 'not_configured';

export interface GitHubConnectionStatusResponse {
  status: GitHubConnectionStatus;
}
