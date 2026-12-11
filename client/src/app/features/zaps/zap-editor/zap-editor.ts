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

import { CopilotService } from '../../../core/services/copilot.service';
import { ZapService } from '../../../core/services/zap.service';
import {
  ZapActionApp,
  ZapActionCreateInput,
  ZapActionEvent,
  ZapActionUpdateInput,
  ZapStatus,
} from '../../../shared/models/zap';

const repositoryPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const discordWebhookPattern =
  /^https:\/\/(?:(?:www\.)?discord(?:app)?\.com|(?:canary\.|ptb\.)?discord\.com)\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+\/?$/;
const slackWebhookPattern =
  /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/?$/;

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
  private readonly copilotService = inject(CopilotService);

  protected readonly zapId = signal<string | null>(null);
  protected readonly isEdit = computed(() => this.zapId() !== null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal('');
  protected readonly saveError = signal('');
  protected readonly generatingDraft = signal(false);
  protected readonly copilotError = signal('');
  protected readonly copilotMessage = signal('');
  protected readonly originalActionApp = signal<ZapActionApp>('github');

  protected readonly copilotForm = new FormGroup({
    prompt: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(5), Validators.maxLength(1000)],
    }),
  });

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    status: new FormControl<ZapStatus>('inactive', { nonNullable: true }),
    triggerApp: new FormControl<'github'>('github', { nonNullable: true }),
    triggerEvent: new FormControl<'pull_request.opened'>('pull_request.opened', {
      nonNullable: true,
    }),
    repository: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(100),
        Validators.pattern(repositoryPattern),
      ],
    }),
    actionApp: new FormControl<ZapActionApp>('github', { nonNullable: true }),
    actionEvent: new FormControl<ZapActionEvent>(
      'pull_request.create_comment',
      { nonNullable: true },
    ),
    webhookUrl: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(2048), Validators.pattern(discordWebhookPattern)],
    }),
    commentTemplate: new FormControl('Thanks for opening this PR!', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(10000)],
    }),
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
        this.originalActionApp.set(zap.action.app);
        this.form.patchValue({
          name: zap.name,
          status: zap.status,
          triggerApp: zap.trigger.app,
          triggerEvent: zap.trigger.event,
          repository: zap.trigger.config.repository,
          actionApp: zap.action.app,
          actionEvent: zap.action.event,
          commentTemplate: zap.action.config.commentTemplate,
        });
        this.updateCommentValidators();
        this.updateWebhookValidators();
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(this.getApiMessage(error) ?? 'Unable to load this Zap.');
        this.loading.set(false);
      },
    });
  }

  protected generateDraft(): void {
    const prompt = this.copilotForm.controls.prompt.value.trim();
    this.copilotForm.controls.prompt.setValue(prompt, { emitEvent: false });

    if (!prompt) {
      this.copilotForm.controls.prompt.setErrors({ required: true });
    }

    if (this.copilotForm.invalid) {
      this.copilotForm.markAllAsTouched();
      return;
    }

    this.generatingDraft.set(true);
    this.copilotError.set('');
    this.copilotMessage.set('');

    this.copilotService.generateDraft(prompt).subscribe({
      next: (draft) => {
        this.form.patchValue({
          name: draft.name,
          status: 'inactive',
          triggerApp: draft.trigger.app,
          triggerEvent: draft.trigger.event,
          repository: draft.trigger.config.repository,
          actionApp: draft.action.app,
          actionEvent: draft.action.event,
          commentTemplate: draft.action.config.commentTemplate,
          webhookUrl: '',
        });
        this.updateCommentValidators();
        this.updateWebhookValidators();
        this.generatingDraft.set(false);
        this.copilotMessage.set(
          'Draft generated. Review the repository and comment, then save and activate manually.',
        );
      },
      error: (error: unknown) => {
        this.copilotError.set(this.getApiMessage(error) ?? 'Unable to generate the draft.');
        this.generatingDraft.set(false);
      },
    });
  }

  protected commentMaxLength(): number {
    return ['discord', 'slack'].includes(this.form.controls.actionApp.value) ? 2000 : 10000;
  }

  protected onActionAppChange(): void {
    const actionApp = this.form.controls.actionApp.value;

    this.form.controls.actionEvent.setValue(
      actionApp === 'discord'
        ? 'discord.post_message'
        : actionApp === 'slack'
          ? 'slack.post_message'
          : 'pull_request.create_comment',
    );
    this.updateCommentValidators();
    this.updateWebhookValidators();

    if (actionApp === 'github') {
      this.form.controls.webhookUrl.setValue('');
    }
  }

  protected save(): void {
    const name = this.form.controls.name.value.trim();
    const repository = this.form.controls.repository.value.trim();
    const commentTemplate = this.form.controls.commentTemplate.value.trim();
    const actionApp = this.form.controls.actionApp.value;
    const webhookUrl = this.form.controls.webhookUrl.value.trim();

    if (actionApp === 'discord' && !webhookUrl && this.originalActionApp() !== 'discord') {
      this.form.controls.webhookUrl.setErrors({ required: true });
    }

    if (actionApp === 'slack' && !webhookUrl && this.originalActionApp() !== 'slack') {
      this.form.controls.webhookUrl.setErrors({ required: true });
    }

    if (!name) {
      this.form.controls.name.setErrors({ required: true });
    }

    if (!repository) {
      this.form.controls.repository.setErrors({ required: true });
    }

    if (!commentTemplate) {
      this.form.controls.commentTemplate.setErrors({ required: true });
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.saveError.set('');
    const zapId = this.zapId();
    const action: ZapActionCreateInput | ZapActionUpdateInput =
      actionApp === 'discord'
        ? {
            app: 'discord',
            event: 'discord.post_message',
            config: {
              commentTemplate,
              ...(webhookUrl ? { webhookUrl } : {}),
            },
          }
        : actionApp === 'slack'
          ? {
              app: 'slack',
              event: 'slack.post_message',
              config: {
                commentTemplate,
                ...(webhookUrl ? { webhookUrl } : {}),
              },
            }
          : {
              app: 'github',
              event: 'pull_request.create_comment',
              config: { commentTemplate },
            };
    const request = zapId
      ? this.zapService.updateZap(zapId, {
          name,
          status: this.form.controls.status.value,
          trigger: {
            app: this.form.controls.triggerApp.value,
            event: this.form.controls.triggerEvent.value,
            config: { repository },
          },
          action,
        })
      : this.zapService.createZap({
          name,
          status: this.form.controls.status.value,
          trigger: {
            app: this.form.controls.triggerApp.value,
            event: this.form.controls.triggerEvent.value,
            config: { repository },
          },
          action: action as ZapActionCreateInput,
        });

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

  private updateWebhookValidators(): void {
    const actionApp = this.form.controls.actionApp.value;
    const validators = [Validators.maxLength(2048)];

    if (actionApp === 'discord') {
      validators.push(Validators.pattern(discordWebhookPattern));
    }

    if (actionApp === 'slack') {
      validators.push(Validators.pattern(slackWebhookPattern));
    }

    this.form.controls.webhookUrl.setValidators(validators);
    this.form.controls.webhookUrl.updateValueAndValidity({ emitEvent: false });
  }

  private updateCommentValidators(): void {
    const commentTemplate = this.form.controls.commentTemplate;
    commentTemplate.setValidators([Validators.required, Validators.maxLength(this.commentMaxLength())]);
    commentTemplate.updateValueAndValidity({ emitEvent: false });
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
