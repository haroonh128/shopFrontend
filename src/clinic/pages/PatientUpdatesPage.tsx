import { useCallback, useEffect, useState } from "react";
import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import type { ActivePatientListItem } from "../models/clinic.models";
import { getActivePatients } from "../services/clinic.service";
import { toWhatsAppNumber, whatsAppUrl } from "../../core/utils/phone";
import { buildPatientUpdateMessage } from "../utils/patientUpdate";
import { formatClinicDate } from "../utils/clinic.utils";

function doctorHeading(name?: string | null): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "Updates";
  if (/^dr\.?\s/i.test(trimmed)) return `Updates · ${trimmed}`;
  return `Updates · Dr ${trimmed}`;
}

function canReach(phone: string): boolean {
  return toWhatsAppNumber(phone) !== null;
}

export default function PatientUpdatesPage() {
  const [items, setItems] = useState<ActivePatientListItem[]>([]);
  const [doctorName, setDoctorName] = useState<string | null>(null);
  const [doctorLinked, setDoctorLinked] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [queue, setQueue] = useState<ActivePatientListItem[] | null>(null);
  const [queueIndex, setQueueIndex] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getActivePatients();
      const nextItems = result?.items ?? [];
      setItems(nextItems);
      setDoctorName(result?.doctorName ?? null);
      setDoctorLinked(result?.doctorLinked !== false);
      setNotice(result?.notice ?? null);
      setSelected(new Set());
      setOpened(new Set());
    } catch {
      setItems([]);
      setDoctorName(null);
      setDoctorLinked(true);
      setNotice(null);
      setError("Active patients could not be loaded.");
      setSelected(new Set());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const updateText = draft.trim();
  const normalizedQuery = query.trim().toLowerCase();
  const visibleItems = normalizedQuery
    ? items.filter((item) =>
        [item.patientName, item.patientMRNumber, item.contactNumber]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery)
      )
    : items;
  const reachableVisible = visibleItems.filter((item) => canReach(item.contactNumber));
  const allVisibleSelected =
    reachableVisible.length > 0 && reachableVisible.every((item) => selected.has(item.patientId));
  const selectedPatients = items.filter((item) => selected.has(item.patientId) && canReach(item.contactNumber));
  const sample = selectedPatients[0] ?? items.find((item) => canReach(item.contactNumber)) ?? null;
  const current = queue && queueIndex >= 0 && queueIndex < queue.length ? queue[queueIndex] : null;
  const currentMessage = current ? buildPatientUpdateMessage(current.patientName, doctorName, updateText) : "";
  const currentUrl = current ? whatsAppUrl(current.contactNumber, currentMessage) : null;

  const togglePatient = (patientId: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(patientId);
      else next.delete(patientId);
      return next;
    });
  };

  const toggleVisible = (checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const item of reachableVisible) {
        if (checked) next.add(item.patientId);
        else next.delete(item.patientId);
      }
      return next;
    });
  };

  const startQueue = (patients: ActivePatientListItem[]) => {
    if (!updateText || patients.length === 0) return;
    if (patients.length > 1 && !window.confirm(`Send this update to ${patients.length} patients, one private chat at a time?`)) {
      return;
    }
    setQueue(patients);
    setQueueIndex(0);
  };

  const openCurrentWhatsApp = () => {
    if (!current || !currentUrl) return;
    window.open(currentUrl, "_blank", "noopener,noreferrer");
    setOpened((prev) => {
      const next = new Set(prev);
      next.add(current.patientId);
      return next;
    });
  };

  const advanceQueue = () => {
    if (!queue) return;
    if (queueIndex + 1 >= queue.length) {
      setQueue(null);
      return;
    }
    setQueueIndex((index) => index + 1);
  };

  return (
    <div className="card p-6 border-2 border-gray-300 rounded-md">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold">{doctorHeading(doctorName)}</h1>
          <p className="text-sm text-slate-600 mt-1">
            Write one update for your active patients. Each person gets a private WhatsApp chat, not a group.
          </p>
        </div>
        <div className="text-sm text-slate-600">
          {loading ? "Loading..." : `${items.length} active patient(s)`}
        </div>
      </div>

      {!loading && error && <p className="mb-4 text-sm text-red-700">{error}</p>}
      {!loading && !error && !doctorLinked && <p className="mb-4 text-sm text-slate-700">{notice}</p>}

      <div className="mb-4">
        <label htmlFor="patient-update" className="form-input-label">
          Update
        </label>
        <InputTextarea
          id="patient-update"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={4}
          className="form-input w-full"
          placeholder="Clinic is closed tomorrow. Please rebook your visit."
          disabled={!doctorLinked || Boolean(error)}
        />
        <p className="text-sm text-slate-600 mt-2">
          The same update is sent to each selected patient, with their own name. It is sent only after you press send in WhatsApp.
        </p>
        {sample && updateText && (
          <div className="mt-3">
            <div className="text-sm font-semibold">Example for {sample.patientName}</div>
            <p className="text-sm whitespace-pre-wrap mt-1">{buildPatientUpdateMessage(sample.patientName, doctorName, updateText)}</p>
          </div>
        )}
      </div>

      <div className="flex flex-col md:flex-row md:items-center gap-2 mb-3">
        <InputText
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, MR number, or phone"
          className="form-input md:max-w-sm"
          aria-label="Search patients"
        />
        <div className="md:ms-auto">
          <Button
            type="button"
            label={selectedPatients.length ? `Message selected (${selectedPatients.length})` : "Message selected"}
            icon="pi pi-whatsapp"
            className="form-button-primary"
            disabled={!updateText || selectedPatients.length === 0}
            onClick={() => startQueue(selectedPatients)}
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead>
            <tr className="bg-slate-100">
              <th className="p-2 w-10">
                <Checkbox
                  checked={allVisibleSelected}
                  disabled={reachableVisible.length === 0}
                  onChange={(e) => toggleVisible(Boolean(e.checked))}
                  aria-label="Select all patients on this list who can receive WhatsApp"
                />
              </th>
              <th className="p-2">Patient</th>
              <th className="p-2">MR Number</th>
              <th className="p-2">Phone</th>
              <th className="p-2">Last visit with you</th>
              <th className="p-2">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="p-4 text-center text-slate-500">Loading active patients...</td>
              </tr>
            )}
            {!loading && error && (
              <tr>
                <td colSpan={6} className="p-4 text-center text-slate-500">Active patients could not be loaded.</td>
              </tr>
            )}
            {!loading && !error && !doctorLinked && (
              <tr>
                <td colSpan={6} className="p-4 text-center text-slate-500">No patients to show.</td>
              </tr>
            )}
            {!loading && !error && doctorLinked && visibleItems.length === 0 && (
              <tr>
                <td colSpan={6} className="p-4 text-center text-slate-500">
                  {items.length === 0 ? "No active patients." : "No patients match this search."}
                </td>
              </tr>
            )}
            {!loading && !error && visibleItems.map((item) => {
              const reachable = canReach(item.contactNumber);
              return (
                <tr key={item.patientId} className="border-b hover:bg-slate-50">
                  <td className="p-2">
                    <Checkbox
                      inputId={`update-patient-${item.patientId}`}
                      checked={selected.has(item.patientId)}
                      disabled={!reachable}
                      onChange={(e) => togglePatient(item.patientId, Boolean(e.checked))}
                      aria-label={`Select ${item.patientName}`}
                    />
                  </td>
                  <td className="p-2 font-semibold">{item.patientName}</td>
                  <td className="p-2">{item.patientMRNumber || "—"}</td>
                  <td className="p-2">
                    {item.contactNumber || "—"}
                    {!reachable && (
                      <div className="text-amber-800">This number cannot be opened in WhatsApp.</div>
                    )}
                  </td>
                  <td className="p-2">{formatClinicDate(item.lastVisitDate)}</td>
                  <td className="p-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        label="WhatsApp"
                        icon="pi pi-whatsapp"
                        className="form-button-primary p-button-sm"
                        disabled={!updateText || !reachable}
                        onClick={() => startQueue([item])}
                      />
                      {opened.has(item.patientId) && <span className="text-slate-600">Opened</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog
        header={current ? `Message ${current.patientName}` : "WhatsApp"}
        visible={Boolean(current)}
        style={{ width: "36rem", maxWidth: "95vw" }}
        onHide={() => setQueue(null)}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button label="Close" className="form-button-secondary" onClick={() => setQueue(null)} />
            <Button
              type="button"
              label={queue && queueIndex + 1 >= queue.length ? "Done" : "Next patient"}
              className="form-button-secondary"
              onClick={advanceQueue}
            />
            <Button
              type="button"
              label="Open WhatsApp"
              icon="pi pi-whatsapp"
              className="form-button-primary"
              disabled={!currentUrl}
              onClick={openCurrentWhatsApp}
            />
          </div>
        }
      >
        {current && queue && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              {queueIndex + 1} of {queue.length}. This opens a private chat with {current.patientName}
              {current.contactNumber ? ` (${current.contactNumber})` : ""}. Other patients are not included.
            </p>
            <p className="text-sm text-slate-600">
              Press send in WhatsApp, then come back and open the next patient.
            </p>
            {!currentUrl && (
              <p className="text-sm text-amber-800">
                This number cannot be opened in WhatsApp. Use a number starting with 03 or +92.
              </p>
            )}
            {opened.has(current.patientId) && (
              <p className="text-sm text-slate-700">WhatsApp was opened for this patient.</p>
            )}
            <label htmlFor="patient-update-preview" className="form-input-label">
              What {current.patientName} will see
            </label>
            <InputTextarea
              id="patient-update-preview"
              value={currentMessage}
              readOnly
              rows={6}
              className="form-input w-full"
            />
          </div>
        )}
      </Dialog>
    </div>
  );
}
