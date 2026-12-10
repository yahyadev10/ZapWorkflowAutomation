import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { ZapService } from '../../../core/services/zap.service';
import { ZapStatus } from '../../../shared/models/zap';

@Component({
  selector: 'app-zap-editor',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './zap-editor.html',
  styleUrl: './zap-editor.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZapEditor implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly zapService = inject(ZapService);

  protected readonly zapId = signal<string | null>(null);
  protected readonly isEdit = computed(() => this.zapId() !== null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal('');
  protected readonly saveError = signal('');

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    status: new FormControl<ZapStatus>('inactive', { nonNullable: true }),
  });

  ngOnInit(): void {
    const zapId = this.route.snapshot.paramMap.get('id');

    if (!zapId) {
      this.loading.set(false);
      return;
    }

    this.zapId.set(zapId);
    this.zapService.getZap(zapId).subscribe({
      next: (zap) => {
        this.form.patchValue({ name: zap.name, status: zap.status });
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(this.getApiMessage(error) ?? 'Unable to load this Zap.');
        this.loading.set(false);
      },
    });
  }

  protected save(): void {
    const name = this.form.controls.name.value.trim();

    if (!name) {
      this.form.controls.name.setErrors({ required: true });
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.saveError.set('');
    const zapId = this.zapId();
    const input = { name, status: this.form.controls.status.value };
    const request = zapId
      ? this.zapService.updateZap(zapId, input)
      : this.zapService.createZap(input);

    request.subscribe({
      next: () => {
        this.saving.set(false);
        void this.router.navigate(['/dashboard']);
      },
      error: (error: unknown) => {
        this.saveError.set(this.getApiMessage(error) ?? 'Unable to save the Zap.');
        this.saving.set(false);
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
}
