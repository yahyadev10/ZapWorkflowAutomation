import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { GitHubConnectionStatus, GitHubConnectionStatusResponse } from '../../shared/models/github';

@Injectable({ providedIn: 'root' })
export class GitHubService {
  private readonly http = inject(HttpClient);

  getConnectionStatus(): Observable<GitHubConnectionStatus> {
    return this.http
      .get<GitHubConnectionStatusResponse>('/api/github/status', { withCredentials: true })
      .pipe(map((response) => response.status));
  }
}
