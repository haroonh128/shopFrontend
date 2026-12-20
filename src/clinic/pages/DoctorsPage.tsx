import { useCallback, useEffect, useState } from "react";
import { Button } from "primereact/button";
import DoctorForm from "../components/DoctorForm";
import type { Doctor } from "../models/clinic.models";
import { createDoctor, getDoctors, updateDoctor } from "../services/clinic.service";
import { formatCurrency, requestErrorMessage } from "../utils/clinic.utils";

export default function DoctorsPage() {
  const [view, setView] = useState<"list" | "form">("list");
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [initialValues, setInitialValues] = useState<Partial<Doctor>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getDoctors();
      setDoctors(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(requestErrorMessage(err, "Doctors could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openForm = (doctor?: Doctor) => {
    setInitialValues(doctor ?? {});
    setView("form");
  };

  const handleSubmit = async (values: Doctor) => {
    const { id, practiceId, ...rest } = values;
    if (id) {
      await updateDoctor(id, { ...rest, id, active: values.active ?? true });
    } else {
      await createDoctor({ ...rest, active: true });
    }
    await load();
    setView("list");
  };

  const setDoctorActive = async (doctor: Doctor, active: boolean) => {
    if (!doctor.id) return;
    const action = active ? "Activate" : "Deactivate";
    if (!window.confirm(`${action} doctor "${doctor.fullName}"?`)) return;
    await updateDoctor(doctor.id, { ...doctor, active });
    await load();
  };

  if (view === "form") {
    return (
      <DoctorForm
        initialValues={initialValues}
        onSubmit={handleSubmit}
        onCancel={() => setView("list")}
      />
    );
  }

  return (
    <div className="card p-6 border-2 border-gray-300 rounded-md">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">Doctors</h1>
        <Button label="Add doctor" icon="pi pi-plus" className="form-button-primary" onClick={() => openForm()} />
      </div>
      {error && (
        <div className="mb-3 text-sm text-red-700 flex flex-wrap items-center gap-2">
          <span>{error}</span>
          <Button type="button" label="Retry" className="form-button-secondary p-button-sm" onClick={() => void load()} />
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead>
            <tr className="bg-slate-100">
              <th className="p-2">Name</th>
              <th className="p-2">Specialization</th>
              <th className="p-2">Registration</th>
              <th className="p-2">Default Fee</th>
              <th className="p-2">Active</th>
              <th className="p-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="p-4 text-center text-slate-500">Loading doctors...</td>
              </tr>
            )}
            {!loading && error && (
              <tr>
                <td colSpan={6} className="p-4 text-center text-slate-500">Doctors could not be loaded.</td>
              </tr>
            )}
            {!loading && !error && doctors.length === 0 && (
              <tr>
                <td colSpan={6} className="p-4 text-center text-slate-500">
                  <div>No doctors found. Add a doctor to begin consultations.</div>
                  <Button
                    type="button"
                    label="Add doctor"
                    className="form-button-primary mt-3"
                    onClick={() => openForm()}
                  />
                </td>
              </tr>
            )}
            {!loading && !error && doctors.map((d) => (
              <tr key={d.id} className="border-b hover:bg-slate-50">
                <td className="p-2">{d.fullName}</td>
                <td className="p-2">{d.specialization || "—"}</td>
                <td className="p-2">{d.registrationNumber || "—"}</td>
                <td className="p-2">{formatCurrency(d.defaultConsultationFee)}</td>
                <td className="p-2">{d.active === false ? "No" : "Yes"}</td>
                <td className="p-2">
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" label="Edit" className="form-button-secondary p-button-sm" onClick={() => openForm(d)} />
                    {d.active === false ? (
                      <Button
                        type="button"
                        label="Activate"
                        className="form-button-secondary p-button-sm"
                        onClick={() => void setDoctorActive(d, true)}
                      />
                    ) : (
                      <Button
                        type="button"
                        label="Deactivate"
                        className="form-button-secondary p-button-sm"
                        onClick={() => void setDoctorActive(d, false)}
                      />
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
