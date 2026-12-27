"use client";

import { useState } from "react";

export default function QuotaPage() {
  const [caricamento, setCaricamento] = useState(false);
  const [errore, setErrore] = useState("");

   async function paga() {
    setCaricamento(true);
    setErrore("");
    const risposta = await fetch("/api/quota/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: "quota" }),
    });
    const dati = await risposta.json();
    if (dati.url) {
      window.location.href = dati.url;
    } else {
      setErrore(dati.error || "Errore nel pagamento");
      setCaricamento(false);
    }
  }


  return (
    <main style={{ padding: 24, maxWidth: 480, margin: "0 auto" }}>
      <h1>Quota associativa</h1>
      <p>Rainbow for Africa OdV. Quota annuale: 30 €. Validità: 12 mesi dal pagamento.</p>
      <button onClick={paga} disabled={caricamento} style={{ padding: 12, fontSize: 16 }}>
        {caricamento ? "Attendi..." : "Paga la quota 30 €"}
      </button>
      {errore && <p style={{ color: "red" }}>{errore}</p>}
    </main>
  );
}
