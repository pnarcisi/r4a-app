"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

function Esito() {
  const params = useSearchParams();
  const id = params.get("session_id");
  const [stato, setStato] = useState("Controllo in corso...");

  useEffect(() => {
    if (!id) {
      setStato("Nessun pagamento trovato.");
      return;
    }
    fetch(`/api/quota/verifica?session_id=${id}`)
      .then((r) => r.json())
      .then((d) =>
        setStato(d.pagato ? "Pagamento riuscito. Grazie!" : "Pagamento non completato.")
      )
      .catch(() => setStato("Errore nel controllo."));
  }, [id]);

  return <p>{stato}</p>;
}

export default function EsitoPage() {
  return (
    <main style={{ padding: 24, maxWidth: 480, margin: "0 auto" }}>
      <h1>Esito pagamento</h1>
      <Suspense fallback={<p>Caricamento...</p>}>
        <Esito />
      </Suspense>
    </main>
  );
}
