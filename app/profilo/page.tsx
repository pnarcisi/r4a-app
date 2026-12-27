"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Form = {
  full_name: string;
  phone: string;
  emergency_name: string;
  emergency_phone: string;
  emergency_relation: string;
};

const empty: Form = {
  full_name: "",
  phone: "",
  emergency_name: "",
  emergency_phone: "",
  emergency_relation: "",
};

export default function ProfiloPage() {
  const supabase = createClient();
  const [uid, setUid] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(empty);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);

  async function showPhoto(path: string | null) {
    if (!path) return setPhotoUrl(null);
    const { data } = await supabase.storage
      .from("avatars")
      .createSignedUrl(path, 3600);
    setPhotoUrl(data?.signedUrl ?? null);
  }

  useEffect(() => {
    async function load() {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        setMsg("Non sei collegato.");
        setLoading(false);
        return;
      }
      setUid(auth.user.id);
      const { data: p } = await supabase
        .from("profiles")
        .select("full_name, phone, photo_path")
        .eq("id", auth.user.id)
        .maybeSingle();
      const { data: pr } = await supabase
        .from("profile_private")
        .select("emergency_name, emergency_phone, emergency_relation")
        .eq("id", auth.user.id)
        .maybeSingle();
      if (!p || !pr) {
        setMsg("Profilo non trovato nel database. Avvisa l'amministratore.");
      } else {
        setForm({
          full_name: p.full_name ?? "",
          phone: p.phone ?? "",
          emergency_name: pr.emergency_name ?? "",
          emergency_phone: pr.emergency_phone ?? "",
          emergency_relation: pr.emergency_relation ?? "",
        });
        setPhotoPath(p.photo_path);
        await showPhoto(p.photo_path);
      }
      setLoading(false);
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function change(k: keyof Form, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !uid) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMsg("Usa una foto JPEG, PNG o WebP.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setMsg("La foto supera 2 MB.");
      return;
    }
    setMsg("Carico la foto...");
    const path = `${uid}/avatar`;
    const { error } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (error) {
      setMsg("Errore foto: " + error.message);
      return;
    }
    const { error: e2 } = await supabase
      .from("profiles")
      .update({ photo_path: path, updated_at: new Date().toISOString() })
      .eq("id", uid);
    if (e2) {
      setMsg("Errore salvataggio foto: " + e2.message);
      return;
    }
    setPhotoPath(path);
    await showPhoto(path);
    setMsg("Foto salvata.");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!uid) return;
    if (!photoPath) {
      setMsg("La foto è obbligatoria.");
      return;
    }
    if (!form.full_name.trim()) {
      setMsg("Inserisci nome e cognome.");
      return;
    }
    setMsg("Salvo...");
    const now = new Date().toISOString();
    const r1 = await supabase
      .from("profiles")
      .update({
        full_name: form.full_name.trim(),
        phone: form.phone.trim() || null,
        updated_at: now,
      })
      .eq("id", uid)
      .select();
    const r2 = await supabase
      .from("profile_private")
      .update({
        emergency_name: form.emergency_name.trim() || null,
        emergency_phone: form.emergency_phone.trim() || null,
        emergency_relation: form.emergency_relation.trim() || null,
        updated_at: now,
      })
      .eq("id", uid)
      .select();
    if (r1.error || r2.error) {
      setMsg("Errore: " + (r1.error?.message ?? r2.error?.message));
    } else if (!r1.data?.length || !r2.data?.length) {
      setMsg("Nessun profilo aggiornato. Avvisa l'amministratore.");
    } else {
      setMsg("Profilo salvato.");
    }
  }

  if (loading) return <p className="p-6">Carico...</p>;

  const input = "w-full rounded border p-2";

  return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-2xl font-semibold">Il mio profilo</h1>

      <div className="space-y-2">
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl}
            alt="Foto profilo"
            className="h-32 w-32 rounded-full object-cover"
          />
        ) : (
          <div className="flex h-32 w-32 items-center justify-center rounded-full border text-sm">
            Nessuna foto
          </div>
        )}
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhoto} />
        <p className="text-sm">Foto obbligatoria. Massimo 2 MB.</p>
      </div>

      <form onSubmit={save} className="space-y-3">
        <label className="block">
          Nome e cognome
          <input className={input} value={form.full_name}
            onChange={(e) => change("full_name", e.target.value)} />
        </label>
        <label className="block">
          Telefono (visibile ai soci con quota valida)
          <input className={input} value={form.phone}
            onChange={(e) => change("phone", e.target.value)} />
        </label>

        <h2 className="pt-2 text-lg font-semibold">Contatto di emergenza</h2>
        <p className="text-sm">Visibile solo a te.</p>
        <label className="block">
          Nome
          <input className={input} value={form.emergency_name}
            onChange={(e) => change("emergency_name", e.target.value)} />
        </label>
        <label className="block">
          Telefono
          <input className={input} value={form.emergency_phone}
            onChange={(e) => change("emergency_phone", e.target.value)} />
        </label>
        <label className="block">
          Relazione (es. madre, partner)
          <input className={input} value={form.emergency_relation}
            onChange={(e) => change("emergency_relation", e.target.value)} />
        </label>

        <button type="submit" className="rounded bg-black px-4 py-2 text-white">
          Salva
        </button>
      </form>

      {msg && <p className="text-sm">{msg}</p>}
    </main>
  );
}
