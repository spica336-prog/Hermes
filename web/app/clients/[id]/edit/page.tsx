"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ClientForm } from "@/components/ClientForm";
import { api, type Client } from "@/lib/api";

export default function EditClientPage() {
  const { id } = useParams<{ id: string }>();
  const [client, setClient] = useState<Client | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.client(id).then(setClient).catch((e) => setError(e.message));
  }, [id]);

  return (
    <>
      <h1>編輯客戶資料</h1>
      {error && <p className="error">{error}</p>}
      {client ? <ClientForm initial={client} /> : !error && <p className="muted">載入中…</p>}
    </>
  );
}
