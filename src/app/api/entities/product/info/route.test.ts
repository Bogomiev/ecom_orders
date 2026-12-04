import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/server/rms/client", () => ({ requireSession: vi.fn(), proxyRMS: vi.fn(), authError: (status: number) => new Response(null, { status }) }));
import { requireSession, proxyRMS } from "@/server/rms/client";
import { GET } from "./route";
import { NextResponse } from "next/server";
beforeEach(() => { vi.resetAllMocks(); vi.mocked(requireSession).mockResolvedValue(null); vi.mocked(proxyRMS).mockResolvedValue(new NextResponse()); });
it("forwards the current store and only the search field to RMS", async () => {
  const request = new Request("http://app.test/api/entities/product/info?store_id=store&code=123&ignored=x");
  await GET(request);
  expect(proxyRMS).toHaveBeenCalledWith(request, "/product_info?store_id=store&code=123", false, 90_000);
});
it("requires an authenticated session", async () => {
  vi.mocked(requireSession).mockResolvedValue(new NextResponse(null, { status: 401 }));
  expect((await GET(new Request("http://app.test/api/entities/product/info?store_id=store&name=abc"))).status).toBe(401);
  expect(proxyRMS).not.toHaveBeenCalled();
});
it("rejects missing and ambiguous search conditions", async () => {
  for (const query of ["store_id=store", "store_id=store&code=1&name=abc"]) {
    expect((await GET(new Request(`http://app.test/api/entities/product/info?${query}`))).status).toBe(400);
  }
  expect(proxyRMS).not.toHaveBeenCalled();
});

it.each(["code", "name"])("preserves dollar signs and Cyrillic when forwarding %s to RMS", async (field) => {
  const value = "$$$Камбала вяленая";
  const query = new URLSearchParams({ store_id: "store", [field]: value });
  await GET(new Request(`http://app.test/api/entities/product/info?${query}`));
  const path = vi.mocked(proxyRMS).mock.calls[0][1];
  expect(path).toContain(`${field}=%24%24%24`);
  expect(path).not.toContain("%2524");
  expect(Object.fromEntries(new URL(path, "http://rms.test").searchParams)).toEqual({ store_id: "store", [field]: value });
});

it.each(["name=abc", "store_id=&name=abc"])("forwards an empty store when none is selected: %s", async (query) => {
  const request = new Request(`http://app.test/api/entities/product/info?${query}`);
  expect((await GET(request)).status).toBe(200);
  expect(proxyRMS).toHaveBeenCalledWith(request, "/product_info?store_id=&name=abc", false, 90_000);
});

it("forwards the full-text search and all alternate barcodes", async () => {
  const query = "store_id=store&q=00123&barcode=123&barcode=2_0012300000_";
  const request = new Request(`http://app.test/api/entities/product/info?${query}`);
  await GET(request);
  expect(proxyRMS).toHaveBeenCalledWith(request, `/product_info?${query}`, false, 90_000);
});
