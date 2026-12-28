"use client";

import { useState } from "react";
import { checkGoodsRequest, holdGoodsRequest } from "@/entities/goods-request/api";
import { requestDocument, type GoodsRequest, type StoreReturn } from "@/entities/goods-request/model";
import { localToday } from "@/entities/markdown/model";
import type { RequestsData } from "./use-requests";
import { RequestDrawer, ReturnDrawer, WriteoffDrawer } from "./request-drawer";
import type { Doc } from "./request-ui";

// The right panel of «Заявки» and «Документы»: a request, a document with its requests or a return made without a
// request — one at a time, they open in place of each other.
export type Opened = { kind: "request"; id: number } | { kind: "document"; key: string } | { kind: "return"; id: string } | null;

export function RequestPanels({ data, requests, returns, docs, opened, onOpen }: {
 data: RequestsData; requests: GoodsRequest[]; returns: StoreReturn[]; docs: Map<string, Doc>; opened: Opened; onOpen: (v: Opened) => void;
}) {
 const { now, replace, say, reload } = data;
 const [busy, setBusy] = useState(false);
 const close = () => onOpen(null), openRequest = (r: GoodsRequest) => onOpen({ kind: "request", id: r.id });
 // An action of the card that leaves it open: the check of an automatic approval, stopping it.
 async function act(r: GoodsRequest, change: (id: number) => Promise<GoodsRequest>, done: string) {
  setBusy(true);
  try { replace(await change(r.id)); say(done); } catch (e) { say((e as Error).message); reload(); } finally { setBusy(false); }
 }
 if (!opened) return null;
 if (opened.kind === "return") return <ReturnDrawer key={opened.id} id={opened.id} head={returns.find(v => v.id === opened.id) ?? null} doc={null} now={now} onClose={close} onOpen={openRequest} />;
 if (opened.kind === "document") {
  const d = docs.get(opened.key);
  if (!d) return null;
  return d.kind === "return" ? <ReturnDrawer key={d.key} id={d.returnID} head={null} doc={d} now={now} onClose={close} onOpen={openRequest} /> : <WriteoffDrawer key={d.key} d={d} now={now} onClose={close} onOpen={openRequest} />;
 }
 const r = requests.find(v => v.id === opened.id);
 if (!r) return null;
 const key = requestDocument(r)?.key;
 return <RequestDrawer key={r.id} r={r} doc={key ? docs.get(key) ?? null : null} now={now} rules={data.rules} discounts={data.discounts} today={localToday(now)} onClose={close} onChanged={v => { replace(v); close(); }} onReopened={replace} onToast={say} onConflict={reload}
  onCheck={() => void act(r, checkGoodsRequest, `№ ${r.id} отмечена проверенной`)} onHold={() => void act(r, holdGoodsRequest, `№ ${r.id}: автосогласование остановлено`)} acting={busy} onOpenDoc={d => onOpen({ kind: "document", key: d.key })} />;
}
