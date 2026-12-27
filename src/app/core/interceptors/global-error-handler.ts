import { ErrorHandler, Injectable, Injector, inject } from '@angular/core';
import { NotificationService } from '../services/notification.service';

/**
 * Catches errors nobody handled (e.g. a failed IndexedDB write in an event
 * handler) and shows a toast instead of failing silently.
 *
 * Note: there is no HTTP layer yet. When REST repositories are added, put
 * HttpInterceptorFn implementations (auth headers, retry, error mapping) in
 * this folder and register them with provideHttpClient(withInterceptors([...])).
 */
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly injector = inject(Injector);
  private lastMessage = '';
  private lastAt = 0;

  handleError(error: unknown): void {
    console.error(error);
    const err = (error as { rejection?: unknown })?.rejection ?? error;
    const message = (err as Error)?.message ?? 'Something went wrong.';
    // Avoid a storm of identical toasts.
    const now = Date.now();
    if (message === this.lastMessage && now - this.lastAt < 3000) return;
    this.lastMessage = message;
    this.lastAt = now;
    try {
      this.injector.get(NotificationService).error('Unexpected error:', err);
    } catch {
      /* notification infrastructure not ready */
    }
  }
}
