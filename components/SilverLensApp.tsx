"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { CameraStage } from "@/components/CameraStage";
import { CatalogCard, type CatalogFieldMeta } from "@/components/CatalogCard";
import {
  fileToJpegDataUrl,
  makeShotId,
  nextAngleLabel,
  type AngleShot,
} from "@/lib/capture";
import { downloadText, recordsToCsv, recordsToJson, type CatalogRecord } from "@/lib/export";
import { MAX_IMAGES } from "@/lib/images";
import type { CatalogIdentification } from "@/lib/schema";

type CatalogStatus = {
  preset: string;
  presetLabel: string;
  fields: CatalogFieldMeta[];
};

type StatusPayload = {
  demo: boolean;
  model: string | null;
  provider: string;
  catalog?: CatalogStatus;
};

type IdentifyOk = {
  ok: true;
  mode: "demo" | "live";
  notice: string | null;
  preset?: CatalogStatus;
  result: CatalogIdentification;
};

const SESSION_KEY = "silver-lens-session";
const SESSION_EVENT = "silver-lens-session-change";
const EMPTY_SESSION: CatalogRecord[] = [];

let cachedSessionRaw = "";
let cachedSession = EMPTY_SESSION;

function readSession(): CatalogRecord[] {
  try {
    const stored = sessionStorage.getItem(SESSION_KEY) ?? "";
    if (stored === cachedSessionRaw) {
      return cachedSession;
    }
    cachedSessionRaw = stored;
    cachedSession = stored ? (JSON.parse(stored) as CatalogRecord[]) : EMPTY_SESSION;
    return cachedSession;
  } catch {
    cachedSessionRaw = "";
    cachedSession = EMPTY_SESSION;
    return EMPTY_SESSION;
  }
}

function writeSession(records: CatalogRecord[]) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(records));
  window.dispatchEvent(new Event(SESSION_EVENT));
}

function subscribeSession(onStoreChange: () => void) {
  window.addEventListener(SESSION_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(SESSION_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function subscribeOnline(onStoreChange: () => void) {
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

export function SilverLensApp() {
  const [shots, setShots] = useState<AngleShot[]>([]);
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<IdentifyOk | null>(null);
  const session = useSyncExternalStore(subscribeSession, readSession, () => EMPTY_SESSION);
  const offline = useSyncExternalStore(
    subscribeOnline,
    () => !navigator.onLine,
    () => false,
  );

  useEffect(() => {
    void fetch("/api/status")
      .then((response) => response.json())
      .then((payload: StatusPayload) => setStatus(payload))
      .catch(() => {
        setStatus({ demo: true, model: null, provider: "Demo plate" });
      });
  }, []);

  const statusReady = status !== null;
  const canIdentify = shots.length > 0 && !busy && statusReady;
  const demo = status?.demo ?? true;

  const addShot = (dataUrl: string) => {
    setError(null);
    setShots((currentShots) => {
      if (currentShots.length >= MAX_IMAGES) {
        setError(`Six angles is the bench limit. Remove one before adding another.`);
        return currentShots;
      }
      return [
        ...currentShots,
        { id: makeShotId(), dataUrl, label: nextAngleLabel(currentShots.length) },
      ];
    });
  };

  const onUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const dataUrl = await fileToJpegDataUrl(file);
        addShot(dataUrl);
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "That photo could not be read.");
    }
  };

  const identify = async (forceDemo = false) => {
    if (!shots.length) {
      setError("Punch or upload at least one angle of the item.");
      return;
    }
    if (!status) {
      setError("The bench is still checking whether a vision key is loaded.");
      return;
    }
    if (offline && !forceDemo && !demo) {
      setError("The bench is offline. Reconnect for a live reading. Demo still needs the app server.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/identify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          images: shots.map((shot) => shot.dataUrl),
          demo: forceDemo || demo,
        }),
      });
      const payload = (await response.json()) as IdentifyOk | { ok: false; error: string };
      if (!response.ok || !payload.ok) {
        throw new Error("error" in payload ? payload.error : "Identification failed.");
      }
      setCurrent(payload);
      const record: CatalogRecord = {
        id: makeShotId(),
        capturedAt: new Date().toISOString(),
        mode: payload.mode,
        result: payload.result,
        fields: payload.preset?.fields ?? status.catalog?.fields ?? [],
      };
      writeSession([record, ...readSession()]);
    } catch (identifyError) {
      setError(
        identifyError instanceof Error
          ? identifyError.message
          : "The catalog clerk could not finish this reading.",
      );
    } finally {
      setBusy(false);
    }
  };

  const exportStamp = () => new Date().toISOString().slice(0, 10);

  return (
    <div className="bench">
      <a className="skip-link" href="#bench-main">
        Skip to the bench
      </a>

      <header className="mast">
        <p className="mast-kicker">Catalog bench · photo identifier</p>
        <h1>Silver Lens</h1>
        <p className="mast-copy">
          Point a phone or webcam at any item. Punch a front view and a close-up of labels or
          markings. The clerk returns a catalog card, not an appraisal.
        </p>
        <div className={`mode-stamp ${demo ? "is-demo" : "is-live"}`} role="status">
          {demo
            ? "Demo plate — no vision key loaded"
            : `Live · ${status?.provider ?? "vision"} · ${status?.model ?? ""} · ${status?.catalog?.presetLabel ?? "catalog"}`}
        </div>
      </header>

      <main id="bench-main" className="bench-grid">
        <div className="bench-left">
          <CameraStage disabled={busy} onCapture={addShot} />

          <section className="upload-well" aria-labelledby="upload-heading">
            <h2 id="upload-heading">Upload angles</h2>
            <p>Drop front, back, and a sharp close-up of labels or markings. Up to six photos of the same item.</p>
            <label className="btn btn-acid upload-label">
              Choose photos
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(event) => {
                  void onUpload(event.target.files);
                  event.target.value = "";
                }}
              />
            </label>
          </section>

          <section className="shot-tray" aria-labelledby="shots-heading">
            <h2 id="shots-heading">This piece</h2>
            {shots.length === 0 ? (
              <p className="empty-copy">
                No angles yet. Punch a frame from the loupe, or upload a photo. A marking close-up
                helps more than a pretty wide shot.
              </p>
            ) : (
              <ul>
                {shots.map((shot) => (
                  <li key={shot.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={shot.dataUrl} alt={shot.label} />
                    <label>
                      Angle
                      <input
                        value={shot.label}
                        onChange={(event) => {
                          const label = event.target.value;
                          setShots((rows) =>
                            rows.map((row) => (row.id === shot.id ? { ...row, label } : row)),
                          );
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setShots((rows) => rows.filter((row) => row.id !== shot.id))}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="identify-row">
            <button
              type="button"
              className="btn btn-copper"
              onClick={() => void identify(false)}
              disabled={!canIdentify}
            >
              {busy
                ? "Reading marks…"
                : !statusReady
                  ? "Checking bench…"
                  : demo
                    ? "Run demo catalog"
                    : "Catalog this piece"}
            </button>
            {!demo && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void identify(true)}
                disabled={!canIdentify}
              >
                Run demo plate
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setShots([]);
                setCurrent(null);
                setError(null);
              }}
              disabled={busy || (shots.length === 0 && !current)}
            >
              Clear bench
            </button>
          </div>

          {offline && (
            <p className="banner banner-warn" role="status">
              Network is down. Live readings need a connection. Demo still needs the app server.
            </p>
          )}
          {error && (
            <p className="banner banner-error" role="alert">
              {error}
            </p>
          )}
          {busy && (
            <p className="banner banner-busy" role="status">
              The clerk is reading the photographs. Labels and markings need a sharp crop; this can
              take a moment.
            </p>
          )}
        </div>

        <div className="bench-right">
          {current ? (
            <CatalogCard
              result={current.result}
              fields={current.preset?.fields ?? []}
              mode={current.mode}
              notice={current.notice}
            />
          ) : (
            <section className="catalog-empty">
              <h2>Catalog card waits here</h2>
              <p>
                After a reading you will see item type, brand or maker, model, markings transcribed
                as seen, materials, and a list of what still needs another photo.
              </p>
            </section>
          )}
        </div>
      </main>

      <section className="session-tray" aria-labelledby="session-heading">
        <div className="session-head">
          <h2 id="session-heading">Session cabinet</h2>
          <p>Held in this browser only. Nothing is stored on a server.</p>
          <div className="session-actions">
            <button
              type="button"
              className="btn btn-acid"
              disabled={session.length === 0}
              onClick={() =>
                downloadText(`silver-lens-${exportStamp()}.json`, recordsToJson(session), "application/json")
              }
            >
              Export JSON
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={session.length === 0}
              onClick={() =>
                downloadText(`silver-lens-${exportStamp()}.csv`, recordsToCsv(session), "text/csv")
              }
            >
              Export CSV
            </button>
          </div>
        </div>
        {session.length === 0 ? (
          <p className="empty-copy">The cabinet is empty. Catalog a piece to fill a slot.</p>
        ) : (
          <ol>
            {session.map((record) => (
              <li key={record.id}>
                <button
                  type="button"
                  className="session-slot"
                  onClick={() =>
                    setCurrent({
                      ok: true,
                      mode: record.mode,
                      notice: record.mode === "demo" ? "Demo plate record from this session." : null,
                      preset: record.fields
                        ? {
                            preset: String(record.result.preset ?? ""),
                            presetLabel: String(record.result.preset ?? "catalog"),
                            fields: record.fields,
                          }
                        : undefined,
                      result: record.result,
                    })
                  }
                >
                  <span>{record.result.catalogTitle}</span>
                  <span>
                    {typeof record.result.itemType === "object" &&
                    record.result.itemType &&
                    "category" in (record.result.itemType as object)
                      ? String((record.result.itemType as { category?: string }).category ?? "")
                      : record.result.preset}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <footer className="bench-foot">
        <p>
          Vision models guess. Markings need a sharp close-up. This is a catalog aid, not an
          appraisal.
        </p>
      </footer>
    </div>
  );
}
