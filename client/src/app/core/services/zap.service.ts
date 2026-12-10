import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { Zap, ZapCreateInput, ZapUpdateInput } from '../../shared/models/zap';

@Injectable({ providedIn: 'root' })
export class ZapService {
  private readonly http = inject(HttpClient);

  getZaps(): Observable<Zap[]> {
    return this.http.get<Zap[]>('/api/zaps', { withCredentials: true });
  }

  getZap(zapId: string): Observable<Zap> {
    return this.http.get<Zap>(`/api/zaps/${zapId}`, { withCredentials: true });
  }

  createZap(input: ZapCreateInput): Observable<Zap> {
    return this.http.post<Zap>('/api/zaps', input, { withCredentials: true });
  }

  updateZap(zapId: string, input: ZapUpdateInput): Observable<Zap> {
    return this.http.patch<Zap>(`/api/zaps/${zapId}`, input, { withCredentials: true });
  }

  deleteZap(zapId: string): Observable<void> {
    return this.http.delete<void>(`/api/zaps/${zapId}`, { withCredentials: true });
  }
}
