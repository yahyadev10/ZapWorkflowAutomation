import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-login',
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly route = inject(ActivatedRoute);

  protected readonly errorMessage = signal(
    this.route.snapshot.queryParamMap.get('error')
      ? 'GitHub sign-in could not be completed. Please try again.'
      : '',
  );
}
