import { describe, expect, it } from "vitest";
import { closedWhy, isOk, noReceipts, receiptGap, storeLevel, tasksLeft, withSales, withoutCash, byPeople, peopleOf, UNSET, cardFacts, specialText, weekHours, dayBars, hourBars, openedAt, sellerState, storeIssues, storeState, taskBoard, taskList, taskState, searchStores, belowPlan, done, ecomShare, fact, filterStores, forDay, inScope, isFavorite, networkSummary, openTasks, pace, paceTone, sellersOf, sellerTimes, sortStores, taskLine, toggleFavorite, type MonitorSeller, type MonitorStore, type MonitorTask } from "./model";

const channel = (sum: number, count = 0) => ({ sum, count, lines: count * 3 });
const store = (patch: Partial<MonitorStore>): MonitorStore => ({ store_id: "s", code: "10001", name: "01_Рогожский", address: "", plan: 100_000, retail: channel(0), ecom: channel(0), last_receipt: "", pace: 0.5, tasks: [], ...patch });
const task = (patch: Partial<MonitorTask>): MonitorTask => ({ name: "Инкассация", short_name: "Инкассация", service: "cash_collection", status: "new", start: "09:00", pending: null, ...patch });

describe("store monitor", () => {
 it("does not show the cash collection among the tasks", () => {
  const cash = { name: "Инкассация", short_name: "Инкассация", service: "cash_collection", status: "new" as const, start: "09:00", pending: null };
  const tags = { ...cash, name: "Печать ценников", service: "price_print" };
  const [only, both] = withoutCash([store({ tasks: [cash] }), store({ tasks: [cash, tags] })]);
  expect(only.tasks).toEqual([]);
  expect(both.tasks).toEqual([tags]);
  expect(filterStores([only, both], "tasks")).toEqual([both]);
 });
 it("filters the stores by the territorial manager and the owner", () => {
  const list = [store({ store_id: "a", tu: "Петров", owner: "СИД" }), store({ store_id: "b", tu: "Белова", owner: "СИД" }), store({ store_id: "c", tu: "Белова", owner: "ИП Чепец" }), store({ store_id: "d" })];
  expect(peopleOf(list, "tu")).toEqual([["Белова", 2], ["Петров", 1], [UNSET, 1]]);
  expect(peopleOf(list, "owner")).toEqual([["ИП Чепец", 1], ["СИД", 2], [UNSET, 1]]);
  const ids = (tu: string, owner: string) => byPeople(list, tu, owner).map(s => s.store_id);
  expect(ids("", "")).toEqual(["a", "b", "c", "d"]);
  expect(ids("Белова", "")).toEqual(["b", "c"]);
  expect(ids("Белова", "СИД")).toEqual(["b"]);
  expect(ids(UNSET, "")).toEqual(["d"]);
  expect(ids("", UNSET)).toEqual(["d"]);
 });
 it("gives the card of a store from the directory", () => {
  const s = store({ status: "opening", status_date: "2026-12-20", format: "dobro", region: "Москва", tu: "Белова Анна", owner: "Партнёр", legal_entity: "ООО «Партнёр»", franchise: true, address: "Троицк",
   hours: [["10:00", "22:00"], ["10:00", "22:00"], ["10:00", "22:00"], ["10:00", "22:00"], ["10:00", "22:00"], ["10:00", "23:00"], null],
   special_days: [{ day: "2026-12-11", open: true, opens: "12:00", closes: "18:00", reason: "Инвентаризация" }, { day: "2026-12-31", open: false, opens: "", closes: "", reason: "" }] });
  expect(cardFacts(s).map(f => `${f.label}: ${f.value}`)).toEqual(["Код: 10001", "Статус: Открывается 20.12.2026", "Формат: Доброфлот", "Регион: Москва", "ТУ: Белова Анна",
   "Владелец: Партнёр · ООО «Партнёр» · франшиза", "Адрес: Троицк"]);
  // 2026-12-09 is a Wednesday.
  const week = weekHours(s, "2026-12-09");
  expect(week.map(d => `${d.day} ${d.text}`)).toEqual(["Пн 10:00–22:00", "Вт 10:00–22:00", "Ср 10:00–22:00", "Чт 10:00–22:00", "Пт 10:00–22:00", "Сб 10:00–23:00", "Вс выходной"]);
  expect(week.filter(d => d.today).map(d => d.day)).toEqual(["Ср"]);
  expect(week[6].off).toBe(true);
  expect(s.special_days!.map(specialText)).toEqual(["11.12.2026, пт — 12:00–18:00 · Инвентаризация", "31.12.2026, чт — закрыт"]);
  // Not set: no facts but the code and the address, no hours; a working store with no date.
  const bare = store({ status: "on" });
  expect(cardFacts(bare).filter(f => f.value).map(f => f.label)).toEqual(["Код", "Статус"]);
  expect(cardFacts(bare)[1].value).toBe("Работает");
  expect(weekHours(bare, "2026-12-09")).toEqual([]);
 });
 it("compares the sales with the plan and the usual pace", () => {
  const s = store({ retail: channel(40_000, 20), ecom: channel(5_000, 2) });
  expect(done(s)).toBe(0.45);
  expect(pace(s)).toBeCloseTo(0.9);
  expect([paceTone(1.1), paceTone(0.9), paceTone(0.5), paceTone(null)]).toEqual(["g", "w", "c", ""]);
  expect(belowPlan(store({ retail: channel(30_000) }))).toBe(true);
  // No plan, no history or before the store usually sells — no pace.
  expect([pace(store({ plan: null })), pace(store({ pace: null })), pace(store({ pace: 0 }))]).toEqual([null, null, null]);
 });
 it("tells the first task not done and how many more", () => {
  expect(taskLine(store({}))).toEqual({ tone: "", text: "Заданий на сегодня нет", more: 0 });
  expect(taskLine(store({ tasks: [task({ status: "completed" }), task({ service: "price_print", short_name: "Ценники", status: "in_progress", pending: 0 })] }))).toEqual({ tone: "g", text: "Задания дня выполнены 2/2", more: 0 });
  const s = store({ tasks: [task({ start: "08:00" }), task({ service: "price_print", short_name: "Ценники", status: "in_progress", pending: 12, start: "09:00" }), task({ short_name: "Стопперы", status: "in_progress", start: "07:00" })] });
  expect(openTasks(s)).toHaveLength(3);
  expect(taskLine(s)).toEqual({ tone: "w", text: "Стопперы · выполняется", more: 2 });
  expect(taskLine(store({ tasks: [task({ service: "price_print", short_name: "Ценники", status: "in_progress", pending: 12 })] })).text).toBe("Ценники · к печати 12");
 });
 it("lists all the tasks of a store: not done first, then done", () => {
  const s = store({ tasks: [task({ short_name: "Инкассация", status: "completed", start: "07:00" }), task({ short_name: "Стопперы", start: "10:00" }),
   task({ service: "price_print", short_name: "Ценники", status: "in_progress", pending: 9, start: "09:00" }), task({ short_name: "Уценка", status: "in_progress", start: "11:00" })] });
  expect(taskList(s).map(t => t.short_name)).toEqual(["Ценники", "Уценка", "Стопперы", "Инкассация"]);
  expect(taskList(s).map(taskState)).toEqual([{ tone: "w", text: "к печати 9" }, { tone: "w", text: "выполняется" }, { tone: "", text: "не начато" }, { tone: "g", text: "выполнено" }]);
  expect(taskState(task({ service: "price_print", status: "in_progress", pending: 0 }))).toEqual({ tone: "g", text: "всё напечатано" });
  // «Приёмка»: the receipts shipped to the store not accepted out of all.
  const receipt = (pending: number, status: MonitorTask["status"]) => task({ name: "Приёмка", short_name: "Приёмка", service: "goods_receipt", status, pending, total: 3 });
  expect(taskState(receipt(2, "in_progress"))).toEqual({ tone: "w", text: "не принято 2 из 3" });
  expect(taskState(receipt(0, "completed"))).toEqual({ tone: "g", text: "принято 3" });
  expect(taskLine(store({ tasks: [receipt(3, "new")] })).text).toBe("Приёмка · не принято 3 из 3");
  expect(taskLine(store({ tasks: [receipt(0, "completed")] })).tone).toBe("g");
  // Of a past day: those accepted after the day are accepted, told as late.
  expect(taskState({ ...receipt(0, "completed"), later: 2 })).toEqual({ tone: "g", text: "принято 3 · 2 позже" });
  expect(taskState({ ...receipt(1, "in_progress"), later: 1 })).toEqual({ tone: "w", text: "не принято 1 из 3 · 1 принято позже" });
 });
 it("filters and sorts the stores", () => {
  const low = store({ store_id: "low", name: "Б", retail: channel(10_000) });
  const busy = store({ store_id: "busy", name: "А", retail: channel(60_000), tasks: [task({})] });
  const ok = store({ store_id: "ok", name: "В", retail: channel(55_000) });
  const none = store({ store_id: "none", name: "Г", plan: null, retail: channel(70_000) });
  const all = [low, busy, ok, none];
  expect(filterStores(all, "low").map(s => s.store_id)).toEqual(["low"]);
  expect(filterStores(all, "tasks").map(s => s.store_id)).toEqual(["busy"]);
  expect(filterStores(all, "ok").map(s => s.store_id)).toEqual(["ok", "none"]);
  expect(sortStores(all, "pct").map(s => s.store_id)).toEqual(["low", "ok", "busy", "none"]);
  expect(sortStores(all, "pctd").map(s => s.store_id)).toEqual(["busy", "ok", "low", "none"]);
  expect(sortStores(all, "rev").map(s => s.store_id)).toEqual(["none", "busy", "ok", "low"]);
  expect(sortStores(all, "name").map(s => s.store_id)).toEqual(["busy", "low", "ok", "none"]);
  // By the share, not by the sum of e-com; a store without sales has no share.
  const shares = [store({ store_id: "empty" }), store({ store_id: "zero", retail: channel(5_000) }), store({ store_id: "half", retail: channel(5_000), ecom: channel(5_000) }), store({ store_id: "tenth", retail: channel(90_000), ecom: channel(10_000) })];
  expect(sortStores(shares, "ecomd").map(s => s.store_id)).toEqual(["half", "tenth", "zero", "empty"]);
  expect(sortStores(shares, "ecom").map(s => s.store_id)).toEqual(["zero", "tenth", "half", "empty"]);
 });
 it("sums the network: sales against the plans, the usual share by now weighted by the plans", () => {
  const a = store({ plan: 100_000, pace: 0.5, retail: channel(40_000, 20), ecom: channel(10_000, 2) });
  const b = store({ plan: 300_000, pace: 0.3, retail: channel(60_000, 30), tasks: [task({})] });
  const c = store({ plan: null, pace: 0.4, retail: channel(5_000, 5) });
  expect(networkSummary([a, b, c])).toEqual({ fact: 115_000, plan: 400_000, done: 0.275, expected: 0.35, retail: 105_000, checks: 55, average: 105_000 / 55, ecom: 10_000, orders: 2, averageOrder: 5_000, ecomShare: 10_000 / 115_000 });
  expect([ecomShare(a), ecomShare(b), ecomShare(store({ retail: channel(0) }))]).toEqual([0.2, 0, null]);
 });
 it("sums the month against the plan of the month", () => {
  const a = store({ plan: 100_000, month_plan: 1_000_000, pace: 0.8, retail: channel(150_000) });
  const b = store({ plan: 50_000, month_plan: 500_000, pace: null, retail: channel(0) });
  const { stores } = forDay({ day: "month", now: "14:00", date: "2026-12-03", stores: [a, b, store({ plan: null, retail: channel(10_000) })] });
  // The share usually done by now is of the plan of the month; the pace itself stays the same.
  expect(stores.map(s => [s.plan, s.pace])).toEqual([[1_000_000, 0.08], [500_000, null], [null, 0.5]]);
  expect(pace(stores[0])).toBeCloseTo(pace(a)!);
  const sum = networkSummary(stores);
  expect([sum.plan, sum.done, sum.expected]).toEqual([1_500_000, 0.1, 0.08]);
 });
 it("takes the sales of the period and the rest of now", () => {
  const now = [store({ store_id: "a", last_receipt: "14:20", report: false, retail: channel(5_000, 3), tasks: [task({})] }), store({ store_id: "new", retail: channel(1_000, 1) })];
  const was = [store({ store_id: "a", plan: 70_000, pace: 1, last_receipt: "21:55", retail: channel(60_000, 40), ecom: channel(4_000, 2) }), store({ store_id: "gone" })];
  const [a, b] = withSales(now, was);
  expect(a).toEqual({ ...now[0], plan: 70_000, pace: 1, retail: channel(60_000, 40), ecom: channel(4_000, 2) });
  expect([b.store_id, fact(b), b.plan]).toEqual(["new", 0, null]);
 });
 it("finds a store by the name, the code or the address", () => {
  const all = [store({ store_id: "a", name: "01_Рогожский", code: "10001", address: "Москва, Рогожский вал" }), store({ store_id: "b", name: "56_Тихий", code: "10056", address: "Троицк", owner: "ИП Чепец" })];
  expect(searchStores(all, "чепец").map(s => s.store_id)).toEqual(["b"]);
  expect(searchStores(all, " рогож").map(s => s.store_id)).toEqual(["a"]);
  expect(searchStores(all, "10056").map(s => s.store_id)).toEqual(["b"]);
  expect(searchStores(all, "троицк").map(s => s.store_id)).toEqual(["b"]);
  expect(searchStores(all, "")).toHaveLength(2);
 });
 it("judges yesterday against the whole plan", () => {
  const y = forDay({ day: "yesterday", now: "10:00", date: "2026-12-06", stores: [store({ plan: 100_000, pace: null, retail: channel(90_000) }), store({ plan: null, pace: null })] });
  expect(y.stores.map(pace)).toEqual([0.9, null]);
  expect(forDay({ now: "10:00", date: "2026-12-07", stores: [store({ pace: 0.5 })] }).stores[0].pace).toBe(0.5);
 });
 it("keeps the favourite stores and shows them in «Мои»", () => {
  const all = [store({ store_id: "A" }), store({ store_id: "b" })];
  expect(inScope(all, "mine", ["a"]).map(s => s.store_id)).toEqual(["A"]);
  expect(inScope(all, "all", [])).toHaveLength(2);
  expect([isFavorite(["A"], "a"), toggleFavorite(["A"], "a"), toggleFavorite([], "b")]).toEqual([true, [], ["b"]]);
 });
 it("lists the sellers in the store first", () => {
  const s = store({ sellers: [{ seller_id: "1", name: "Ольга", in: "09:48", out: "14:10" }, { seller_id: "2", name: "Кирилл", in: "12:07", out: "" }, { seller_id: "3", name: "Ирина", in: "09:50", out: "" }] });
  expect(sellersOf(s).map(v => v.name)).toEqual(["Ирина", "Кирилл", "Ольга"]);
  expect([sellerState({ seller_id: "1", name: "", in: "09:48", out: "" }), sellerState({ seller_id: "2", name: "", in: "", out: "", active: "10:15" }), sellerState({ seller_id: "3", name: "", in: "09:00", out: "21:40" })])
   .toEqual([{ tone: "g", text: "в магазине" }, { tone: "w", text: "без отметки" }, { tone: "", text: "вышел" }]);
  // Working with no badge scanned that day: after the ones in with the badge, before the ones gone.
  expect(sellersOf(store({ sellers: [...s.sellers!, { seller_id: "8", name: "Без бейджа", in: "", out: "", active: "10:15" }] })).map(v => v.name)).toEqual(["Ирина", "Кирилл", "Без бейджа", "Ольга"]);
  expect([sellerTimes(s.sellers![0]), sellerTimes(s.sellers![1]), sellerTimes({ seller_id: "4", name: "", in: "", out: "18:00" })]).toEqual(["вход 09:48 · вышел 14:10", "вход 12:07", "вышел 18:00"]);
  // The activity: shown while in the store; a seller working with no badge scanned that day is marked.
  expect([sellerTimes({ seller_id: "5", name: "", in: "09:48", out: "", active: "14:20" }), sellerTimes({ seller_id: "6", name: "", in: "", out: "", active: "10:15" }),
   sellerTimes({ seller_id: "7", name: "", in: "09:00", out: "21:40", active: "21:40" })]).toEqual(["вход 09:48 · активен 14:20", "без отметки · активен 10:15", "вход 09:00 · вышел 21:40"]);
 });
});

describe("the state of the stores", () => {
 const at = (patch: Partial<MonitorStore>): MonitorStore => ({ store_id: "s", code: "1", name: "01_Тест", address: "", plan: 100_000, retail: { sum: 0, count: 0, lines: 0 }, ecom: { sum: 0, count: 0, lines: 0 }, last_receipt: "", pace: null, tasks: [], opens: "10:00", closes: "22:00", ...patch });
 const seller = (patch: Partial<MonitorSeller>): MonitorSeller => ({ seller_id: "1", name: "Ольга", in: "", out: "", ...patch });
 it("tells the state by the hours and the first signs of work", () => {
  expect(storeState(at({}), "09:30")).toMatchObject({ k: "before", label: "Закрыт", sub: "открытие в 10:00" });
  expect(storeState(at({}), "10:45")).toMatchObject({ k: "late", label: "Закрыт", sub: "открытие в 10:00", tone: "c" });
  expect(storeState(at({}), "22:30")).toMatchObject({ k: "late", label: "Не работал" });
  expect(storeState(at({ first_receipt: "10:02" }), "12:00")).toMatchObject({ k: "open", sub: "до 22:00", tone: "g" });
  expect(storeState(at({ first_receipt: "10:02" }), "22:10")).toMatchObject({ k: "closed", sub: "работал до 22:00" });
  expect(storeState(at({ day_off: true, opens: "", closes: "", special: "Новый год" }), "12:00")).toMatchObject({ k: "off", sub: "Новый год" });
  expect(storeState(at({ opens: "", closes: "" }), "12:00").k).toBe("unknown");
  expect(storeState(at({ status: "opening" }), "12:00").k).toBe("opening");
  expect(openedAt(at({ first_receipt: "10:05", sellers: [seller({ in: "09:48" })] }))).toBe("09:48");
 });
 it("finds the problems and sums the opening", () => {
  expect(storeIssues(at({}), "10:45")).toEqual([{ kind: "late", tone: "c", text: "Магазин не открыт · опоздание 45 мин" }]);
  expect(storeIssues(at({ first_receipt: "11:10" }), "12:00")).toEqual([{ kind: "late_open", tone: "w", text: "Позднее открытие на 1 ч 10 мин" }, { kind: "seller", tone: "w", text: "Продавец не отметился" }]);
  expect(storeIssues(at({ first_receipt: "10:03", sellers: [seller({ in: "09:50" })] }), "12:00")).toEqual([]);
  expect(storeIssues(at({}), "")).toEqual([]);
  const stores = [at({ store_id: "a", first_receipt: "10:00" }), at({ store_id: "b" }), at({ store_id: "c", opens: "15:00" }), at({ store_id: "d", day_off: true })];
  expect(stores.map(s => closedWhy(s, "12:00"))).toEqual(["seller", "late", "", ""]);
  expect(filterStores(stores, "closed", "12:00").map(s => s.store_id)).toEqual(["a", "b"]);
  expect(filterStores(stores, "problems", "12:00").map(s => s.store_id)).toEqual(["a", "b"]);
  expect(sortStores(stores, "risk", "12:00")[0].store_id).toBe("b");
 });
 it("finds the stores with no ОРП and no receipts for more than two hours", () => {
  const working = (patch: Partial<MonitorStore>) => at({ first_receipt: "10:03", last_receipt: "12:00", sellers: [seller({ in: "09:50" })], ...patch });
  expect([receiptGap(working({}), "14:00"), noReceipts(working({}), "14:00"), noReceipts(working({}), "14:01")]).toEqual([120, false, true]);
  // No receipts yet — since the opening, not since the badge scanned before it; a store not open is not counted.
  expect([receiptGap(at({ sellers: [seller({ in: "08:30" })] }), "12:30"), receiptGap(at({}), "13:00"), receiptGap(working({}), "22:30")]).toEqual([150, null, null]);
  const list = [working({ store_id: "ok", report: true }), working({ store_id: "orp", report: false }), working({ store_id: "quiet", last_receipt: "10:03" }), working({ store_id: "none" })];
  expect(filterStores(list, "reports", "13:00").map(s => s.store_id)).toEqual(["orp", "quiet"]);
  expect(filterStores(list, "ok", "13:00").map(s => s.store_id)).toEqual(["ok", "none"]);
  // They are not problems, but the stripe is yellow; below the plan or not open — red.
  expect(list.map(s => [storeIssues(s, "13:00").length, storeLevel(s, "13:00")])).toEqual([[0, ""], [0, "w"], [0, "w"], [0, ""]]);
  expect([storeLevel(at({}), "13:00"), storeLevel(working({ pace: 0.5 }), "13:00")]).toEqual(["c", "c"]);
 });
 it("asks nothing of a store before it opens", () => {
  const cash: MonitorTask = { name: "Стопперы", short_name: "Стопперы", service: "stoppers", status: "new", start: "09:00", pending: null };
  const early = at({ store_id: "early", opens: "15:00", tasks: [cash] }), off = at({ store_id: "off", day_off: true, tasks: [cash] }), late = at({ store_id: "late", tasks: [cash] });
  expect([early, off, late].map(s => tasksLeft(s, "12:00").length)).toEqual([0, 0, 1]);
  expect([early, off].map(s => taskLine(s, "12:00").text)).toEqual(["Задания дня — после открытия в 15:00", "Сегодня магазин не работает"]);
  expect([isOk(early, "12:00"), isOk(late, "12:00")]).toEqual([true, false]);
  // Not open yet — at the end of the list by the plan; its sales of a past period count.
  expect(sortStores([early, late], "pct", "12:00").map(s => s.store_id)).toEqual(["late", "early"]);
  expect(sortStores([late, { ...early, retail: { sum: 90_000, count: 9, lines: 9 } }], "pctd", "12:00")[0].store_id).toBe("early");
 });
 it("draws the hours from the opening to the closing with the plan of the hour", () => {
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, fact: hour === 10 ? 5000 : 0, usual: hour >= 10 && hour < 22 ? 1 / 12 : 0 }));
  const bars = hourBars({ store_id: "s", date: "2026-12-08", hours }, at({ plan: 120_000 }));
  expect([bars[0].hour, bars.at(-1)!.hour, bars.length, bars[0].fact, Math.round(bars[0].plan!)]).toEqual([10, 21, 12, 5000, 10_000]);
  expect(hourBars(null, at({}))).toEqual([]);
 });
 it("draws the days of the month with the plan of the day, the days after today with the plan only", () => {
  const bars = dayBars({ store_id: "s", year: 2026, month: 12, days: 31, current: "2026-12-16", plan: Array(31).fill(100), retail: Array.from({ length: 31 }, (_, i) => i < 16 ? 80 : 0), ecom: Array.from({ length: 31 }, (_, i) => i === 0 ? 30 : 0) });
  expect([bars.length, bars[0].fact, bars[0].retail, bars[0].ecom, bars[1].fact, bars[0].plan, bars[15].today, bars[15].future, bars[16].future]).toEqual([31, 110, 80, 30, 80, 100, true, false, true]);
  expect(dayBars({ store_id: "s", year: 2026, month: 11, days: 30, current: "2026-12-01", plan: null, retail: Array(30).fill(1), ecom: Array(30).fill(0) }).some(b => b.today || b.future || b.plan !== null)).toBe(false);
  expect(dayBars(null)).toEqual([]);
 });
 it("sums the tasks of the day across the stores", () => {
  const t = (patch: Partial<MonitorTask>): MonitorTask => ({ name: "Инкассация", short_name: "Инкассация", service: "cash_collection", status: "new", start: "09:00", pending: null, ...patch });
  const board = taskBoard([at({ store_id: "a", name: "02_Б", tasks: [t({ status: "completed" })] }), at({ store_id: "b", name: "01_А", tasks: [t({}), t({ name: "Печать ценников", short_name: "Ценники", service: "price_print", pending: 0 })] })]);
  expect(board.map(b => [b.name, b.done, b.total, b.left.map(x => x.store.store_id)])).toEqual([["Инкассация", 1, 2, ["b"]], ["Печать ценников", 1, 1, []]]);
 });
});
