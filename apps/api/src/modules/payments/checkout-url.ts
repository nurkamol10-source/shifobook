import type { ConfigService } from '@nestjs/config';
import { tiyinToUzs } from '@shifobook/shared';

export interface CheckoutUrlInput {
  appointmentId: string;
  bookingCode: string;
  amountTiyin: bigint;
}

/**
 * Payme checkout URL. The base64 payload is the documented `checkout.paycom.uz`
 * format; amounts are tiyin and stay strings to avoid precision loss.
 */
export function buildPaymeCheckoutUrl(
  configService: ConfigService,
  input: CheckoutUrlInput,
): string {
  const merchantId = configService.getOrThrow<string>('PAYME_MERCHANT_ID');
  const returnUrl = `${configService.getOrThrow<string>('PATIENT_APP_URL')}/bookings`;
  const payload = [
    `m=${merchantId}`,
    `ac.order_id=${input.appointmentId}`,
    `a=${input.amountTiyin.toString()}`,
    'l=uz',
    `c=${returnUrl}`,
    `ct=${input.bookingCode}`,
  ].join(';');
  const base = configService.getOrThrow<string>('PAYME_PAYMENT_URL').replace(/\/+$/, '');
  return `${base}/${Buffer.from(payload, 'utf8').toString('base64')}`;
}

/** Click checkout URL. Click expects the amount in whole UZS, not tiyin. */
export function buildClickCheckoutUrl(
  configService: ConfigService,
  input: CheckoutUrlInput,
): string {
  const base = configService.getOrThrow<string>('CLICK_PAYMENT_URL');
  const params = new URLSearchParams({
    service_id: configService.getOrThrow<string>('CLICK_SERVICE_ID'),
    merchant_id: configService.getOrThrow<string>('CLICK_MERCHANT_ID'),
    amount: tiyinToUzs(input.amountTiyin).toString(),
    transaction_param: input.appointmentId,
    return_url: `${configService.getOrThrow<string>('PATIENT_APP_URL')}/bookings`,
  });
  return `${base}?${params.toString()}`;
}
