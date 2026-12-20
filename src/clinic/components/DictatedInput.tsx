import { useEffect, useRef, useState } from "react";
import { ErrorMessage, Field, type FieldProps } from "formik";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { stopDictation, subscribeDictation, toggleDictation } from "../utils/dictation";

type Props = {
  name: string;
  label: string;
  rows?: number;
  required?: boolean;
  list?: string;
  className?: string;
};

function fieldText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export default function DictatedInput({ name, label, rows, required, list, className }: Props) {
  const inputId = name.replace(/\./g, "-");

  return (
    <Field name={name}>
      {({ field, form }: FieldProps) => (
        <div className={className}>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="form-input-label" htmlFor={inputId}>
              {label}
              {required ? <span className="text-red-500"> *</span> : null}
            </label>
            <DictateButton
              name={name}
              label={label}
              value={fieldText(field.value)}
              onText={(text) => form.setFieldValue(name, text)}
            />
          </div>
          {rows ? (
            <InputTextarea
              id={inputId}
              name={field.name}
              value={fieldText(field.value)}
              onChange={field.onChange}
              onBlur={field.onBlur}
              rows={rows}
              className="form-input w-full"
            />
          ) : (
            <InputText
              id={inputId}
              name={field.name}
              value={fieldText(field.value)}
              onChange={field.onChange}
              onBlur={field.onBlur}
              className="form-input w-full"
              list={list}
            />
          )}
          <ErrorMessage name={name} component="div" className="text-red-500 text-sm" />
        </div>
      )}
    </Field>
  );
}

function DictateButton({
  name,
  label,
  value,
  onText,
}: {
  name: string;
  label: string;
  value: string;
  onText: (text: string) => void;
}) {
  const [activeName, setActiveName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const valueRef = useRef(value);
  const onTextRef = useRef(onText);
  const listening = activeName === name;

  useEffect(() => {
    valueRef.current = value;
    onTextRef.current = onText;
  });
  useEffect(() => subscribeDictation(setActiveName), []);
  useEffect(() => () => stopDictation(name), [name]);

  return (
    <div className="flex flex-col items-end">
      <div className="flex items-center gap-2">
        {listening ? <span className="text-sm text-red-600">Listening…</span> : null}
        <button
          type="button"
          className={`icon-action min-w-8 min-h-8 ${listening ? "!text-red-600" : ""}`}
          aria-pressed={listening}
          aria-label={listening ? `Stop dictating ${label}` : `Dictate ${label}`}
          title={listening ? "Stop dictation" : "Dictate"}
          onClick={() => {
            setError(null);
            toggleDictation({
              name,
              getValue: () => valueRef.current,
              onText: (text) => onTextRef.current(text),
              onError: setError,
            });
          }}
        >
          <i className={`pi ${listening ? "pi-stop-circle" : "pi-microphone"}`} aria-hidden="true" />
        </button>
      </div>
      {error ? <p className="text-red-500 text-sm mt-1 text-right">{error}</p> : null}
    </div>
  );
}
