import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export interface PayPalLineItem {
  name: string;
  quantity: number;
  unitPriceCents: number;
}

export interface PayPalCreateOrderResult {
  paypalOrderId: string;
  approveUrl: string;
}

export interface PayPalCaptureResult {
  status: string;
  captureId: string | null;
  customOrderId: string | null;
}

interface PayPalOAuthResponse {
  access_token?: string;
}

interface PayPalLink {
  href?: string;
  rel?: string;
}

interface PayPalOrderApiResponse {
  id?: string;
  status?: string;
  links?: PayPalLink[];
  purchase_units?: Array<{
    reference_id?: string;
    custom_id?: string;
    payments?: {
      captures?: Array<{
        id?: string;
        status?: string;
        custom_id?: string;
      }>;
    };
  }>;
}

function formatCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function isPayPalConfigured(): boolean {
  return Boolean(env.PAYPAL_CLIENT_ID.trim() && env.PAYPAL_CLIENT_SECRET.trim());
}

async function getPayPalAccessToken(): Promise<string> {
  const credentials = Buffer.from(
    `${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`,
    'utf-8',
  ).toString('base64');

  const response = await fetch(`${env.PAYPAL_API_BASE}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new AppError(
      502,
      'PAYPAL_AUTH_ERROR',
      `PayPal OAuth2 failed with HTTP ${response.status}${errorText ? `: ${errorText}` : ''}`,
    );
  }

  const payload = (await response.json()) as PayPalOAuthResponse;
  if (!payload.access_token) {
    throw new AppError(502, 'PAYPAL_AUTH_ERROR', 'PayPal did not return an access_token');
  }

  return payload.access_token;
}

export async function createPayPalOrder(
  orderId: string,
  totalCents: number,
  items: PayPalLineItem[],
): Promise<PayPalCreateOrderResult> {
  const accessToken = await getPayPalAccessToken();
  const totalValue = formatCents(totalCents);

  const response = await fetch(`${env.PAYPAL_API_BASE}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: orderId,
          custom_id: orderId,
          amount: {
            currency_code: 'EUR',
            value: totalValue,
            breakdown: {
              item_total: {
                currency_code: 'EUR',
                value: totalValue,
              },
            },
          },
          items: items.map((item) => ({
            name: item.name.slice(0, 127),
            quantity: String(item.quantity),
            unit_amount: {
              currency_code: 'EUR',
              value: formatCents(item.unitPriceCents),
            },
          })),
        },
      ],
      application_context: {
        brand_name: 'Kovexo',
        user_action: 'PAY_NOW',
        return_url: `${env.CLIENT_ORIGIN}/checkout/success`,
        cancel_url: `${env.CLIENT_ORIGIN}/cart`,
      },
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new AppError(
      502,
      'PAYPAL_CREATE_ORDER_ERROR',
      `PayPal order creation failed (HTTP ${response.status})${errorText ? `: ${errorText}` : ''}`,
    );
  }

  const data = (await response.json()) as PayPalOrderApiResponse;
  const approveLink = data.links?.find(
    (link) => link.rel === 'approve' || link.rel === 'payer-action',
  );

  if (!data.id || !approveLink?.href) {
    throw new AppError(
      502,
      'PAYPAL_CREATE_ORDER_ERROR',
      'PayPal did not return an order ID or approval URL',
    );
  }

  return {
    paypalOrderId: data.id,
    approveUrl: approveLink.href,
  };
}

export async function capturePayPalOrder(paypalOrderId: string): Promise<PayPalCaptureResult> {
  const accessToken = await getPayPalAccessToken();

  const response = await fetch(
    `${env.PAYPAL_API_BASE}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(12_000),
    },
  );

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new AppError(
      502,
      'PAYPAL_CAPTURE_ERROR',
      `PayPal capture failed (HTTP ${response.status})${errorText ? `: ${errorText}` : ''}`,
    );
  }

  const data = (await response.json()) as PayPalOrderApiResponse;
  const firstUnit = data.purchase_units?.[0];
  const firstCapture = firstUnit?.payments?.captures?.[0];
  const status = firstCapture?.status ?? data.status ?? 'UNKNOWN';

  if (status !== 'COMPLETED') {
    throw new AppError(402, 'PAYPAL_NOT_COMPLETED', `PayPal capture status is "${status}"`);
  }

  return {
    status,
    captureId: firstCapture?.id ?? null,
    customOrderId:
      firstCapture?.custom_id ?? firstUnit?.custom_id ?? firstUnit?.reference_id ?? null,
  };
}

export interface PayPalWebhookHeaders {
  authAlgo?: string;
  certUrl?: string;
  transmissionId?: string;
  transmissionSig?: string;
  transmissionTime?: string;
}

export async function verifyPayPalWebhookSignature(
  headers: PayPalWebhookHeaders,
  webhookEvent: unknown,
): Promise<boolean> {
  if (!env.PAYPAL_WEBHOOK_ID.trim() || !isPayPalConfigured()) {
    return true;
  }

  if (
    !headers.authAlgo ||
    !headers.certUrl ||
    !headers.transmissionId ||
    !headers.transmissionSig ||
    !headers.transmissionTime
  ) {
    return false;
  }

  const accessToken = await getPayPalAccessToken();
  const response = await fetch(`${env.PAYPAL_API_BASE}/v1/notifications/verify-webhook-signature`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      auth_algo: headers.authAlgo,
      cert_url: headers.certUrl,
      transmission_id: headers.transmissionId,
      transmission_sig: headers.transmissionSig,
      transmission_time: headers.transmissionTime,
      webhook_id: env.PAYPAL_WEBHOOK_ID,
      webhook_event: webhookEvent,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    return false;
  }

  const data = (await response.json()) as { verification_status?: string };
  return data.verification_status === 'SUCCESS';
}
