import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button } from "primereact/button";
import PatientForm from "../components/PatientForm";
import type { ConsultationListItem, Patient } from "../models/clinic.models";
import {
  getPatientById,
  getPatientConsultations,
  updatePatient,
} from "../services/clinic.service";
import {
  bloodGroupLabel,
  formatClinicDate,
  formatCurrency,
  formatMeasure,
  genderLabel,
  isNotFoundError,
  requestErrorMessage,
} from "../utils/clinic.utils";

type Tab = "overview" | "consultations";

export default function PatientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const backTo = searchParams.get("from") === "follow-ups" ? "/clinic/follow-ups" : "/clinic/patients";
  const tab: Tab = searchParams.get("tab") === "consultations" ? "consultations" : "overview";
  const [patient, setPatient] = useState<Patient | null>(null);
  const [consultations, setConsultations] = useState<ConsultationListItem[]>([]);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    try {
      const p = await getPatientById(id);
      setPatient(p);
      try {
        const c = await getPatientConsultations(id);
        setConsultations(Array.isArray(c) ? c : []);
      } catch (consultError) {
        setConsultations([]);
        setLoadError(requestErrorMessage(consultError, "Consultations could not be loaded."));
      }
    } catch (err) {
      setPatient(null);
      setConsultations([]);
      if (isNotFoundError(err)) {
        setNotFound(true);
      } else {
        setLoadError(requestErrorMessage(err, "Patient could not be loaded."));
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const setTab = (next: Tab) => {
    const params = new URLSearchParams(searchParams);
    if (next === "overview") params.delete("tab");
    else params.set("tab", next);
    setSearchParams(params, { replace: true });
  };

  if (loading) {
    return <div className="p-6 text-slate-500">Loading patient...</div>;
  }

  if (loadError && !patient) {
    return (
      <div className="p-6">
        <p className="text-red-700 mb-3">{loadError}</p>
        <div className="flex gap-2">
          <Button label="Retry" className="form-button-primary" onClick={() => void load()} />
          <Button label="Back" className="form-button-secondary" onClick={() => navigate(backTo)} />
        </div>
      </div>
    );
  }

  if (!patient || notFound) {
    return (
      <div className="p-6">
        <p className="text-slate-500 mb-3">Patient not found.</p>
        <Button label="Back" className="form-button-secondary" onClick={() => navigate(backTo)} />
      </div>
    );
  }

  if (editing) {
    return (
      <PatientForm
        initialValues={patient}
        onSubmit={async (values) => {
          await updatePatient(patient.id!, values);
          setEditing(false);
          await load();
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="card p-6 border-2 border-gray-300 rounded-md">
        <div className="flex flex-col md:flex-row md:justify-between gap-3">
          <div>
            <div className="text-sm text-slate-500 font-semibold">{patient.mrNumber}</div>
            <h1 className="text-3xl font-bold">{patient.fullName}</h1>
            <div className="mt-2 text-sm text-slate-700 flex flex-wrap gap-x-4 gap-y-1">
              <span>Age: {patient.age ?? "—"}</span>
              <span>Gender: {genderLabel(patient.gender)}</span>
              <span>Contact: {patient.contactNumber || "—"}</span>
              <span>Blood Group: {bloodGroupLabel(patient.bloodGroup)}</span>
            </div>
            <div className="mt-3 border border-amber-700 bg-amber-50 px-3 py-2 rounded">
              <span className="font-semibold uppercase text-amber-900">Allergies: </span>
              <span className="font-bold text-amber-950">{patient.allergies?.trim() || "No known allergies"}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 no-print">
            <Button label="Edit" className="form-button-secondary" onClick={() => setEditing(true)} />
            <Button
              label="New Consultation"
              className="form-button-primary"
              onClick={() => navigate(`/clinic/patients/${patient.id}/consultations/new`)}
            />
            <Button label="Back" className="form-button-secondary" onClick={() => navigate(backTo)} />
          </div>
        </div>
      </div>

      <div className="flex gap-2 no-print" role="tablist" aria-label="Patient profile">
        <Button
          label="Overview"
          role="tab"
          aria-selected={tab === "overview"}
          className={tab === "overview" ? "form-button-primary" : "form-button-secondary"}
          onClick={() => setTab("overview")}
        />
        <Button
          label="Consultations"
          role="tab"
          aria-selected={tab === "consultations"}
          className={tab === "consultations" ? "form-button-primary" : "form-button-secondary"}
          onClick={() => setTab("consultations")}
        />
      </div>

      {tab === "overview" && (
        <div className="card p-6 border-2 border-gray-300 rounded-md grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          <div><span className="font-semibold">Email:</span> {patient.email || "—"}</div>
          <div><span className="font-semibold">Address:</span> {patient.address || "—"}</div>
          <div><span className="font-semibold">Height:</span> {formatMeasure(patient.height, "cm")}</div>
          <div><span className="font-semibold">Weight:</span> {formatMeasure(patient.weight, "kg")}</div>
          <div><span className="font-semibold">BMI:</span> {formatMeasure(patient.bmi)}</div>
          <div><span className="font-semibold">Emergency:</span> {patient.emergencyContactName || "—"} {patient.emergencyContactNumber ? `(${patient.emergencyContactNumber})` : ""}</div>
          <div className="md:col-span-2"><span className="font-semibold">Notes:</span> {patient.notes || "—"}</div>
        </div>
      )}

      {tab === "consultations" && (
        <div className="card p-6 border-2 border-gray-300 rounded-md overflow-x-auto">
          {loadError && (
            <div className="mb-3 text-sm text-red-700 flex flex-wrap items-center gap-2">
              <span>{loadError}</span>
              <Button type="button" label="Retry" className="form-button-secondary p-button-sm" onClick={() => void load()} />
            </div>
          )}
          <table className="min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="bg-slate-100">
                <th className="p-2">Date</th>
                <th className="p-2">Doctor</th>
                <th className="p-2">Chief Complaint</th>
                <th className="p-2">Diagnosis</th>
                <th className="p-2">Fee</th>
                <th className="p-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {!loadError && consultations.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-slate-500">No previous consultations found.</td>
                </tr>
              )}
              {consultations.map((c) => (
                <tr key={c.id} className="border-b hover:bg-slate-50">
                  <td className="p-2">{formatClinicDate(c.visitDate)}</td>
                  <td className="p-2">{c.doctorName}</td>
                  <td className="p-2">{c.chiefComplaint || "—"}</td>
                  <td className="p-2">{c.diagnosisSummary || "—"}</td>
                  <td className="p-2">{formatCurrency(c.consultationFee)}</td>
                  <td className="p-2">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        label="View"
                        className="form-button-secondary p-button-sm"
                        onClick={() => navigate(`/clinic/consultations/${c.id}`)}
                      />
                      <Button
                        label="Print"
                        className="form-button-secondary p-button-sm"
                        onClick={() => navigate(`/clinic/consultations/${c.id}?print=consultation`)}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
