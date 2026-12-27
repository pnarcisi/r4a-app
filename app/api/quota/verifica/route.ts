import Stripe from "stripe";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const key = process.env.STRIPE_SECRET_KEY;
  const id = new URL(request.url).searchParams.get("session_id");
  if (!key || !id) {
    return NextResponse.json({ pagato: false }, { status: 400 });
  }
  const stripe = new Stripe(key);
  const session = await stripe.checkout.sessions.retrieve(id);
  return NextResponse.json({ pagato: session.payment_status === "paid" });
}
