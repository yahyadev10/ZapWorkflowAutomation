import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { CopilotDraftResponse, ZapDraft } from '../../shared/models/copilot';

@Injectable({ providedIn: 'root' })
export class CopilotService {
  private readonly http = inject(HttpClient);

  generateDraft(prompt: string): Observable<ZapDraft> {
    return this.http
      .post<CopilotDraftResponse>('/api/copilot/zap-draft', { prompt }, { withCredentials: true })
      .pipe(map((response) => response.draft));
  }
}
