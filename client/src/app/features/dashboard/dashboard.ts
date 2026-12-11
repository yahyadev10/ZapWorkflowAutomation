import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { GitHubService } from '../../core/services/github.service';
import { GitHubConnectionStatus } from '../../shared/models/github';
import { ZapList } from '../zaps/zap-list/zap-list';

interface HealthResponse {
  status: 'healthy' | 'unhealthy';
  database: 'connected' | 'disconnected';
  timestamp: string;
}

@Component({
  selector: 'app-dashboard',
  imports: [ZapList],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly githubService = inject(GitHubService);
  private readonly router = inject(Router);

  protected readonly user = this.authService.user;
  protected readonly health = signal<HealthResponse | null>(null);
  protected readonly healthLoading = signal(true);
  protected readonly healthError = signal('');
  protected readonly logoutPending = signal(false);
  protected readonly logoutError = signal('');
  protected readonly avatarError = signal(false);
  protected readonly githubStatus = signal<GitHubConnectionStatus | 'checking' | 'unavailable'>(
    'checking',
  );

  ngOnInit(): void {
    this.loadGitHubStatus();
    this.http.get<HealthResponse>('/api/health').subscribe({
      next: (response) => {
        this.health.set(response);
        this.healthLoading.set(false);
      },
      error: () => {
        this.healthError.set('The application services are currently unavailable.');
        this.healthLoading.set(false);
      },
    });
  }

  protected githubStatusLabel(): string {
    switch (this.githubStatus()) {
      case 'checking':
        return 'Checking GitHub connection...';
      case 'connected':
        return 'GitHub connected';
      case 'token_expired':
        return 'GitHub token needs renewal';
      case 'not_configured':
        return 'GitHub token unavailable';
      case 'unavailable':
        return 'Unable to verify GitHub connection';
    }
  }

  protected githubConnectionTone(): 'checking' | 'success' | 'warning' {
    return this.githubStatus() === 'checking'
      ? 'checking'
      : this.githubStatus() === 'connected'
        ? 'success'
        : 'warning';
  }

  protected showReconnect(): boolean {
    return this.githubStatus() === 'token_expired' || this.githubStatus() === 'not_configured';
  }

  private loadGitHubStatus(): void {
    this.githubService.getConnectionStatus().subscribe({
      next: (status) => this.githubStatus.set(status),
      error: () => this.githubStatus.set('unavailable'),
    });
  }

  protected onAvatarError(): void {
    this.avatarError.set(true);
  }

  protected signOut(): void {
    if (this.logoutPending()) {
      return;
    }

    this.logoutPending.set(true);
    this.logoutError.set('');

    this.authService.logout().subscribe({
      next: () => {
        this.logoutPending.set(false);
        void this.router.navigate(['/login']);
      },
      error: () => {
        this.logoutPending.set(false);
        this.logoutError.set('Unable to sign out. Please try again.');
      },
    });
  }
}
