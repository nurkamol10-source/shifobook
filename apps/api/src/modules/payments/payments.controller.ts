import { Body, Controller, Headers, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { clickWebhookSchema, type ClickWebhookResponse } from '@shifobook/shared';
import { Public } from '../../common/decorators/public.decorator';
import { PaymentsService, type PaymeRpcResponse } from './payments.service';

@ApiTags('webhooks')
@Controller('webhooks')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Public()
  @Post('payme')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Payme Merchant API JSON-RPC 2.0 endpoint' })
  async payme(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: unknown,
  ): Promise<PaymeRpcResponse> {
    return this.paymentsService.handlePayme(authorization, body);
  }

  @Public()
  @Post('click')
  @HttpCode(HttpStatus.OK)
  @ApiExcludeEndpoint()
  async click(
    @Body() body: Record<string, unknown>,
    @Query() query: Record<string, unknown>,
  ): Promise<ClickWebhookResponse> {
    const merged = { ...query, ...body };
    const parsed = clickWebhookSchema.safeParse(merged);
    if (!parsed.success) {
      return {
        error: -1,
        error_note: 'Invalid request',
        ...(typeof merged.click_trans_id === 'string'
          ? { click_trans_id: merged.click_trans_id }
          : {}),
        ...(typeof merged.merchant_trans_id === 'string'
          ? { merchant_trans_id: merged.merchant_trans_id }
          : {}),
      };
    }
    const rawAmount = String(merged.amount ?? '');
    return this.paymentsService.handleClick(parsed.data, rawAmount);
  }
}
