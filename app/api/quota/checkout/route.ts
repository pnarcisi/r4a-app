import Stripe from "stripe";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const MIN_CENT = 500;
const MAX_CENT = 100000;

function errore(messaggio: string, status: number) {
  return NextResponse.json({ error: messaggio }, { status });
}

function pulisci(v: unknown, max: number) {
  return typeof v === "string" ? v.trim().slice(0, max) || null : null;
}

export async function POST(request: Request) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return errore("Chiave Stripe mancante", 500);

  const body = await request.json().catch(() => ({}));
  const tipo = body.tipo;
  if (!["quota", "donazione", "corso"].includes(tipo)) {
    return errore("Tipo di pagamento non valido", 400);
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (tipo !== "donazione" && !user) {
    return errore("Devi accedere per pagare", 401);
  }

  let importo = 3000;
  if (tipo !== "quota") {
    importo = Math.round(Number(body.importo_euro) * 100);
    if (!Number.isFinite(importo) || importo < MIN_CENT || importo > MAX_CENT) {
      return errore("Importo non valido (da 5 a 1000 euro)", 400);
    }
  }

  const motivazione = pulisci(body.motivazione, 300);
  const nomeCorso = tipo === "corso" ? pulisci(body.nome_corso, 120) : null;
  let email = user?.email ?? null;
  let codiceFiscale: string | null = null;

  if (tipo === "corso" && !nomeCorso) {
    return errore("Inserisci il nome del corso", 400);
  }
  if (tipo === "donazione") {
    email = pulisci(body.email, 200);
    codiceFiscale = pulisci(body.codice_fiscale, 16)?.toUpperCase() ?? null;
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return errore("Email non valida", 400);
    }
    if (!codiceFiscale || !/^[A-Z0-9]{16}$/.test(codiceFiscale)) {
      return errore("Codice fiscale non valido", 400);
    }
  }

  const nomi = {
    quota: "Quota associativa Rainbow for Africa - 12 mesi",
    donazione: "Donazione a Rainbow for Africa",
    corso: `Corso: ${nomeCorso}`,
  } as const;

  const stripe = new Stripe(key);
  const origin = new URL(request.url).origin;

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: email ?? undefined,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: importo,
          product_data: { name: nomi[tipo as keyof typeof nomi] },
        },
      },
    ],
    success_url: `${origin}/quota/esito?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/quota`,
  });

  const admin = createAdminClient();
  const { error } = await admin.from("pagamenti").insert({
    user_id: user?.id ?? null,
    tipo,
    importo_cent: importo,
    motivazione,
    nome_corso: nomeCorso,
    codice_fiscale: codiceFiscale,
    email,
    stripe_session_id: session.id,
    stato: "in_attesa",
  });
  if (error) {
    console.error("ERRORE PAGAMENTI:", error.message, error.details, error.hint);
    return errore("Errore nel salvataggio del pagamento", 500);
  }

  return NextResponse.json({ url: session.url });
}
