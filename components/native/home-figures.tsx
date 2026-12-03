import { FIELD_GROUPS, FIELDS } from "../../lib/metadata/fields";
import { uiStringsFor } from "../../lib/ui-strings";

// Two figures for the home page, both drawn from the editor's own data rather
// than photographed: where in a JPEG the editor writes, and the exact fields it
// can change. They give the long copy something a visitor can land on.

type FigProps = { language: string };

type Group = {
  id: string;
  title?: string;
  label?: string;
  hint?: string;
  description?: string;
};

type Field = {
  key: string;
  label: string;
  group: string;
  tag?: string;
  displayTag?: string;
};

export function FileMap({ language }: FigProps) {
  const t = uiStringsFor(language);
  return (
    <figure className="fig fig-bytes">
      <p className="fig-title">{t.figFileMapTitle}</p>
      <div className="bytes" role="img" aria-label={t.figFileMapAlt}>
        <div className="bytes-seg bytes-meta">
          <b>{t.figExif}</b>
          <span>APP1</span>
        </div>
        <div className="bytes-seg bytes-meta">
          <b>{t.figIptc}</b>
          <span>APP13</span>
        </div>
        <div className="bytes-seg bytes-meta">
          <b>{t.figXmp}</b>
          <span>APP1</span>
        </div>
        <div className="bytes-seg bytes-img">
          <b>{t.figImageData}</b>
          <span>{t.figCopied}</span>
        </div>
      </div>
      <ul className="fig-legend">
        <li>
          <span className="fig-dot fig-dot-meta" aria-hidden="true" />
          {t.figRewritten}
        </li>
        <li>
          <span className="fig-dot fig-dot-img" aria-hidden="true" />
          {t.figCopied}
        </li>
      </ul>
      <figcaption>{t.figFileMapCaption}</figcaption>
    </figure>
  );
}

export function FieldSheet({ language }: FigProps) {
  const t = uiStringsFor(language);
  const groups = FIELD_GROUPS as Group[];
  const fields = FIELDS as Field[];
  return (
    <figure className="fig fig-fields">
      <p className="fig-title">{t.figFieldsTitle}</p>
      <div className="field-sheet">
        {groups.map((group) => {
          const rows = fields.filter((field) => field.group === group.id);
          if (!rows.length) return null;
          return (
            <div className="fs-group" key={group.id}>
              <h3>{group.title ?? group.label ?? group.id}</h3>
              <p className="fs-hint">{group.hint ?? group.description ?? ""}</p>
              <ul>
                {rows.map((field) => (
                  <li key={field.key}>
                    <span className="fs-name">{field.label}</span>
                    <span className="fs-tag">
                      {(field.displayTag ?? field.tag ?? "").replace(/^EXIF\s+/, "")}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <figcaption>{t.figFieldsCaption}</figcaption>
    </figure>
  );
}
