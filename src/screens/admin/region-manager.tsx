"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { deleteRegion, loadRegions, saveRegion } from "@/entities/store-directory/api";
import type { Region } from "@/entities/store-directory/model";
import { AdminDialog, RefreshButton, SaveActions, shouldCloseAfterSave } from "./admin-controls";

// The regions of the stores: a directory of the administration — the stores are grouped and filtered by it, a store is
// given its region in its card. A region with stores is not deleted.
export function RegionManager() {
  const [regions, setRegions] = useState<Region[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [editor, setEditor] = useState<Region | "new" | null>(null);
  const [removing, setRemoving] = useState<Region | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    loadRegions()
      .then(v => { if (active) { setRegions(v); setError(""); } })
      .catch((e: Error) => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [version]);
  const reload = () => { setLoading(true); setVersion(v => v + 1); };

  async function remove() {
    if (!removing) return;
    setBusy(true); setError("");
    try { await deleteRegion(removing.id); setRemoving(null); reload(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  return <div className="admin-panel">
    <header className="admin-section-header">
      <h2 className="admin-section-title">Регионы</h2>
      <div className="admin-actions">
        <button type="button" className="primary" disabled={loading} onClick={() => setEditor("new")}>Добавить регион</button>
        <RefreshButton disabled={loading} onClick={reload} />
      </div>
    </header>
    <p className="admin-section-note">Регион выбирают в карточке магазина; по нему группируется и фильтруется список магазинов. Регион, у которого есть магазины, удалить нельзя.</p>
    {error && !removing && <p role="alert" className="admin-error">{error}</p>}
    <div className="files-table-wrap admin-scroll-table" role="region" aria-label="Список регионов" tabIndex={0}>
      <table className="files-table personnel-table">
        <thead><tr><th>Регион</th><th>Магазинов</th><th>Действия</th></tr></thead>
        <tbody>
          {loading && !regions.length ? <tr><td colSpan={3}><span role="status">Загрузка…</span></td></tr> : regions.map(r => <tr key={r.id}>
            <td><button type="button" className="personnel-name-link" onClick={() => setEditor(r)}>{r.name}</button></td>
            <td>{r.stores || "—"}</td>
            <td><div className="admin-actions">
              <button type="button" className="row-action" aria-label={`Изменить ${r.name}`} title="Изменить" onClick={() => setEditor(r)}>
                <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5 4 4M4 20l5-1L20 8a2.8 2.8 0 0 0-4-4L5 15z" /></svg>
              </button>
              <button type="button" className="row-action danger" aria-label={`Удалить ${r.name}`} disabled={r.stores > 0} title={r.stores ? "У региона есть магазины" : "Удалить"} onClick={() => { setError(""); setRemoving(r); }}>
                <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
              </button>
            </div></td>
          </tr>)}
          {!loading && !error && !regions.length && <tr><td colSpan={3} className="files-empty">Регионов нет</td></tr>}
        </tbody>
      </table>
    </div>
    {editor && <RegionEditor region={editor === "new" ? undefined : editor} onClose={() => setEditor(null)} onSaved={close => { if (close) setEditor(null); reload(); }} />}
    {removing && <AdminDialog className="admin-dialog" ariaLabel="Удаление региона" title={<>Удалить регион «{removing.name}»?</>} closeDisabled={busy}
      actions={<button type="button" className="danger" disabled={busy} onClick={() => void remove()}>Удалить</button>} onClose={() => { if (!busy) setRemoving(null); }}>
      <p>Регион пропадёт из справочника.</p>{error && <p role="alert" className="admin-error">{error}</p>}
    </AdminDialog>}
  </div>;
}

function RegionEditor({ region, onClose, onSaved }: { region?: Region; onClose: () => void; onSaved: (close: boolean) => void }) {
  const formID = useId();
  const [saved, setSaved] = useState(region);
  const [name, setName] = useState(region?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event: FormEvent) {
    event.preventDefault();
    const close = shouldCloseAfterSave(event);
    if (!name.trim()) { setError("Укажите название региона"); return; }
    setBusy(true); setError("");
    try { setSaved(await saveRegion({ id: saved?.id, name: name.trim() })); onSaved(close); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <AdminDialog className="admin-dialog" ariaLabel={saved ? "Регион" : "Новый регион"} title={saved ? saved.name : "Новый регион"}
    actions={<SaveActions form={formID} busy={busy} />} closeDisabled={busy} onClose={() => { if (!busy) onClose(); }}>
    <form id={formID} onSubmit={save}><fieldset disabled={busy}>
      <label>Название<input autoFocus required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Например, Казань" /></label>
      {error && <p role="alert" className="admin-error">{error}</p>}
    </fieldset></form>
  </AdminDialog>;
}
