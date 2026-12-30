import { NextRequest, NextResponse } from 'next/server';

import type { SubscriptionPlanId } from '@/lib/subscriptions/types';
import { createSubscriptionCheckout } from '@/lib/payments/mercadopago';
import { requireOrgResponsable, respuestaSinAcceso } from '@/lib/obra-access';

export async function POST(request: NextRequest) {
  try {
    // Quién paga y para qué organización sale de la sesión, no del body.
    const { user, orgId } = await requireOrgResponsable();
    const body = (await request.json().catch(() => ({}))) as { planId?: SubscriptionPlanId };
    if (!body.planId) {
      return NextResponse.json({ success: false, error: 'Elegí un plan.' }, { status: 400 });
    }
    const checkout = await createSubscriptionCheckout({
      planId: body.planId,
      payerEmail: user.email ?? null,
      externalReference: orgId,
    });
    return NextResponse.json({ success: true, data: checkout });
  } catch (error) {
    const sinAcceso = respuestaSinAcceso(error);
    if (sinAcceso) return sinAcceso;
    console.error('[payments.subscribe]', error);
    return NextResponse.json({ success: false, error: 'No se pudo crear la suscripción.' }, { status: 500 });
  }
}
