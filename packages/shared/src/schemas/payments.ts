import { z } from 'zod';

export const paymeRpcMethodSchema = z.enum([
  'CheckPerformTransaction',
  'CreateTransaction',
  'PerformTransaction',
  'CancelTransaction',
  'CheckTransaction',
  'GetStatement',
]);

export type PaymeRpcMethod = z.infer<typeof paymeRpcMethodSchema>;

/**
 * Payme sends provider-specific params. Critical fields (id/amount/account) are
 * validated here; extra fields are allowed and stored in `rawPayload` for audit.
 */
export const paymeParamsSchema = z
  .object({
    id: z.string().min(1).optional(),
    time: z.number().int().nonnegative().optional(),
    amount: z.number().int().nonnegative().optional(),
    account: z
      .object({
        order_id: z.string().min(1),
      })
      .passthrough()
      .optional(),
    reason: z.number().int().optional(),
    from: z.number().int().nonnegative().optional(),
    to: z.number().int().nonnegative().optional(),
  })
  .passthrough();

export const paymeRpcRequestSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number()]).nullable(),
  method: paymeRpcMethodSchema,
  params: paymeParamsSchema.default({}),
});

export type PaymeRpcRequest = z.infer<typeof paymeRpcRequestSchema>;

export const paymeRpcErrorSchema = z.object({
  code: z.number().int(),
  message: z.string(),
  data: z.string().optional(),
});

export type PaymeRpcError = z.infer<typeof paymeRpcErrorSchema>;

/** Click Shop API request fields (form-encoded or query string; values arrive as strings). */
export const clickWebhookSchema = z
  .object({
    click_trans_id: z.coerce.string().min(1),
    service_id: z.coerce.string().min(1),
    click_paydoc_id: z.coerce.string().optional(),
    merchant_trans_id: z.string().min(1),
    merchant_prepare_id: z.coerce.string().optional(),
    /** Click sends a decimal UZS string, e.g. "150000.00". Kept exact — never parsed as a float. */
    amount: z.coerce.string().regex(/^\d+(?:\.\d{1,2})?$/, 'INVALID_CLICK_AMOUNT'),
    action: z.coerce.number().int().min(0).max(1),
    error: z.coerce.number().int().optional(),
    error_note: z.string().optional(),
    sign_time: z.string().min(1),
    sign_string: z.string().min(1),
  })
  .passthrough();

export type ClickWebhookInput = z.infer<typeof clickWebhookSchema>;

export const clickWebhookResponseSchema = z.object({
  error: z.number().int(),
  error_note: z.string(),
  click_trans_id: z.string().optional(),
  merchant_trans_id: z.string().optional(),
  merchant_prepare_id: z.string().optional(),
});

export type ClickWebhookResponse = z.infer<typeof clickWebhookResponseSchema>;
