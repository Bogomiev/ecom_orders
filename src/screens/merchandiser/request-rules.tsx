"use client";

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { kindNames } from "@/entities/goods-request/model";
import { plural, type GoodsKind } from "@/entities/markdown/model";
import { deleteReason, deleteRule, saveReason, saveRule, setRulesOn, testRule } from "@/entities/request-rule/api";
import {
 defaultRule, maxDelay, maxReasonName, newRule, offeredDiscounts, reasonName, ruleConditions, ruleDecision, ruleDelay, ruleError, ruleInForce, ruleInput, ruleKinds,
 type ReasonInput, type RequestReason, type RequestRule, type RequestRules, type RuleInput,
} from "@/entities/request-rule/model";
import { effectiveRule, groupIndex, type ShelfLifeSetup } from "@/entities/shelf-life/model";
import { Drawer } from "../equipment/drawer";

// «Правила и сроки» → «Типовые причины» and «Автосогласование» (from the prototype «АРМ товароведа»): the reasons the
// stores choose from and the rules RMS approves their requests by. Every change answers the whole section (onRules).
type Props = { rules: RequestRules; setup: ShelfLifeSetup | null; onRules: (v: RequestRules) => void; onToast: (text: string) => void };
const kindTitles: Record<GoodsKind, string> = { markdown: "Уценка", writeoff: "Списание", return: "Возврат поставщику" };
const kindMany: Record<GoodsKind, string> = { markdown: "уценок", writeoff: "списаний", return: "возвратов" };
const numberOf = (v: string, max: number) => Math.min(max, parseInt(v.replace(/\D/g, ""), 10) || 0);
export const KindMark = ({ kind }: { kind: GoodsKind }) => <i className="sl-kd" style={{ "--c": kindNames[kind].color } as CSSProperties} />;
const codeLabel = (r: RequestRule) => `${r.code}${r.enabled ? "" : " · выкл."}`;

// The chip of a rule: opens it.
export function RuleChip({ rule, onOpen }: { rule: RequestRule; onOpen: (id: number) => void }) {
 return <button type="button" className={`eq-chip sl-code${rule.enabled ? " a" : ""}`} title="Открыть правило" onClick={e => { e.stopPropagation(); onOpen(rule.id); }} onKeyDown={e => e.stopPropagation()}>{codeLabel(rule)}</button>;
}

// Where the rules are used: the groups and the products a rule is chosen at and how many products it approves for.
type Use = { at: string[]; products: number };
function useRuleUse(rules: RequestRule[], setup: ShelfLifeSetup | null) {
 return useMemo(() => {
  const out = new Map<number, Use>(rules.map(r => [r.id, { at: [], products: 0 }]));
  if (!setup) return out;
  const groups = groupIndex(setup.groups);
  for (const x of [...setup.groups, ...setup.products]) for (const k of ruleKinds) { const id = x.rule[k]?.rule; if (id) out.get(id)?.at.push(x.name.trim()); }
  for (const p of setup.products) {
   const eff = effectiveRule(p.rule, p.parent_id, groups).rule;
   for (const k of ruleKinds) if (eff[k]?.mode === "auto") { const r = ruleInForce(k, eff[k]?.rule, rules), use = r && out.get(r.id); if (use) use.products++; }
  }
  return out;
 }, [rules, setup]);
}

// A drawer saves and closes; a refusal is told in it.
function useSaving(onDone: (v: RequestRules, text: string) => void) {
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const run = async (action: () => Promise<RequestRules>, text: string) => { setBusy(true); setError(""); try { onDone(await action(), text); } catch (e) { setError((e as Error).message); setBusy(false); } };
 return { busy, error, run };
}
function EditRow({ tone = "accent", title, note, children }: { tone?: "accent" | "good"; title: string; note?: string; children: ReactNode }) {
 return <div className="sl-rrow ed" style={{ "--c": `var(--${tone})` } as CSSProperties}><div className="sl-rt"><b>{title}</b>{note && <small>{note}</small>}</div><div className="sl-rb">{children}</div></div>;
}
function Check({ on, disabled, onChange, children, extra }: { on: boolean; disabled?: boolean; onChange: (v: boolean) => void; children: ReactNode; extra?: ReactNode }) {
 return <div className={`sl-lk${on ? " on" : ""}`}><label className="sl-lkl"><input type="checkbox" checked={on} disabled={disabled} onChange={e => onChange(e.target.checked)} /><span className="sl-lkt">{children}</span></label>{extra && <span className="sl-lkd">{extra}</span>}</div>;
}
function KindPills({ value, locked, onChange }: { value: GoodsKind; locked: boolean; onChange: (k: GoodsKind) => void }) {
 return <div className="eq-seg" role="radiogroup" aria-label="Вид заявки">{ruleKinds.map(k => <button key={k} type="button" role="radio" aria-checked={value === k} className={value === k ? "on" : ""} disabled={locked && value !== k} onClick={() => onChange(k)}>{kindTitles[k]}</button>)}</div>;
}
function GroupRow({ kind, count, span, onAdd }: { kind: GoodsKind; count: number; span: number; onAdd: () => void }) {
 return <tr className="sl-grp"><td colSpan={span}><KindMark kind={kind} /><b>{kindTitles[kind]}</b><span className="num dim">{count}</span><button type="button" className="eq-btn ghost sl-add" onClick={onAdd}>+ Добавить</button></td></tr>;
}

export function ReasonsView({ rules, onRules, onToast, onOpenRule, onNewRule }: Omit<Props, "setup"> & { onOpenRule: (id: number) => void; onNewRule: (kind: GoodsKind, reasons: number[]) => void }) {
 const [open, setOpen] = useState<RequestReason | GoodsKind | null>(null);
 return <>
  <div className="eq-toolbar">{!rules.on && <span className="dim small">Магазины начнут выбирать причину, когда вы включите согласование по правилам на вкладке «Автосогласование»</span>}<span className="sp" /><button type="button" className="eq-btn pri" onClick={() => setOpen("markdown")}>+ Новая причина</button></div>
  <div className="eq-card"><div className="eq-tw"><table className="eq-t sl-t">
   <thead><tr><th>Причина</th><th>Автосогласование<small>правила с этой причиной</small></th><th className="r">Заявок</th><th>Состояние</th></tr></thead>
   {ruleKinds.map(k => { const list = rules.reasons.filter(r => r.kind === k).sort((a, b) => Number(a.other) - Number(b.other));
    return <tbody key={k}><GroupRow kind={k} count={list.length} span={4} onAdd={() => setOpen(k)} />
     {list.map(r => { const used = rules.rules.filter(x => x.reasons.includes(r.id));
      return r.other ? <tr key={r.id}><td className="nm"><b>{r.name}</b><small>магазин описывает причину в комментарии</small></td><td className="dim">решает товаровед</td><td className="r num">{r.requests}</td><td><span className="eq-chip g">всегда доступна</span></td></tr>
       : <tr key={r.id} className={`row${r.enabled ? "" : " sl-off"}`} tabIndex={0} onClick={() => setOpen(r)} onKeyDown={e => { if (e.key === "Enter") setOpen(r); }}>
        <td className="nm"><b>{r.name}</b></td>
        <td className="sl-wrap"><span className="eq-chips">{used.map(x => <RuleChip key={x.id} rule={x} onOpen={onOpenRule} />)}{!used.length && (r.enabled ? <button type="button" className="eq-btn ghost sl-add" onClick={e => { e.stopPropagation(); onNewRule(k, [r.id]); }} onKeyDown={e => e.stopPropagation()}>+ Правило</button> : <span className="dim">—</span>)}</span></td>
        <td className="r num">{r.requests || <span className="dim">0</span>}</td>
        <td><span className={`eq-chip${r.enabled ? " g" : ""}`}>{r.enabled ? "доступна магазинам" : "скрыта"}</span></td></tr>; })}</tbody>; })}
  </table></div></div>
  {open && <ReasonDrawer key={typeof open === "string" ? open : open.id} reason={typeof open === "string" ? null : open} kind={typeof open === "string" ? open : open.kind} rules={rules} onClose={() => setOpen(null)} onDone={(v, text) => { setOpen(null); onRules(v); onToast(text); }} />}
 </>;
}

function ReasonDrawer({ reason, kind, rules, onClose, onDone }: { reason: RequestReason | null; kind: GoodsKind; rules: RequestRules; onClose: () => void; onDone: (v: RequestRules, text: string) => void }) {
 const [v, setV] = useState<ReasonInput>({ kind, name: reason?.name ?? "", enabled: reason?.enabled ?? true });
 const { busy, error, run } = useSaving(onDone);
 const used = reason ? rules.rules.filter(r => r.reasons.includes(reason.id)) : [], working = used.filter(r => r.enabled);
 const name = v.name.trim(), twice = rules.reasons.some(r => r.kind === v.kind && r.id !== reason?.id && r.name.toLowerCase() === name.toLowerCase());
 return <Drawer title={reason ? "Типовая причина" : "Новая типовая причина"} label="Типовая причина" busy={busy} onClose={onClose}
  head={<div className="sl-dsub">{reason ? `Заявок: ${reason.requests}${used.length ? ` · в правилах: ${used.map(r => r.code).join(", ")}` : ""}` : "Появится у магазинов при создании заявки"}</div>}
  footer={<>{reason && !used.length && !reason.requests && <button type="button" className="eq-btn danger" disabled={busy} onClick={() => void run(() => deleteReason(reason.id), "Причина удалена")}>Удалить</button>}
   <span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button>
   <button type="button" className="eq-btn pri" disabled={busy || !name || twice} onClick={() => void run(() => saveReason(reason?.id ?? 0, { ...v, name }), reason ? "Причина сохранена" : "Причина добавлена")}>{busy ? "Сохранение…" : reason ? "Сохранить" : "Добавить"}</button></>}>
  <div className="eq-db-form sl-card"><div className="sl-rrows">
   <EditRow title="Вид заявки" note={reason ? "не меняется" : ""}><KindPills value={v.kind} locked={Boolean(reason)} onChange={k => setV({ ...v, kind: k })} /></EditRow>
   <EditRow title="Название" note="так его видит магазин"><input className="eq-inp" data-autofocus aria-label="Название причины" maxLength={maxReasonName} placeholder="Например: Повреждена упаковка" value={v.name} onChange={e => setV({ ...v, name: e.target.value })} />{twice && <small className="crit">Такая причина уже есть</small>}</EditRow>
   <EditRow title="Доступность"><Check on={v.enabled} onChange={on => setV({ ...v, enabled: on })}>магазины могут выбирать в новых заявках</Check>
    {!v.enabled && working.length > 0 && <small className="dim">Правила с этой причиной ({working.map(r => r.code).join(", ")}) перестанут срабатывать для новых заявок.</small>}</EditRow>
  </div>{error && <p role="alert" className="eq-error">{error}</p>}</div>
 </Drawer>;
}

// The switch between the order as it was and the approval by the rules. unset — the products with nothing set for a kind.
function ModeCard({ rules, unset, onRules, onToast }: Omit<Props, "setup"> & { unset: number | null }) {
 const [asking, setAsking] = useState(false);
 const [busy, setBusy] = useState(false);
 const on = rules.on;
 async function change() {
  setBusy(true);
  try { onRules(await setRulesOn(!on)); onToast(on ? "Согласование по правилам выключено" : "Согласование по правилам включено"); setAsking(false); } catch (e) { onToast((e as Error).message); } finally { setBusy(false); }
 }
 return <div className={`eq-card sl-mode${on ? " on" : ""}`}>
  <div><b>{on ? "Заявки согласуются по правилам" : "Согласование по правилам выключено"}</b>
   <span>{on ? "Магазин выбирает причину в каждой заявке. RMS согласует сама те, что подошли под правило, остальные решает товаровед."
    : "Пока всё работает как раньше: любую уценку, которую никто не решил за 20 минут, RMS согласует со скидкой 30%, причину магазины не выбирают. Настройте причины и правила и включите новый порядок."}</span></div>
  {!asking && <button type="button" className={`eq-btn${on ? "" : " pri"}`} onClick={() => setAsking(true)}>{on ? "Выключить" : "Включить"}</button>}
  {asking && <div className="sl-ask" role="alert">{on ? <p>Правила перестанут согласовывать заявки. Любая уценка снова будет согласована через 20 минут со скидкой 30%, причину магазины выбирать перестанут. Причины и правила сохранятся.</p>
   : <><p>Магазины сразу должны будут выбирать причину в каждой заявке. Уценки больше не будут согласовываться сами через 20 минут — только по правилам; так же смогут согласовываться возвраты и списания. Заявки без причины, которые уже ждут решения, останутся товароведу.</p>
    {unset !== null && unset > 0 && <p className="warn">Товаров, у которых режим уценки, возврата или списания не установлен ни на одном уровне: {unset}. Такие заявки будет решать товаровед.</p>}</>}
   <div className="sl-askb"><button type="button" className="eq-btn" disabled={busy} onClick={() => setAsking(false)}>Отмена</button><button type="button" className={`eq-btn ${on ? "danger" : "pri"}`} disabled={busy} onClick={() => void change()}>{on ? "Выключить правила" : "Включить правила"}</button></div></div>}
 </div>;
}

export function RulesView({ rules, setup, unset, onRules, onToast, onOpenRule, onNewRule }: Props & { unset: number | null; onOpenRule: (id: number) => void; onNewRule: (kind: GoodsKind, reasons: number[]) => void }) {
 const use = useRuleUse(rules.rules, setup);
 const [busy, setBusy] = useState(0);
 // A change of a rule right in the table: the switch, the default one of its kind.
 async function change(r: RequestRule, patch: Partial<RuleInput>, text: string) {
  setBusy(r.id);
  try { onRules(await saveRule(r.id, ruleInput({ ...r, ...patch }, rules.rules, r.id))); onToast(text); } catch (e) { onToast((e as Error).message); } finally { setBusy(0); }
 }
 return <>
  <ModeCard rules={rules} unset={unset} onRules={onRules} onToast={onToast} />
  <div className="eq-toolbar"><span className="dim small">Правило действует для товаров, у которых в «Товарах» или «Классификаторе» выбрано «согласуется автоматически»</span><span className="sp" /><button type="button" className="eq-btn pri" onClick={() => onNewRule("markdown", [])}>+ Новое правило</button></div>
  <div className="eq-card"><div className="eq-tw"><table className="eq-t sl-t">
   <thead><tr><th>Правило</th><th>Причина</th><th>Условия<small>выполнены все</small></th><th>Решение<small>когда и нужна ли проверка</small></th><th className="r">За 7 дней<small>сработало</small></th><th>Включено</th></tr></thead>
   {ruleKinds.map(k => { const list = rules.rules.filter(r => r.kind === k).sort((a, b) => Number(b.default) - Number(a.default) || a.id - b.id);
    return <tbody key={k}><GroupRow kind={k} count={list.length} span={6} onAdd={() => onNewRule(k, [])} />
     {!list.length && <tr><td colSpan={6} className="dim">Правил нет — заявки согласует товаровед</td></tr>}
     {list.map(r => { const conditions = ruleConditions(r);
      return <tr key={r.id} className={`row${r.enabled ? "" : " sl-off"}`} tabIndex={0} onClick={() => onOpenRule(r.id)} onKeyDown={e => { if (e.key === "Enter" && e.target === e.currentTarget) onOpenRule(r.id); }}>
       <td className="nm"><b className="num sl-rcode">{r.code}</b>{r.default && <span className="eq-chip a">по умолчанию</span>}{setup && <small>товаров: {use.get(r.id)?.products ?? 0}</small>}
        {!r.default && <button type="button" className="eq-btn ghost sl-add" disabled={busy > 0} onClick={e => { e.stopPropagation(); void change(r, { default: true }, `Правило ${r.code} действует по умолчанию`); }}>Сделать по умолчанию</button>}</td>
       <td className="sl-wrap">{r.reasons.map((id, i) => <div key={id}>{i > 0 && <span className="dim">или </span>}{reasonName(id, rules.reasons)}</div>)}</td>
       <td className="sl-wrap">{conditions.length ? <span className="eq-chips">{conditions.map(c => <span key={c} className="eq-chip sl-cond">{c}</span>)}</span> : <span className="dim">без условий</span>}</td>
       <td className="nm"><span>{ruleDecision(r)}</span><small className="sl-block">{ruleDelay(r)} · {r.review ? "с проверкой" : "без проверки"}</small></td>
       <td className="r nm"><b className="num">{r.hits}</b>{r.undone > 0 && <small className="sl-block">отменено {r.undone}</small>}{r.hits > 0 && <a className="sl-link" href={`/merchandiser?rule=${encodeURIComponent(r.code)}`} onClick={e => e.stopPropagation()}>Заявки</a>}</td>
       <td onClick={e => e.stopPropagation()}><label className="sl-sw" title={r.enabled ? "Выключить" : "Включить"}><input type="checkbox" role="switch" aria-label={`Правило ${r.code}`} checked={r.enabled} disabled={busy > 0} onChange={e => void change(r, { enabled: e.target.checked }, `Правило ${r.code} ${e.target.checked ? "включено" : "выключено"}`)} /><i /></label></td></tr>; })}</tbody>; })}
  </table></div></div>
 </>;
}

// What the drawer of a rule opens: a rule by its id or a new one of a kind.
export type OpenRule = { id: number } | { kind: GoodsKind; reasons: number[] };
export function RuleDrawer({ open, rules, setup, onClose, onDone }: { open: OpenRule; rules: RequestRules; setup: ShelfLifeSetup | null; onClose: () => void; onDone: (v: RequestRules, text: string) => void }) {
 const rule = "id" in open ? rules.rules.find(r => r.id === open.id) ?? null : null;
 const [v, setV] = useState<RuleInput>(() => rule ? { ...rule, reasons: [...rule.reasons] } : newRule("kind" in open ? open.kind : "markdown", rules.discounts, "kind" in open ? open.reasons : []));
 const { busy, error, run } = useSaving(onDone);
 const use = useRuleUse(rules.rules, setup), at = rule ? use.get(rule.id)?.at ?? [] : [];
 const [fits, setFits] = useState<{ all: number; fits: number } | null>(null);
 const patch = (p: Partial<RuleInput>) => setV(x => ({ ...x, ...p }));
 const input = ruleInput(v, rules.rules, rule?.id), problem = ruleError(input);
 const first = !rules.rules.some(r => r.kind === v.kind && r.id !== rule?.id), isDefault = input.default;
 // How many of the requests waiting now meet the rule, as it is edited.
 const asked = problem ? "" : JSON.stringify(input);
 useEffect(() => {
  if (!asked) return;
  let alive = true;
  const t = setTimeout(() => { testRule(JSON.parse(asked) as RuleInput).then(n => { if (alive) setFits(n); }).catch(() => { if (alive) setFits(null); }); }, 350);
  return () => { alive = false; clearTimeout(t); };
 }, [asked]);
 const reasons = rules.reasons.filter(r => r.kind === v.kind && !r.other && (r.enabled || v.reasons.includes(r.id)));
 const days = v.days ?? (v.kind === "return" ? 30 : 5);
 const life = (key: RuleInput["life"], text: string, field?: ReactNode) => <label className={`sl-lk${v.life === key ? " on" : ""}`}><input type="radio" name="rule-life" checked={v.life === key} onChange={() => patch({ life: key, days: key === "days" ? days : null })} /><span className="sl-lkt">{text}</span>{field && <span className="sl-lkd">{field}</span>}</label>;
 return <Drawer title={rule ? `Правило ${rule.code}` : "Новое правило автосогласования"} label="Правило автосогласования" busy={busy} onClose={onClose}
  head={<div className="sl-dsub">{rule ? `За 7 дней сработало ${rule.hits}, отменено ${rule.undone}` : "Номер присвоится при сохранении"}</div>}
  footer={<>{rule && !rule.used && !rule.default && !at.length && <button type="button" className="eq-btn danger" disabled={busy} onClick={() => void run(() => deleteRule(rule.id), `Правило ${rule.code} удалено`)}>Удалить</button>}
   <span className="sp" /><button type="button" className="eq-btn" disabled={busy} onClick={onClose}>Отмена</button>
   <button type="button" className="eq-btn pri" disabled={busy || Boolean(problem)} onClick={() => void run(() => saveRule(rule?.id ?? 0, input), rule ? `Правило ${rule.code} сохранено` : "Правило добавлено")}>{busy ? "Сохранение…" : rule ? "Сохранить" : "Добавить правило"}</button></>}>
  <div className="eq-db-form sl-card"><div className="sl-rrows">
   <EditRow title="Вид заявки" note={rule ? "не меняется" : ""}><KindPills value={v.kind} locked={Boolean(rule)} onChange={k => setV({ ...newRule(k, rules.discounts), enabled: v.enabled, photo: v.photo, delay: v.delay, review: v.review })} /></EditRow>
   <EditRow title="Причина" note="любая из отмеченных"><div className="sl-tmodes two">{reasons.map(r => <Check key={r.id} on={v.reasons.includes(r.id)} onChange={on => patch({ reasons: on ? [...v.reasons, r.id] : v.reasons.filter(x => x !== r.id) })}>{r.name}{!r.enabled && " · скрыта"}</Check>)}</div>
    {!reasons.length && <small className="dim">Для этого вида заявок причин пока нет — добавьте их на вкладке «Типовые причины».</small>}</EditRow>
   <EditRow title="Где действует"><Check on={isDefault} disabled={first || rule?.default} onChange={on => patch({ default: on })}>по умолчанию для {kindMany[v.kind]}</Check>
    <small className="dim">{isDefault ? `Для всех товаров с автосогласованием, у которых не выбрано другое правило.${rule?.default && !first ? " Чтобы сменить, сделайте основным другое правило." : ""}` : "Только для товаров и уровней классификатора, где выбрано это правило."}
     {at.length > 0 ? ` Выбрано: ${at.slice(0, 5).join(", ")}${at.length > 5 ? ` и ещё ${at.length - 5}` : ""}.` : isDefault ? "" : " Пока нигде не выбрано."}</small></EditRow>
   <EditRow title="Срок годности"><div className="sl-tmodes">{life("", "не учитывать")}
    {v.kind === "writeoff" ? life("item", "срок годности истёк") : <>{life("item", v.kind === "markdown" ? "уценка уже разрешена правилом товара" : "возврат ещё разрешён правилом товара")}
     {life("days", `до конца срока не ${v.kind === "markdown" ? "больше" : "меньше"}`, <><input className="eq-inp sl-n" inputMode="numeric" aria-label="Дней до конца срока" value={days} onChange={e => patch({ life: "days", days: numberOf(e.target.value, 9999) })} /> дн.</>)}</>}</div></EditRow>
   <EditRow title="Ещё условия" note="должны выполняться все"><div className="sl-tmodes"><Check on={v.photo} onChange={on => patch({ photo: on })}>магазин приложил фото</Check>
    <Check on={v.max_sum !== null} onChange={on => patch({ max_sum: on ? 3000 : null })} extra={<><input className="eq-inp sl-n sum" inputMode="numeric" aria-label="Сумма заявки, рублей" value={v.max_sum ?? 3000} onChange={e => patch({ max_sum: numberOf(e.target.value, 99_999_999) })} /> ₽</>}>сумма заявки не больше</Check></div></EditRow>
   <EditRow tone="good" title="Решение">{v.kind === "markdown" ? <><span>Согласовать уценку со скидкой</span><div className="eq-seg" role="radiogroup" aria-label="Скидка">{offeredDiscounts(rules.discounts, v.discount).map(d => <button key={d.percent} type="button" role="radio" aria-checked={v.discount === d.percent} className={v.discount === d.percent ? "on" : ""} onClick={() => patch({ discount: d.percent })}>{d.name} −{d.percent}%{!d.on && " · скрыта"}</button>)}</div></>
    : <span>{v.kind === "return" ? "Согласовать возврат поставщику и ждать документа" : "Согласовать списание и ждать документа"}</span>}</EditRow>
   <EditRow tone="good" title="Задержка"><span>Согласовать через <input className="eq-inp sl-n" inputMode="numeric" aria-label="Задержка, минут" value={v.delay} onChange={e => patch({ delay: numberOf(e.target.value, maxDelay) })} /> мин. после создания заявки</span>
    <small className="dim">{v.delay ? "До этого времени заявка видна в «На согласовании», товаровед может решить сам." : "0 — согласуется сразу после создания."}</small></EditRow>
   <EditRow tone="good" title="Проверка"><Check on={v.review} onChange={on => patch({ review: on })}>показывать для возможной проверки</Check>
    <small className="dim">{v.review ? "Заявка попадёт в «Автосогласовано, не проверено», решение при этом уже действует." : "Заявка сразу попадёт в «Согласованы»."}</small></EditRow>
   <EditRow tone="good" title="Состояние"><Check on={v.enabled} onChange={on => patch({ enabled: on })}>правило включено</Check></EditRow>
  </div>
  {problem ? <p className="sl-note w">{problem}</p> : <p className="sl-note"><span>{fits ? <>Сейчас на согласовании {fits.all} {plural(fits.all, "заявка", "заявки", "заявок")} этого вида, по причине и условиям подходит <b>{fits.fits}</b>. </> : ""}Правило действует только для новых заявок.</span></p>}
  {error && <p role="alert" className="eq-error">{error}</p>}</div>
 </Drawer>;
}

// The default rules of the kinds over the classifier.
export function DefaultRules({ rules, onOpen }: { rules: RequestRules; onOpen: (id: number) => void }) {
 return <div className="eq-card sl-defs"><span className="dim">Правила автосогласования по умолчанию:</span>{ruleKinds.map(k => { const r = defaultRule(k, rules.rules); return <span key={k}><KindMark kind={k} />{kindTitles[k]} {r ? <RuleChip rule={r} onOpen={onOpen} /> : <span className="dim">нет</span>}</span>; })}{!rules.on && <span className="dim">· пока выключены</span>}</div>;
}
