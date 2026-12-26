"use client";

import { useState } from "react";
import type { CatalogIdentification } from "@/lib/schema";

export type CatalogFieldMeta = {
  id: string;
  label: string;
  kind: string;
};

type CatalogCardProps = {
  result: CatalogIdentification;
  fields: CatalogFieldMeta[];
  mode: "demo" | "live";
  notice: string | null;
};

function confidenceLabel(value: number): string {
  if (value < 0.4) return "Low";
  if (value < 0.7) return "Guarded";
  return "Firm";
}

function Confidence({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  return (
    <span className={`confidence ${value < 0.4 ? "is-low" : ""}`}>
      {confidenceLabel(value)} {pct}%
    </span>
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function FieldBlock({ field, value }: { field: CatalogFieldMeta; value: unknown }) {
  if (field.kind === "markings") {
    const marks = Array.isArray(value) ? value : [];
    return (
      <section className="marks-block">
        <h3>{field.label}</h3>
        {marks.length === 0 ? (
          <p>No marking was readable. Do not invent one from this card.</p>
        ) : (
          <ul>
            {marks.map((mark, index) => {
              const row = asRecord(mark);
              const transcription = typeof row?.transcription === "string" ? row.transcription : "";
              const location = typeof row?.location === "string" ? row.location : "Location unstated";
              const confidence = typeof row?.confidence === "number" ? row.confidence : 0;
              return (
                <li key={`${transcription}-${index}`}>
                  <code>{transcription}</code>
                  <span>{location}</span>
                  <Confidence value={confidence} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }

  const row = asRecord(value);
  const confidence = typeof row?.confidence === "number" ? row.confidence : null;
  let body = "Unread";
  let extra: string | null = null;

  if (field.kind === "itemType") {
    body = `${String(row?.value ?? "Unknown")} · ${String(row?.category ?? "unknown")}`;
  } else if (field.kind === "nullableText") {
    body = row?.value == null || row.value === "" ? "Unread" : String(row.value);
  } else if (field.kind === "reasonedText") {
    body = String(row?.value ?? "Unread");
    extra = typeof row?.reasoning === "string" ? row.reasoning : null;
  } else if (field.kind === "notes") {
    body = String(row?.notes ?? "No notes");
  } else if (field.kind === "estimate") {
    body = row?.range == null || row.range === "" ? "Not inferable" : String(row.range);
    extra = typeof row?.reasoning === "string" ? row.reasoning : null;
  } else if (field.kind === "enumGuess") {
    body = String(row?.guess ?? "unknown").replaceAll("_", " ");
    extra = typeof row?.reasoning === "string" ? row.reasoning : null;
  }

  return (
    <div>
      <dt>{field.label}</dt>
      <dd>
        {body}
        {confidence != null && <Confidence value={confidence} />}
        {extra && <p>{extra}</p>}
      </dd>
    </div>
  );
}

export function CatalogCard({ result, fields, mode, notice }: CatalogCardProps) {
  const [copied, setCopied] = useState(false);
  const json = JSON.stringify(result, null, 2);
  const itemType = asRecord(result.itemType);
  const markingFields = fields.filter((field) => field.kind === "markings");
  const gridFields = fields.filter((field) => field.kind !== "markings");

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article className="catalog-card" aria-labelledby="catalog-title">
      <header className="catalog-head">
        <p className="kicker">{mode === "demo" ? "Demo plate" : "Catalog card"}</p>
        <h2 id="catalog-title">{result.catalogTitle}</h2>
        <p className="lede">
          {typeof itemType?.value === "string" ? itemType.value : "Item"} · {result.description}
        </p>
        <Confidence value={result.overallConfidence} />
      </header>

      {notice && <p className="notice">{notice}</p>}

      <dl className="catalog-grid">
        {gridFields.map((field) => (
          <FieldBlock key={field.id} field={field} value={result[field.id]} />
        ))}
      </dl>

      {markingFields.map((field) => (
        <FieldBlock key={field.id} field={field} value={result[field.id]} />
      ))}

      <section className="tags-block">
        <h3>Tags</h3>
        <ul>
          {result.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      </section>

      <section className="undetermined-block">
        <h3>Could not determine</h3>
        {result.undetermined.length === 0 ? (
          <p>The clerk listed no open questions. Still treat this as a photo reading.</p>
        ) : (
          <ul>
            {result.undetermined.map((item) => (
              <li key={item.field}>
                <strong>{item.field}</strong>
                <p>{item.reason}</p>
                <p className="help-photo">Next photo: {item.helpfulPhoto}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {result.notes && <p className="card-notes">{result.notes}</p>}

      <section className="json-block">
        <div className="json-head">
          <h3>Catalog JSON</h3>
          <button type="button" className="btn btn-ghost" onClick={() => void copyJson()}>
            {copied ? "Copied" : "Copy JSON"}
          </button>
          <span className="sr-only" aria-live="polite">
            {copied ? "Catalog JSON copied" : ""}
          </span>
        </div>
        <pre>
          <code>{json}</code>
        </pre>
      </section>
    </article>
  );
}
