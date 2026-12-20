import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button } from "primereact/button";
import type { ConsultationDetails, Patient } from "../models/clinic.models";
import { getConsultationById, getPatientById } from "../services/clinic.service";
import {
  formatClinicDate,
  formatClinicDateTime,
  formatCurrency,
  formatMeasure,
  genderLabel,
  incompletePrescription,
  isNotFoundError,
  requestErrorMessage,
} from "../utils/clinic.utils";
import ConsultationPrintView from "../components/ConsultationPrintView";
import PrescriptionPrintView from "../components/PrescriptionPrintView";

export default function ConsultationViewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [consultation, setConsultation] = useState<ConsultationDetails | null>(null);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const printMode = searchParams.get("print") === "prescription"
    ? "prescription"
    : searchParams.get("print") === "consultation"
      ? "consultation"
      : "none";

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    try {
      const details = await getConsultationById(id);
      setConsultation(details);
      try {
        setPatient(await getPatientById(details.patientId));
      } catch {
        setPatient(null);
      }
    } catch (err) {
      setConsultation(null);
      setPatient(null);
      if (isNotFoundError(err)) setNotFound(true);
      else setLoadError(requestErrorMessage(err, "Consultation could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const openPrint = (mode: "consultation" | "prescription") => {
    if (!consultation) return;
    if (mode === "prescription" && incompletePrescription(consultation)) {
      if (!window.confirm("Some medicines are missing dosage or frequency. Print anyway?")) return;
    }
    const next = new URLSearchParams(searchParams);
    next.set("print", mode);
    setSearchParams(next, { replace: true });
  };

  const closePrint = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("print");
    setSearchParams(next, { replace: true });
  };

  if (loading) {
    return <div className="p-6 text-slate-500">Loading consultation...</div>;
  }

  if (loadError) {
    return (
      <div className="p-6">
        <p className="text-red-700 mb-3">{loadError}</p>
        <div className="flex gap-2">
          <Button label="Retry" className="form-button-primary" onClick={() => void load()} />
          <Button label="Back" className="form-button-secondary" onClick={() => navigate("/clinic/patients")} />
        </div>
      </div>
    );
  }

  if (!consultation || notFound) {
    return (
      <div className="p-6">
        <p className="text-slate-500 mb-3">Consultation not found.</p>
        <Button label="Back" className="form-button-secondary" onClick={() => navigate("/clinic/patients")} />
      </div>
    );
  }

  if (printMode !== "none") {
    return (
      <div className="clinic-print-stage">
        <div className="no-print mb-3 flex flex-wrap gap-2">
          <Button label="Back" className="form-button-secondary" onClick={closePrint} />
          <Button label="Print" className="form-button-primary" onClick={() => window.print()} />
        </div>
        {printMode === "consultation" ? (
          <ConsultationPrintView consultation={consultation} patient={patient} />
        ) : (
          <PrescriptionPrintView consultation={consultation} patient={patient} />
        )}
      </div>
    );
  }

  const backTo = `/clinic/patients/${consultation.patientId}?tab=consultations`;
  const vitals = consultation.vitals;

  return (
    <div className="space-y-4">
      <div className="card p-6 border-2 border-gray-300 rounded-md">
        <div className="flex flex-col md:flex-row md:justify-between gap-3">
          <div>
            <div className="text-sm text-slate-500 font-semibold">
              {consultation.patientMRNumber || patient?.mrNumber} · Visit {consultation.visitNumber || "—"}
            </div>
            <h1 className="text-2xl font-bold">{consultation.patientName || patient?.fullName || "Consultation"}</h1>
            <div className="mt-2 text-sm text-slate-700 flex flex-wrap gap-x-4 gap-y-1">
              <span>{formatClinicDateTime(consultation.visitDate)}</span>
              <span>Doctor: {consultation.doctorName || consultation.doctor?.fullName || "—"}</span>
              <span>Fee: {formatCurrency(consultation.consultationFee)}</span>
              {patient && <span>{genderLabel(patient.gender)}</span>}
            </div>
            <div className="mt-3 border border-amber-700 bg-amber-50 px-3 py-2 rounded">
              <span className="font-semibold uppercase text-amber-900">Allergies: </span>
              <span className="font-bold text-amber-950">{patient?.allergies?.trim() || "No known allergies"}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              label="Edit"
              className="form-button-primary"
              onClick={() => navigate(`/clinic/consultations/${consultation.id}/edit`)}
            />
            <Button label="Print consultation" className="form-button-secondary" onClick={() => openPrint("consultation")} />
            <Button label="Print prescription" className="form-button-secondary" onClick={() => openPrint("prescription")} />
            <Button label="Back" className="form-button-secondary" onClick={() => navigate(backTo)} />
          </div>
        </div>
      </div>

      <div className="card p-6 border-2 border-gray-300 rounded-md grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
        <div><span className="font-semibold">Temp:</span> {formatMeasure(vitals?.temperature, "°C")}</div>
        <div><span className="font-semibold">BP:</span> {vitals?.systolicBP != null || vitals?.diastolicBP != null ? `${vitals?.systolicBP ?? "—"}/${vitals?.diastolicBP ?? "—"}` : "—"}</div>
        <div><span className="font-semibold">Pulse:</span> {formatMeasure(vitals?.pulse)}</div>
        <div><span className="font-semibold">SpO2:</span> {formatMeasure(vitals?.oxygenSaturation, "%")}</div>
        <div><span className="font-semibold">Height:</span> {formatMeasure(vitals?.height, "cm")}</div>
        <div><span className="font-semibold">Weight:</span> {formatMeasure(vitals?.weight, "kg")}</div>
        <div><span className="font-semibold">BMI:</span> {formatMeasure(vitals?.bmi)}</div>
        <div><span className="font-semibold">RR:</span> {formatMeasure(vitals?.respiratoryRate)}</div>
      </div>

      {[
        ["Chief Complaint", consultation.chiefComplaint],
        ["History", consultation.history],
        ["Examination", consultation.examination],
        ["Observations", consultation.observations],
        ["Diagnosis Notes", consultation.diagnosisNotes],
        ["Advice", consultation.advice],
      ].map(([title, value]) => (
        <div key={title as string} className="card p-6 border-2 border-gray-300 rounded-md text-sm">
          <h2 className="text-lg font-semibold mb-2">{title}</h2>
          <div className="whitespace-pre-wrap">{value?.trim() || "—"}</div>
        </div>
      ))}

      <div className="card p-6 border-2 border-gray-300 rounded-md text-sm">
        <h2 className="text-lg font-semibold mb-2">Diagnoses</h2>
        {(consultation.diagnoses?.length ?? 0) === 0 ? (
          <div>—</div>
        ) : (
          <ul className="list-disc pl-5">
            {consultation.diagnoses.map((d, i) => (
              <li key={d.id || `${d.diagnosisName}-${i}`}>
                {d.diagnosisName}
                {d.isPrimary ? " (Primary)" : ""}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card p-6 border-2 border-gray-300 rounded-md text-sm">
        <h2 className="text-lg font-semibold mb-2">Recommended Tests</h2>
        {(consultation.tests?.length ?? 0) === 0 ? (
          <div>No tests have been recommended.</div>
        ) : (
          <ul className="list-disc pl-5">
            {consultation.tests.map((t, i) => (
              <li key={t.id || `${t.testName}-${i}`}>
                {t.testName}
                {t.notes ? ` — ${t.notes}` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card p-6 border-2 border-gray-300 rounded-md text-sm">
        <h2 className="text-lg font-semibold mb-2">Prescription</h2>
        {(consultation.prescription?.items?.length ?? 0) === 0 ? (
          <div>No prescriptions found.</div>
        ) : (
          <ol className="list-decimal pl-5">
            {consultation.prescription!.items.map((item, i) => (
              <li key={item.id || `${item.medicationName}-${i}`} className="mb-1">
                <strong>{item.medicationName}</strong>
                {item.strength ? ` ${item.strength}` : ""}
                {item.dosage ? ` — ${item.dosage}` : ""}
                {item.frequency ? `, ${item.frequency}` : ""}
                {item.duration ? `, ${item.duration}` : ""}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="card p-6 border-2 border-gray-300 rounded-md text-sm">
        <h2 className="text-lg font-semibold mb-2">Follow-up</h2>
        {consultation.followUpRequired ? (
          <div>
            {formatClinicDate(consultation.followUpDate)}
            {consultation.followUpNotes ? ` — ${consultation.followUpNotes}` : ""}
          </div>
        ) : (
          <div>No follow-up required.</div>
        )}
      </div>
    </div>
  );
}
