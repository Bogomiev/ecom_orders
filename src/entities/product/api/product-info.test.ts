import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/shared/api/fetch-json", () => ({ fetchJson: vi.fn() }));
import { fetchJson } from "@/shared/api/fetch-json";
import { fetchProductInfo, searchProductInfo } from "./product-info";

const signal = new AbortController().signal;
const result = (data: unknown[], resultCode = 0) => ({ data: { resultCode, messages: ["Ошибка RMS"], data }, status: 200 });
beforeEach(() => vi.resetAllMocks());

it.each(["Соус & сыр", "$$$Камбала вяленая", "Рыба + соль 50% #1 ?"])("sends a single RMS search and preserves all choices: %s", async (value) => {
  vi.mocked(fetchJson).mockResolvedValue(result(Array.from({ length: 100 }, (_, id) => ({ id: String(id) }))));
  expect(await searchProductInfo("store", value, [], signal)).toHaveLength(100);
  expect(fetchJson).toHaveBeenCalledTimes(1);
  const [url] = vi.mocked(fetchJson).mock.calls[0];
  expect(Object.fromEntries(new URL(url, "http://app.test").searchParams)).toEqual({ store_id: "store", q: value });
});

it("sends alternate scanner formats in the same search", async () => {
  vi.mocked(fetchJson).mockResolvedValue(result([]));
  await searchProductInfo("store", "00123", ["00123", "123", "2_0012300000_"], signal);
  const [url] = vi.mocked(fetchJson).mock.calls[0];
  expect(new URL(url, "http://app.test").searchParams.getAll("barcode")).toEqual(["123", "2_0012300000_"]);
});

it("loads live details only by the selected product ID and filters receipts", async () => {
  const receipt = { type: "Перемещение", date: "2025-11-20T09:41:56", number: "ИКЦБ-025735", supplier: "101_Сочи_РЦ", store_id: "store", product_id: "a" };
  vi.mocked(fetchJson).mockResolvedValue({ data: { resultCode: 0, messages: [], data: [{ id: "b" }, { id: "a" }], receipts: [receipt, { ...receipt, store_id: "other" }] }, status: 200 });
  expect(await fetchProductInfo("store", "a", signal)).toEqual({ id: "a", receipts: [receipt] });
  expect(fetchJson).toHaveBeenCalledExactlyOnceWith("/api/entities/product/info?store_id=store&product_id=a", expect.anything(), { cache: "no-store", signal });
});

it("preserves receipts nested in the selected product", async () => {
  const receipt = { type: "Перемещение", date: "2025-12-27T12:39:59", number: "ИКЦБ-028703", supplier: "101_Сочи_РЦ", store_id: "store", product_id: "a" };
  vi.mocked(fetchJson).mockResolvedValue(result([{ id: "a", receipts: [receipt] }]));
  expect((await fetchProductInfo("store", "a", signal))?.receipts).toEqual([receipt]);
});

it("reports RMS failures without retrying the search", async () => {
  vi.mocked(fetchJson).mockResolvedValue(result([], 1));
  await expect(searchProductInfo("store", "code", [], signal)).rejects.toThrow("Ошибка RMS");
  expect(fetchJson).toHaveBeenCalledTimes(1);
});
