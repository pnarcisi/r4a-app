import Stripe from "stripe";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const key = process.env.STRIPE_SECRET_KEY;
  const segreto = process.env.STRIPE_WEBHOOK_SECRET;
  const firma = request.headers.get("stripe-signature");
  if (!key || !segreto || !firma) {
    return NextResponse.json({ error: "Configurazione mancante" }, { status: 400 });
  }

  const stripe = new Stripe(key);
  const testo = await request.text();

  let evento: Stripe.Event;
  try {
    evento = stripe.webhooks.constructEvent(testo, firma, segreto);
  } catch {
    return NextResponse.json({ error: "Firma non valida" }, { status: 400 });
  }

  const admin = createAdminClient();

  if (
    evento.type === "checkout.session.completed" ||
    evento.type === "checkout.session.async_payment_succeeded"
  ) {
    const sessione = evento.data.object as Stripe.Checkout.Session;

    if (sessione.payment_status === "paid") {
      const adesso = new Date();
      const scadenza = new Date(adesso);
      scadenza.setFullYear(scadenza.getFullYear() + 1);

      const { data: riga, error: erroreAgg } = await admin
        .from("pagamenti")
        .update({
          stato: "pagato",
          pagato_il: adesso.toISOString(),
          scade_il: scadenza.toISOString(),
        })
        .eq("stripe_session_id", sessione.id)
        .eq("stato", "in_attesa")
        .select("tipo, user_id")
        .maybeSingle();

      if (erroreAgg) {
        console.error("WEBHOOK UPDATE:", erroreAgg.message, erroreAgg.hint);
        return NextResponse.json({ error: "Errore aggiornamento" }, { status: 500 });
      }

      if (!riga) {
        console.error("WEBHOOK: nessuna riga in_attesa per", sessione.id);
      }

      if (riga && riga.tipo === "quota" && riga.user_id) {
        const { error: erroreMem } = await admin.from("memberships").insert({
          user_id: riga.user_id,
          valid_from: adesso.toISOString(),
          valid_until: scadenza.toISOString(),
          source: "stripe",
        });

        if (erroreMem) {
          console.error("WEBHOOK MEMBERSHIP:", erroreMem.message, erroreMem.hint);
          return NextResponse.json({ error: "Errore membership" }, { status: 500 });
        }
      }
    }
  }

  if (evento.type === "checkout.session.expired") {
    const sessione = evento.data.object as Stripe.Checkout.Session;
    const { error: erroreScad } = await admin
      .from("pagamenti")
      .update({ stato: "fallito" })
      .eq("stripe_session_id", sessione.id)
      .eq("stato", "in_attesa");

    if (erroreScad) {
      console.error("WEBHOOK SCADUTA:", erroreScad.message, erroreScad.hint);
      return NextResponse.json({ error: "Errore sessione scaduta" }, { status: 500 });
    }
  }

  return NextResponse.json({ ricevuto: true });
}
