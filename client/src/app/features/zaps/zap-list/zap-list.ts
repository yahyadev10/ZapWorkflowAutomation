import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { ZapService } from '../../../core/services/zap.service';
import { Zap } from '../../../shared/models/zap';

@Component({
  selector: 'app-zap-list',
  imports: [RouterLink],
  templateUrl: './zap-list.html',
  styleUrl: './zap-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZapList implements OnInit {
  private readonly zapService = inject(ZapService);

  protected readonly zaps = signal<Zap[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly pendingActionId = signal<string | null>(null);

  ngOnInit(): void {
    this.loadZaps();
  }

  protected loadZaps(): void {
    this.loading.set(true);
    this.loadError.set('');

    this.zapService.getZaps().subscribe({
      next: (zaps) => {
        this.zaps.set(zaps);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set('Unable to load your Zaps. Please try again.');
        this.loading.set(false);
      },
    });
  }

  protected toggleZap(zap: Zap): void {
    const nextStatus = zap.status === 'active' ? 'inactive' : 'active';
    this.pendingActionId.set(zap.id);
    this.actionError.set('');

    this.zapService.updateZap(zap.id, { status: nextStatus }).subscribe({
      next: (updatedZap) => {
        this.replaceZap(updatedZap);
        this.pendingActionId.set(null);
      },
      error: (error: unknown) => {
        this.actionError.set(
          this.getApiMessage(error) ?? 'Unable to update the Zap status. Please try again.',
        );
        this.pendingActionId.set(null);
      },
    });
  }

  protected deleteZap(zap: Zap): void {
    if (!window.confirm(`Delete "${zap.name}"? This action cannot be undone.`)) {
      return;
    }

    this.pendingActionId.set(zap.id);
    this.actionError.set('');

    this.zapService.deleteZap(zap.id).subscribe({
      next: () => {
        this.zaps.update((zaps) => zaps.filter((item) => item.id !== zap.id));
        this.pendingActionId.set(null);
      },
      error: () => {
        this.actionError.set('Unable to delete the Zap. Please try again.');
        this.pendingActionId.set(null);
      },
    });
  }

  private getApiMessage(error: unknown): string | null {
    if (!(error instanceof HttpErrorResponse)) {
      return null;
    }

    const body: unknown = error.error;

    if (typeof body === 'object' && body !== null && 'error' in body) {
      return typeof body.error === 'string' ? body.error : null;
    }

    return null;
  }

  private replaceZap(updatedZap: Zap): void {
    this.zaps.update((zaps) =>
      zaps.map((zap) => (zap.id === updatedZap.id ? updatedZap : zap)),
    );
  }
}
