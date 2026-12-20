import { FormEvent, useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { Dropdown } from "primereact/dropdown";
import PatientForm from "../components/PatientForm";
import type { Patient, PatientSearchParams } from "../models/clinic.models";
import { createPatient, searchPatients, updatePatient } from "../services/clinic.service";
import { formatClinicDate, genderLabel, genderOptions, requestErrorMessage } from "../utils/clinic.utils";

const emptyFilters: PatientSearchParams = {
  mrNumber: "",
  name: "",
  contactNumber: "",
  gender: "",
  page: 1,
  pageSize: 20,
  sortBy: "fullName",
  sortDesc: false,
};

export default function PatientsPage() {
  const navigate = useNavigate();
  const [view, setView] = useState<"list" | "form">("list");
  const [filters, setFilters] = useState<PatientSearchParams>(emptyFilters);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formInitial, setFormInitial] = useState<Partial<Patient>>({});

  const load = useCallback(async (params: PatientSearchParams = filters) => {
    setLoading(true);
    setError(null);
    try {
      const result = await searchPatients(params);
      setPatients(result?.items ?? []);
      setTotalCount(result?.totalCount ?? 0);
    } catch (err) {
      setError(requestErrorMessage(err, "Patients could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void load(emptyFilters);
    // Initial list load only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = (event?: FormEvent) => {
    event?.preventDefault();
    const next = { ...filters, page: 1 };
    setFilters(next);
    void load(next);
  };

  const clearFilters = () => {
    setFilters(emptyFilters);
    void load(emptyFilters);
  };

  const openRegister = () => {
    setFormInitial({});
    setView("form");
  };

  const handleSubmit = async (values: Patient) => {
    const payload: Patient = {
      ...values,
      dateOfBirth: values.dateOfBirth || null,
      height: values.height || null,
      weight: values.weight || null,
      bmi: values.bmi || null,
    };
    if (values.id) {
      await updatePatient(values.id, payload);
      setView("list");
      await load(filters);
      return;
    }
    const created = await createPatient(payload);
    if (created?.id) {
      navigate(`/clinic/patients/${created.id}`);
      return;
    }
    setView("list");
    await load(filters);
  };

  if (view === "form") {
    return (
      <PatientForm
        initialValues={formInitial}
        onSubmit={handleSubmit}
        onCancel={() => setView("list")}
      />
    );
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / (filters.pageSize || 20)));
  const hasSearch = Boolean(
    filters.mrNumber || filters.name || filters.contactNumber || filters.gender
  );

  return (
    <div className="card p-6 border-2 border-gray-300 rounded-md">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
        <h1 className="text-2xl font-bold">Patients</h1>
        <Button label="Add patient" icon="pi pi-plus" className="form-button-primary" onClick={openRegister} />
      </div>

      <form className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-3" onSubmit={handleSearch}>
        <div>
          <label htmlFor="patient-filter-mr" className="form-input-label">MR Number</label>
          <InputText
            id="patient-filter-mr"
            placeholder="MR Number"
            value={filters.mrNumber || ""}
            onChange={(e) => setFilters((f) => ({ ...f, mrNumber: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSearch();
              }
            }}
            className="form-input"
          />
        </div>
        <div>
          <label htmlFor="patient-filter-name" className="form-input-label">Patient Name</label>
          <InputText
            id="patient-filter-name"
            placeholder="Patient Name"
            value={filters.name || ""}
            onChange={(e) => setFilters((f) => ({ ...f, name: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSearch();
              }
            }}
            className="form-input"
          />
        </div>
        <div>
          <label htmlFor="patient-filter-phone" className="form-input-label">Contact Number</label>
          <InputText
            id="patient-filter-phone"
            placeholder="Contact Number"
            value={filters.contactNumber || ""}
            onChange={(e) => setFilters((f) => ({ ...f, contactNumber: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSearch();
              }
            }}
            className="form-input"
          />
        </div>
        <div>
          <label htmlFor="patient-filter-gender" className="form-input-label">Gender</label>
          <Dropdown
            inputId="patient-filter-gender"
            value={filters.gender || null}
            options={genderOptions}
            showClear
            placeholder="Gender"
            onChange={(e) => setFilters((f) => ({ ...f, gender: e.value || "" }))}
            className="form-input"
          />
        </div>
        <div className="flex gap-2 items-end">
          <Button type="submit" label="Search" className="form-button-primary" />
          <Button type="button" label="Clear" className="form-button-secondary" onClick={clearFilters} />
        </div>
      </form>

      {error && (
        <div className="mb-3 border border-red-300 bg-red-50 px-3 py-2 rounded text-sm text-red-800 flex flex-wrap items-center justify-between gap-2">
          <span>{error}</span>
          <Button type="button" label="Retry" className="form-button-secondary p-button-sm" onClick={() => void load(filters)} />
        </div>
      )}

      <div className="hidden md:block overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead>
            <tr className="bg-slate-100">
              <th className="p-2">MR Number</th>
              <th className="p-2">Name</th>
              <th className="p-2">Age</th>
              <th className="p-2">Gender</th>
              <th className="p-2">Contact</th>
              <th className="p-2">Last Visit</th>
              <th className="p-2">Last Doctor</th>
              <th className="p-2">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={8} className="p-4 text-center text-slate-500">Searching patients...</td>
              </tr>
            )}
            {!loading && !error && patients.length === 0 && (
              <tr>
                <td colSpan={8} className="p-4 text-center text-slate-500">
                  <div>{hasSearch ? "No patient found matching your search." : "No patients registered yet."}</div>
                  <Button
                    type="button"
                    label="Register patient"
                    className="form-button-primary mt-3"
                    onClick={openRegister}
                  />
                </td>
              </tr>
            )}
            {!loading && patients.map((p) => (
              <tr key={p.id} className="border-b hover:bg-slate-50">
                <td className="p-2 font-semibold">{p.mrNumber}</td>
                <td className="p-2">{p.fullName}</td>
                <td className="p-2">{p.age ?? "—"}</td>
                <td className="p-2">{genderLabel(p.gender)}</td>
                <td className="p-2">{p.contactNumber || "—"}</td>
                <td className="p-2">{formatClinicDate(p.lastVisitDate)}</td>
                <td className="p-2">{p.lastDoctorName || "—"}</td>
                <td className="p-2">
                  <Button
                    type="button"
                    label="View"
                    className="form-button-secondary p-button-sm"
                    onClick={() => navigate(`/clinic/patients/${p.id}`)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="md:hidden space-y-3">
        {loading && <div className="p-4 text-center text-slate-500">Searching patients...</div>}
        {!loading && !error && patients.length === 0 && (
          <div className="p-4 text-center text-slate-500">
            <div>{hasSearch ? "No patient found matching your search." : "No patients registered yet."}</div>
            <Button
              type="button"
              label="Register patient"
              className="form-button-primary mt-3"
              onClick={openRegister}
            />
          </div>
        )}
        {!loading && patients.map((p) => (
          <div key={p.id} className="border rounded-md p-3">
            <div className="font-semibold">{p.fullName}</div>
            <div className="text-sm text-slate-600">{p.mrNumber} · {p.contactNumber || "No phone"}</div>
            <div className="text-sm text-slate-600">
              {genderLabel(p.gender)}
              {p.age != null ? ` · Age ${p.age}` : ""}
              {p.lastVisitDate ? ` · Last visit ${formatClinicDate(p.lastVisitDate)}` : ""}
            </div>
            <Button
              type="button"
              label="View"
              className="form-button-secondary p-button-sm mt-2"
              onClick={() => navigate(`/clinic/patients/${p.id}`)}
            />
          </div>
        ))}
      </div>

      <div className="flex justify-between items-center mt-4">
        <div className="text-sm text-slate-600">{totalCount} patient(s)</div>
        <div className="flex gap-2 items-center">
          <Button
            type="button"
            label="Previous"
            className="form-button-secondary p-button-sm"
            disabled={(filters.page || 1) <= 1}
            onClick={() => {
              const next = { ...filters, page: (filters.page || 1) - 1 };
              setFilters(next);
              void load(next);
            }}
          />
          <span className="text-sm">
            Page {filters.page || 1} / {totalPages}
          </span>
          <Button
            type="button"
            label="Next"
            className="form-button-secondary p-button-sm"
            disabled={(filters.page || 1) >= totalPages}
            onClick={() => {
              const next = { ...filters, page: (filters.page || 1) + 1 };
              setFilters(next);
              void load(next);
            }}
          />
        </div>
      </div>
    </div>
  );
}
