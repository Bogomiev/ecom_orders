"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Store } from "@/entities/store";
import {
  getAccessTokenFromLocation,
  clearLegacyAccessStorage,
  getStoredStoreSelection,
  removeAccessTokenFromLocation,
  setStoreAuthorized,
  setStoredStoreSelection,
  toStoreSelectionSnapshot
} from "@/entities/store";
import { getStores } from "@/entities/store/api/get-stores";
import { getAccessTokenSettings } from "@/entities/store/api/access-token-is-valid";
import { login, loginByCodeFromLocation, restoreSession, getCurrentUser, AUTH_CHANGED_EVENT, SESSION_EXPIRED_EVENT } from "@/shared/api/auth";
import { showsOfficeServices } from "@/shared/lib/permissions";
import { usePageNotifications } from "@/shared/lib/use-page-notifications";
import { Dialog } from "@/shared/ui/dialog";
import { PageNotificationStack } from "@/shared/ui/page-notification";

const LEGACY_STORAGE_KEY = "ecom-orders-selected-store-id";
const PIN_LENGTH = 5;

type StoreSelection = Store | null;

type StoresState = {
  error: string | null;
  isLoading: boolean;
  stores: Store[];
};

const initialStoresState: StoresState = {
  error: null,
  isLoading: true,
  stores: []
};

function LocationIcon({ selected = false }: { selected?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className={`h-5 w-5 shrink-0 ${selected ? "text-blue-600" : "app-text"}`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d="M12 21s7-5.1 7-11a7 7 0 0 0-14 0c0 5.9 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

function StoreBuildingIcon() {
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-500">
      <svg
        aria-hidden="true"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
        viewBox="0 0 24 24"
      >
        <path d="M5 21V7l7-4v18M12 8h7v13M3 21h18" />
        <path d="M8 9h1M8 13h1M8 17h1M15 12h1M15 16h1" />
      </svg>
    </span>
  );
}

function StorePickerButton({
  disabled,
  statusText,
  selectedStore,
  onOpen
}: {
  disabled: boolean;
  statusText?: string;
  selectedStore: StoreSelection;
  onOpen: () => void;
}) {
  return (
    <button
      className="flex min-h-12 w-full min-w-0 items-center justify-start gap-2.5 rounded-lg border app-border app-surface px-2.5 py-1.5 text-left shadow-sm transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none sm:w-[23rem]"
      disabled={disabled}
      type="button"
      onClick={onOpen}
    >
      <StoreBuildingIcon />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-extrabold leading-tight app-text">
          {statusText ??
            (disabled || selectedStore === null
              ? "Магазин не выбран"
              : selectedStore.name)}
        </span>
        {selectedStore && !statusText ? (
          <span className="mt-0.5 block truncate text-[10px] leading-tight app-muted">
            {selectedStore.address}
          </span>
        ) : null}
      </span>
      <svg
        aria-hidden="true"
        className="h-5 w-5 shrink-0 app-muted"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
      >
        <path d="m8 10 4 4 4-4" />
      </svg>
    </button>
  );
}

function PinDots({ pin, hasError }: { pin: string; hasError: boolean }) {
  return (
    <div aria-label={`Введено цифр PIN: ${pin.length} из ${PIN_LENGTH}`} className="flex justify-center gap-4">
      {Array.from({ length: PIN_LENGTH }, (_, index) => (
        <span
          className={`h-3.5 w-3.5 rounded-full border-2 ${
            index < pin.length
              ? hasError
                ? "border-red-500 bg-red-500"
                : "border-blue-500 bg-blue-500"
              : "border-slate-300 app-surface"
          }`}
          key={index}
        />
      ))}
    </div>
  );
}

function StoreSelectorModal({
  onClose,
  onSelect,
  loginOnly = false,
  storeRequired = false,
  state
}: {
  onClose: () => void;
  loginOnly?: boolean;
  storeRequired?: boolean;
  onSelect: (store: StoreSelection, pin: string) => Promise<void>;
  state: StoresState;
}) {
  const showStore = !loginOnly || storeRequired;
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingStore, setPendingStore] = useState<StoreSelection>(null);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);
  const filteredStores = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    if (!query) return state.stores;

    return state.stores.filter(
      (store) =>
        store.name.toLowerCase().includes(query) ||
        store.code.toLowerCase().includes(query)
    );
  }, [searchQuery, state.stores]);

  function enterDigit(digit: string) {
    setPin((currentPin) => currentPin.length === PIN_LENGTH ? digit : `${currentPin}${digit}`);
    setPinError(null);
  }

  function deleteDigit() {
    setPin((currentPin) => currentPin.slice(0, -1));
    setPinError(null);
  }

  function selectStore(store: Store) {
    setPendingStore(store);
    setPin("");
    setPinError(null);
  }

  async function confirmSelection() {
    if (isVerifyingPin || (showStore && pendingStore === null) || pin.length !== PIN_LENGTH) return;

    setIsVerifyingPin(true);
    setPinError(null);
    try {
      await onSelect(pendingStore, pin);
    } catch (error) {
      setPinError(error instanceof Error ? error.message : "Не удалось выполнить вход");
      setPin("");
    } finally {
      setIsVerifyingPin(false);
    }
  }

  function handlePinKeyDown(event: KeyboardEvent) {
    if (isVerifyingPin || (showStore && pendingStore === null)) return;
    if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target instanceof HTMLInputElement) return;

    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      if (!event.repeat) enterDigit(event.key);
    } else if (event.key === "Backspace") {
      event.preventDefault();
      deleteDigit();
    } else if (event.key === "Enter" && pin.length === PIN_LENGTH) {
      event.preventDefault();
      if (!event.repeat) void confirmSelection();
    }
  }

  return (
    <Dialog
      ariaLabelledBy="store-selector-title"
      className="flex max-h-[96vh] w-full max-w-xl flex-col overflow-hidden rounded-[2rem] app-surface px-5 py-6 shadow-2xl sm:px-8"
      onClose={onClose}
      onKeyDown={handlePinKeyDown}
    >
        <h2 id="store-selector-title" className="text-center text-2xl font-extrabold app-text">{loginOnly ? "Вход" : "Смена точки"}</h2>
        <p className="mt-3 text-center text-base app-muted">
          {loginOnly ? storeRequired ? "Выберите магазин и введите PIN для входа" : "Введите PIN для входа" : "Выберите магазин и введите PIN"}
        </p>

        {showStore && <><input
          autoFocus
          className="mt-5 h-11 w-full rounded-xl border app-border app-surface-muted px-4 text-sm app-text outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          placeholder="Поиск магазина по названию или коду"
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
        />

        <div className="mt-3 max-h-52 space-y-2 overflow-y-auto pr-1">
          {state.error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{state.error}</div>
          ) : state.isLoading ? (
            <div className="px-4 py-6 text-center text-sm app-muted">Загружаем магазины...</div>
          ) : (
            filteredStores.map((store) => {
              const isSelected = pendingStore?.id === store.id;

              return (
                <button
                  className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-4 py-2 text-left transition ${
                    isSelected
                      ? "border-blue-300 bg-blue-50 text-blue-600"
                      : "app-border app-surface-muted app-text hover:border-blue-200 hover:bg-blue-50/50"
                  }`}
                  key={store.id}
                  type="button"
                  disabled={isVerifyingPin}
                  onClick={() => selectStore(store)}
                >
                  <LocationIcon selected={isSelected} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-bold">{store.name}</span>
                    <span className="mt-0.5 block truncate text-xs font-normal app-muted">
                      {store.address}
                    </span>
                  </span>
                  <span className="text-xs font-medium app-muted">{store.code}</span>
                </button>
              );
            })
          )}
          {!state.isLoading && !state.error && filteredStores.length === 0 ? (
            <div className="px-4 py-5 text-center text-sm app-muted">Магазины не найдены</div>
          ) : null}
        </div>

        </>}
        <><div className={`mt-5 rounded-2xl px-3 py-4 transition ${(loginOnly || pendingStore) ? "bg-blue-50/60" : "bg-slate-100 opacity-60"}`}>
          <div className={`mb-3 text-center text-sm font-semibold ${(loginOnly || pendingStore) ? "app-text" : "text-slate-500"}`}>
            {(loginOnly || pendingStore) ? "Укажите пин" : "Выберите магазин и введите PIN"}
          </div>
          <PinDots hasError={pinError !== null} pin={pin} />
          {pinError ? (
            <div className="mt-2 text-center text-xs font-semibold text-red-600">{pinError}</div>
          ) : null}
          {isVerifyingPin ? <div className="mt-2 text-center text-xs font-semibold text-blue-600">Проверяем PIN...</div> : null}
        </div>

        <div className={`mt-5 grid grid-cols-3 gap-2.5 transition ${(loginOnly || pendingStore) ? "" : "opacity-45"}`}>
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
            <button
              className="h-12 rounded-xl border app-border app-surface-muted text-xl font-bold app-text transition hover:bg-slate-100 active:bg-blue-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-300"
              key={digit}
              type="button"
              disabled={(showStore && pendingStore === null) || isVerifyingPin}
              onClick={() => enterDigit(digit)}
            >
              {digit}
            </button>
          ))}
          <button className="h-12 rounded-xl border app-border app-surface-muted text-sm font-bold app-muted hover:bg-slate-100" disabled={isVerifyingPin} type="button" onClick={onClose}>
            Отмена
          </button>
          <button className="h-12 rounded-xl border app-border app-surface-muted text-xl font-bold app-text hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-300" disabled={(showStore && pendingStore === null) || isVerifyingPin} type="button" onClick={() => enterDigit("0")}>
            0
          </button>
          <button aria-label="Удалить последнюю цифру" className="h-12 rounded-xl border app-border app-surface-muted text-lg font-bold app-muted hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-300" disabled={(showStore && pendingStore === null) || isVerifyingPin} type="button" onClick={deleteDigit}>
            ⌫
          </button>
        </div>

        </>
        <button
          className="mt-4 h-12 w-full rounded-xl bg-blue-600 text-base font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          disabled={(showStore && pendingStore === null) || (pin.length !== PIN_LENGTH) || isVerifyingPin}
          type="button"
          onClick={() => void confirmSelection()}
        >
          {loginOnly ? "Войти" : "Выбрать"}
        </button>

    </Dialog>
  );
}

export function StoreSelector({ triggerContainer, hideTrigger = false }: { triggerContainer?: HTMLElement | null; hideTrigger?: boolean } = {}) {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const [storeRequired, setStoreRequired] = useState(false);
  const [loginNeeded, setLoginNeeded] = useState(false);
  const [selectionAvailable, setSelectionAvailable] = useState(false);
  useEffect(() => {
    const changed = () => { const user = getCurrentUser(); setSelectionAvailable(user?.store_selection_available === true); };
    changed(); window.addEventListener(AUTH_CHANGED_EVENT, changed);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, changed);
  }, []);
  const [state, setState] = useState<StoresState>(initialStoresState);
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null | undefined>(undefined);
  const [isCheckingAccessToken, setIsCheckingAccessToken] = useState(false);
  const [isAccessTokenInvalid, setIsAccessTokenInvalid] = useState(false);
  const { dismiss, notifications, notify } = usePageNotifications();

  useEffect(() => {
    const controller = new AbortController();

    async function loadStores() {
      try {
        setStoreAuthorized(false);
        clearLegacyAccessStorage();
        // A QR code from the settings of another device signs in here and picks the same store.
        const codeLogin = loginByCodeFromLocation();
        let codeError: string | null = null;
        if (codeLogin) {
          try {
            const store = await codeLogin;
            if (controller.signal.aborted) return;
            if (store) setStoredStoreSelection(store);
          } catch (error) {
            if (controller.signal.aborted) return;
            codeError = error instanceof Error ? error.message : "Не удалось войти по QR-коду";
          }
        }
        const urlToken = getAccessTokenFromLocation();
        setIsCheckingAccessToken(true);
        const session = await restoreSession();
        if (controller.signal.aborted) return;
        // A home screen shortcut made right after a QR login keeps the spent code in its address: with a
        // session of its own the device is signed in, so the stale code is not worth an error.
        if (codeError && !session) notify({ body: codeError, title: "Вход по QR-коду", tone: "error" });
        const invitationToken = urlToken === session?.userToken ? null : urlToken;
        if (urlToken && !invitationToken) removeAccessTokenFromLocation();
        const token = invitationToken ?? session?.userToken ?? null;
        setAccessToken(token);
        setLoginNeeded(Boolean(invitationToken));
        if (token === null) {
          setIsCheckingAccessToken(false);
          setSelectedStoreId(null);
          setStoredStoreSelection(null);
          setState({ error: null, isLoading: false, stores: [] });
          notify({ body: "Откройте сервис по ссылке с токеном доступа.", title: "Требуется вход", tone: "error" });
          return;
        }
        const settings = invitationToken ? await getAccessTokenSettings(invitationToken, controller.signal) : getCurrentUser();
        if (controller.signal.aborted) return;
        setStoreRequired(Boolean(settings?.store_selection_required));
        if (invitationToken && !settings) {
          setIsCheckingAccessToken(false);
          setSelectedStoreId(null);
          setStoredStoreSelection(null);
          setIsAccessTokenInvalid(true);
          setState({ error: null, isLoading: false, stores: [] });
          notify({ body: "Откройте сервис с действительным токеном доступа.", title: "Токен доступа недействителен", tone: "error" });
          return;
        }
        setIsCheckingAccessToken(false);
        setIsAccessTokenInvalid(false);
        if (invitationToken) setIsOpen(true);
        const data = await getStores(controller.signal, invitationToken ?? undefined);
        if (controller.signal.aborted) return;
        setState({ error: null, isLoading: false, stores: data.items });

        const storedStore = getStoredStoreSelection();
        const mappedStore = session && !invitationToken ? data.items.find((store) => store.id === storedStore?.id) : null;
        if (mappedStore) {
          setSelectedStoreId(mappedStore.id);
          setStoredStoreSelection(toStoreSelectionSnapshot(mappedStore));
          setStoreAuthorized(true);
        } else {
          setSelectedStoreId(null);
          setStoredStoreSelection(null);
          setIsOpen(Boolean(invitationToken || getCurrentUser()?.store_selection_required));
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setIsCheckingAccessToken(false);
        setState((currentState) => ({
          ...currentState,
          error: error instanceof Error ? error.message : "Не удалось загрузить магазины",
          isLoading: false
        }));
      }
    }

    loadStores();
    return () => controller.abort();
  }, [notify]);

  useEffect(() => {
    function onExpired() {
      setStoreAuthorized(false);
      setSelectedStoreId(null);
      setStoredStoreSelection(null);
      const invitationToken = getAccessTokenFromLocation();
      setAccessToken(invitationToken);
      if (invitationToken) return;
      setIsOpen(false);
      notify({ body: "Откройте сервис по ссылке с токеном доступа.", title: "Сессия завершена", tone: "error" });
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [notify]);

  const selectedStore = useMemo(
    () => state.stores.find((store) => store.id === selectedStoreId) ?? null,
    [selectedStoreId, state.stores]
  );
  const handleClose = useCallback(() => setIsOpen(false), []);

  async function handleSelect(store: StoreSelection, pin: string) {
    const token = getAccessTokenFromLocation() ?? accessToken;
    if (!token) {
      throw new Error("Нет токена доступа. Откройте сервис по ссылке с токеном доступа.");
    }

    if (loginNeeded && storeRequired && !store) throw new Error("Выберите магазин");
    if (!/^\d{5}$/.test(pin)) throw new Error("Введите PIN из 5 цифр");
    await login(token, pin);
    const user = getCurrentUser();
    // A user of a store with office applications too starts from the applications, the store chosen kept for «В магазин»
    // (the home page asks for a store again when it must have one).
    const toApps = showsOfficeServices(user) && window.location.pathname === "/";
    setSelectionAvailable(user?.store_selection_available === true);
    setLoginNeeded(false);
    setStoreRequired(Boolean(user?.store_selection_required));
    removeAccessTokenFromLocation();
    if (!store) {
      if (toApps) { setIsOpen(false); router.replace("/services"); return; }
      setIsOpen(Boolean(getCurrentUser()?.store_selection_required));
      return;
    }
    setSelectedStoreId(store.id);
    setStoredStoreSelection(toStoreSelectionSnapshot(store));
    removeAccessTokenFromLocation();
    setStoreAuthorized(true);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    setIsOpen(false);
    if (toApps) router.replace("/services");
  }

  const pickerButton = (
    <StorePickerButton
      disabled={!selectionAvailable || accessToken === null || accessToken === undefined || isCheckingAccessToken || isAccessTokenInvalid}
      statusText={isCheckingAccessToken ? "Проверка токена..." : undefined}
      selectedStore={selectedStore}
      onOpen={() => { if (selectionAvailable) setIsOpen(true); }}
    />
  );

  return (
    <>
      {triggerContainer ? createPortal(pickerButton, triggerContainer) : hideTrigger ? null : pickerButton}
      <PageNotificationStack notifications={notifications} onClose={dismiss} />
      {isOpen ? (
        <StoreSelectorModal
          loginOnly={loginNeeded}
          storeRequired={storeRequired}
          state={state}
          onClose={handleClose}
          onSelect={handleSelect}
        />
      ) : null}
    </>
  );
}
