import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { Partner } from './entities/partner.entity';
import { PartnerDutySession } from './entities/partner-duty-session.entity';
import { UpdateDutyDto } from './dto/duty.dto';

export type DutyStatusResponse = {
  onDuty: boolean;
  sessionId: string | null;
  startedAt: string | null;
  endedAt: string | null;
};

@Injectable()
export class DutyService {
  constructor(
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
    @InjectRepository(PartnerDutySession)
    private readonly dutySessionRepository: Repository<PartnerDutySession>,
  ) {}

  async getDutyStatus(userId: string): Promise<DutyStatusResponse> {
    const partner = await this.requirePartner(userId);
    const open = await this.findOpenSession(partner.id);
    return this.toResponse(open);
  }

  async updateDuty(userId: string, dto: UpdateDutyDto): Promise<DutyStatusResponse> {
    const partner = await this.requirePartner(userId);
    const open = await this.findOpenSession(partner.id);

    if (dto.onDuty) {
      if (open) {
        if (dto.deviceId && open.deviceId !== dto.deviceId) {
          open.deviceId = dto.deviceId;
          await this.dutySessionRepository.save(open);
        }
        return this.toResponse(open);
      }

      const session = this.dutySessionRepository.create({
        partnerId: partner.id,
        startedAt: new Date(),
        endedAt: null,
        deviceId: dto.deviceId ?? null,
        totalDistanceM: 0,
      });
      const saved = await this.dutySessionRepository.save(session);
      return this.toResponse(saved);
    }

    if (!open) {
      return this.toResponse(null);
    }

    open.endedAt = new Date();
    const closed = await this.dutySessionRepository.save(open);
    return this.toResponse(closed);
  }

  private async requirePartner(userId: string): Promise<Partner> {
    const partner = await this.partnerRepository.findOne({ where: { userId } });
    if (!partner) {
      throw new NotFoundException({
        code: 'PARTNER_NOT_FOUND',
        message: 'Partner profile not found for authenticated user',
        correlationId: crypto.randomUUID(),
      });
    }
    return partner;
  }

  private async findOpenSession(partnerId: string): Promise<PartnerDutySession | null> {
    return this.dutySessionRepository.findOne({
      where: { partnerId, endedAt: IsNull() },
      order: { startedAt: 'DESC' },
    });
  }

  private toResponse(session: PartnerDutySession | null): DutyStatusResponse {
    if (!session) {
      return { onDuty: false, sessionId: null, startedAt: null, endedAt: null };
    }
    const onDuty = session.endedAt == null;
    return {
      onDuty,
      sessionId: session.id,
      startedAt: session.startedAt.toISOString(),
      endedAt: session.endedAt ? session.endedAt.toISOString() : null,
    };
  }
}
