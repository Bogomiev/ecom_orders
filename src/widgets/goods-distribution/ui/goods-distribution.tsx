"use client";

import { usePermissions } from "@/shared/lib/permissions";
import { useIsStoreAuthorized, useSelectedStore } from "@/entities/store";
import { ProductInfoDialog } from "./product-info-dialog";
import { ProductInfoIcon } from "./product-info-icon";
import { useCallback, useEffect, useState } from "react";
import { loadStoreMarkdowns } from "@/entities/markdown/api";
import type { Markdown } from "@/entities/markdown/model";
import Link from "next/link";
import { InstructionsIcon } from "@/shared/ui/instructions-icon";
import { MarkdownDialog } from "@/widgets/markdown";
import type { ProductsResponse } from "@/entities/product";
import { WidgetPanel } from "@/shared/ui/widget-panel";
import { fetchProducts } from "@/widgets/orders-list/api/orders";
import { GoodsReceipts } from "@/widgets/goods-receipts/ui/goods-receipts";
import { useGoodsReceipts } from "@/widgets/goods-receipts/model/use-goods-receipts";
import { ReturnRequests } from "@/widgets/return-request/ui/return-requests";
import { ProductCountingDialog } from "./product-counting-dialog";

export function GoodsDistribution() {
  const store = useSelectedStore();
  const authorized = useIsStoreAuthorized();
  const storeId = authorized ? store?.id : undefined;
  return <GoodsDistributionService key={storeId ?? "unauthorized"} storeId={storeId} />;
}

function GoodsDistributionService({ storeId }: { storeId?: string }) {
  const can = usePermissions();
  const receipts = useGoodsReceipts(can("receipts") ? storeId : undefined);
  const [infoOpen, setInfoOpen] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [products, setProducts] = useState<ProductsResponse>([]);
  const [markdownOpen, setMarkdownOpen] = useState(false);
  // The batches of «Уценка» for the subtitle and the counter of the tile.
  const [markdowns, setMarkdowns] = useState<Markdown[] | null>(null);
  const markdownStore = can("markdown") ? storeId : undefined;
  useEffect(() => {
    if (!markdownStore) return;
    let active = true;
    loadStoreMarkdowns(markdownStore).then(v => { if (active) setMarkdowns(v); }, () => {});
    return () => { active = false; };
  }, [markdownStore]);
  const markdownsChanged = useCallback((v: Markdown[]) => setMarkdowns(v), []);

  async function openProductCounting() {
    setIsOpen(true);
    if (products.length > 0 || isLoading) return;

    setIsLoading(true);
    setLoadError(null);
    try {
      setProducts(await fetchProducts());
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Не удалось загрузить список товаров");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <>
      <WidgetPanel className="goods-widget max-h-full min-h-0" accent="teal" instructionsHref="/instructions#goods" description="Товародвижение · заказы" icon="cube" title="Товары">
        {can("productCounting") && <button className="flex w-full items-center gap-3 rounded-xl border app-border app-surface-muted px-3 py-3 text-left text-sm font-semibold app-text transition hover:border-teal-400 hover:bg-teal-50 focus:outline-none focus:ring-2 focus:ring-teal-400" type="button" onClick={() => void openProductCounting()}>
          <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-teal-100 text-teal-700">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M4 7h16M6 3v4m12-4v4M6 11h2m3 0h2m3 0h2M6 15h2m3 0h2m3 0h2M6 19h2m3 0h2" /><rect height="18" rx="2" width="18" x="3" y="3" /></svg>
          </span>
          <span>Подсчет товара</span>
        </button>}
        {can("product") && <button className="mt-2 flex w-full items-center gap-3 rounded-xl border app-border app-surface-muted px-3 py-3 text-left text-sm font-semibold app-text transition hover:border-teal-400 hover:bg-teal-50 focus:outline-none focus:ring-2 focus:ring-teal-400" type="button" onClick={() => setInfoOpen(true)}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-teal-100 text-teal-700"><ProductInfoIcon /></span>
          <span>Информация о товаре</span>
        </button>}
        {markdownStore && <MarkdownTile list={markdowns} onOpen={() => setMarkdownOpen(true)} />}
        {can("receipts") && <GoodsReceipts storeId={storeId} receipts={receipts} />}
        <ReturnRequests storeId={storeId} />
      </WidgetPanel>
      {can("product") && infoOpen ? <ProductInfoDialog storeId={storeId} onClose={() => setInfoOpen(false)} /> : null}
      {markdownStore && markdownOpen ? <MarkdownDialog storeId={markdownStore} onChanged={markdownsChanged} onClose={() => setMarkdownOpen(false)} /> : null}
      {can("productCounting") && isOpen ? <ProductCountingDialog isLoading={isLoading} isOpen loadError={loadError} products={products} onClose={() => setIsOpen(false)} /> : null}
    </>
  );
}

// «Уценка»: what is in work and how many wait for the approval; the counter — batches in work, in the style of
// «Приемка» and «Заявка на возврат». The book opens the guide to «Уценка», like the tiles of «Задания».
function MarkdownTile({ list, onOpen }: { list: Markdown[] | null; onOpen: () => void }) {
  const active = (list ?? []).filter(v => v.status !== "done");
  const pending = active.filter(v => v.status === "pending").length;
  const approved = active.length - pending;
  return <div className="mt-3 flex w-full items-center gap-2 rounded-xl border app-border app-surface-muted pr-3 text-sm font-semibold app-text transition hover:border-teal-400">
    <button className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-3 pl-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400" type="button" onClick={onOpen}>
      <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-teal-100 text-teal-700">
        <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M19 5L5 19" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /></svg>
      </span>
      <span className="min-w-0 flex-1">Уценка<small className="block truncate text-xs font-semibold app-muted">{active.length ? [pending ? `на согласовании: ${pending}` : "", approved ? `согласованы: ${approved}` : ""].filter(Boolean).join(" · ") : "Товары на уценку"}</small></span>
    </button>
    <Link href="/instructions/markdown" aria-label="Памятка: Уценка" title="Памятка: Уценка" className="app-border app-surface app-muted grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition hover:border-blue-400 hover:text-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500"><InstructionsIcon /></Link>
    {/* The counter is the rightmost on every tile of the home screen; it opens «Уценка» too. */}
    <button type="button" tabIndex={-1} className="grid w-8 shrink-0 place-items-center cursor-pointer" aria-label={`Партий в работе: ${active.length}`} onClick={onOpen}><span className="grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-extrabold tabular-nums bg-indigo-100 text-indigo-600">{active.length}</span></button>
  </div>;
}
