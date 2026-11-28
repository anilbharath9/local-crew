import { Injectable } from '@nestjs/common';

/**
 * In-process 60-second notification storm suppression (Req 44.3 / Task 89).
 * Key shape: `${eventType}:${entityId}:${deviceId}`
 */
@Injectable()
export class NotificationDedupStore {
  static readonly WINDOW_MS = 60_000;

  private readonly seen = new Map<string, number>();

  /**
   * Returns true if this key was already claimed within the window (duplicate → suppress).
   * Returns false if this is the first claim (caller should send).
   */
  claim(eventType: string, entityId: string, deviceId: string, now = Date.now()): boolean {
    this.prune(now);
    const key = `${eventType}:${entityId}:${deviceId}`;
    const expiresAt = this.seen.get(key);
    if (expiresAt !== undefined && expiresAt > now) {
      return true;
    }
    this.seen.set(key, now + NotificationDedupStore.WINDOW_MS);
    return false;
  }

  /** Test helper: clear all claims. */
  reset(): void {
    this.seen.clear();
  }

  private prune(now: number): void {
    for (const [key, expiresAt] of this.seen) {
      if (expiresAt <= now) {
        this.seen.delete(key);
      }
    }
  }
}
