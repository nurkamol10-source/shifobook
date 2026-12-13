import { Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { waitlistSchema, type WaitlistInput, type WaitlistResponse } from '@shifobook/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodBody } from '../../common/decorators/zod.decorators';
import type { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { WaitlistService } from './waitlist.service';

@ApiTags('waitlist')
@ApiBearerAuth('access-token')
@Controller('waitlist')
@Roles('PATIENT')
export class WaitlistController {
  constructor(private readonly waitlistService: WaitlistService) {}

  @Post()
  @ApiOperation({ summary: 'Subscribe to a slot-opening alert for a doctor and Tashkent date' })
  async subscribe(
    @CurrentUser() user: JwtUser,
    @ZodBody(waitlistSchema) body: WaitlistInput,
  ): Promise<WaitlistResponse> {
    return { entry: await this.waitlistService.subscribe(user.sub, body) };
  }
}
