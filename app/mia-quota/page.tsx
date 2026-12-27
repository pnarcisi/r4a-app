import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function StatoQuota() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) {
    redirect("/auth/login");
  }

  const { data: quote, error } = await supabase
    .from("memberships")
    .select("valid_from, valid_until")
    .order("valid_until", { ascending: false })
    .limit(1);

  if (error) {
    console.error("MIA QUOTA:", error.message);
    return <p>Non riesco a leggere la quota. Riprova più tardi.</p>;
  }

  const ultima = quote?.[0];

  if (!ultima) {
    return (
      <div>
        <p>Non risulta nessuna quota pagata.</p>
        <Link href="/quota">Paga la quota 30 €</Link>
      </div>
    );
  }

  const adesso = new Date();
  const scadenza = new Date(ultima.valid_until);
  const attiva = scadenza > adesso;
  const giorni = Math.ceil(
    (scadenza.getTime() - adesso.getTime()) / (1000 * 60 * 60 * 24)
  );

  const formato = new Intl.DateTimeFormat("it-IT", {
    dateStyle: "long",
    timeZone: "Europe/Rome",
  });

  return (
    <div>
      <p>
        Stato: <strong>{attiva ? "Quota attiva" : "Quota scaduta"}</strong>
      </p>
      <p>Valida dal: {formato.format(new Date(ultima.valid_from))}</p>
      <p>
        {attiva ? "Scade il" : "Scaduta il"}: {formato.format(scadenza)}
      </p>
      {attiva && giorni <= 30 && <p>Mancano {giorni} giorni alla scadenza.</p>}
      {(!attiva || giorni <= 30) && (
        <Link href="/quota">
          {attiva ? "Rinnova la quota" : "Paga la quota 30 €"}
        </Link>
      )}
    </div>
  );
}

export default function MiaQuotaPage() {
  return (
    <main style={{ maxWidth: 480, margin: "40px auto", padding: 16 }}>
      <h1>La mia quota</h1>
      <Suspense fallback={<p>Caricamento…</p>}>
        <StatoQuota />
      </Suspense>
    </main>
  );
}
