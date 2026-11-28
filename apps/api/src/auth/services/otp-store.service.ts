import { Injectable } from '@nestjs/common';

export interface OtpRecord {
  hash: string;
  attempts: number;
  expiresAt: number;
}

@Injectable()
export class OtpStore {
  private readonly store = new Map<string, OtpRecord>();

  // TTL: 10 minutes in milliseconds
  private readonly TTL_MS = 10 * 60 * 1000;
  // Maximum allowed attempts before blocking
  public static readonly MAX_ATTEMPTS = 5;

  async setOtp(phone: string, hash: string): Promise<void> {
    this.store.set(phone, {
      hash,
      attempts: 0,
      expiresAt: Date.now() + this.TTL_MS,
    });
  }

  async getRecord(phone: string): Promise<OtpRecord | null> {
    const record = this.store.get(phone);
    if (!record) return null;
    if (Date.now() > record.expiresAt) {
      this.store.delete(phone);
      return null;
    }
    return record;
  }

  async recordFailedAttempt(phone: string): Promise<number> {
    const record = await this.getRecord(phone);
    if (!record) return 0;

    record.attempts += 1;
    this.store.set(phone, record);
    return record.attempts;
  }

  async reset(phone: string): Promise<void> {
    this.store.delete(phone);
  }
}
