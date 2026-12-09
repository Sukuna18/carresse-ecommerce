"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Btn, Field, Panel, SwitchRow, TextInput } from "@/common/components/admin/kit";

/** Export CSV des commandes (Excel, Google Sheets), sur une période facultative. */
export function ExportOrdersButton() {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [archived, setArchived] = useState(false);

  function download() {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (archived) params.set("archived", "1");
    const query = params.toString();
    window.location.href = `/api/orders/export${query ? `?${query}` : ""}`;
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Exporter les commandes"
        className="grid h-10 w-10 place-items-center rounded-xl border border-[#E2DBD6] bg-white text-[#1C1917] hover:bg-[#FAF7F5]"
      >
        <Download className="h-[18px] w-[18px]" />
      </button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title="Exporter les commandes"
        footer={
          <>
            <Btn block onClick={() => setOpen(false)}>
              Annuler
            </Btn>
            <Btn block variant="primary" onClick={download}>
              <Download />
              Télécharger (CSV)
            </Btn>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-[0.88rem] text-[#57534E]">Un fichier CSV qui s&apos;ouvre dans Excel ou Google Sheets : une ligne par commande.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Du">
              <TextInput type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </Field>
            <Field label="Au">
              <TextInput type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </Field>
          </div>
          <p className="text-[0.78rem] text-[#78716C]">Laisse vide pour tout exporter.</p>
          <SwitchRow label="Inclure les archivées" checked={archived} onChange={setArchived} />
        </div>
      </Panel>
    </>
  );
}
