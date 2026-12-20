import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Formik, Form, Field, FieldArray, ErrorMessage } from "formik";
import * as Yup from "yup";
import { InputText } from "primereact/inputtext";
import { Dropdown } from "primereact/dropdown";
import { Button } from "primereact/button";
import { InputSwitch } from "primereact/inputswitch";
import type {
  ConsultationDetails,
  Doctor,
  MasterItem,
  Patient,
} from "../models/clinic.models";
import {
  createConsultation,
  getConsultationById,
  getDoctors,
  getPatientById,
  searchMedications,
  searchTests,
  updateConsultation,
} from "../services/clinic.service";
import { calculateBmi, formatCurrency, genderLabel, incompletePrescription, requestErrorMessage } from "../utils/clinic.utils";
import ConsultationPrintView from "../components/ConsultationPrintView";
import DictatedInput from "../components/DictatedInput";
import PrescriptionPrintView from "../components/PrescriptionPrintView";
import { useUnsavedNavigationGuard } from "../hooks/useUnsavedNavigationGuard";

const namedItemSchema = Yup.object({
  medicationName: Yup.string(),
  dosage: Yup.string().when("medicationName", {
    is: (value: string) => Boolean(value?.trim()),
    then: (schema) => schema.trim().required("Dosage is required"),
    otherwise: (schema) => schema.nullable(),
  }),
  frequency: Yup.string().when("medicationName", {
    is: (value: string) => Boolean(value?.trim()),
    then: (schema) => schema.trim().required("Frequency is required"),
    otherwise: (schema) => schema.nullable(),
  }),
});

const validationSchema = Yup.object({
  doctorId: Yup.string().required("Doctor is required"),
  consultationFee: Yup.number().min(0, "Fee cannot be negative").required("Consultation fee is required"),
  chiefComplaint: Yup.string().nullable(),
  followUpDate: Yup.string().when("followUpRequired", {
    is: true,
    then: (schema) => schema.required("Follow-up date is required"),
    otherwise: (schema) => schema.nullable(),
  }),
  followUpNotes: Yup.string().when("followUpRequired", {
    is: true,
    then: (schema) => schema.trim().required("Follow-up reason is required"),
    otherwise: (schema) => schema.nullable(),
  }),
  prescription: Yup.object({
    items: Yup.array().of(namedItemSchema),
  }),
});

const emptyConsultation = (patientId: string): ConsultationDetails => ({
  patientId,
  doctorId: "",
  visitDate: new Date().toISOString().slice(0, 16),
  chiefComplaint: "",
  history: "",
  examination: "",
  observations: "",
  diagnosisNotes: "",
  advice: "",
  followUpRequired: false,
  followUpDate: "",
  followUpNotes: "",
  consultationFee: 0,
  vitals: {
    temperature: null,
    systolicBP: null,
    diastolicBP: null,
    pulse: null,
    respiratoryRate: null,
    oxygenSaturation: null,
    height: null,
    weight: null,
    bmi: null,
  },
  diagnoses: [{ diagnosisName: "", isPrimary: true, notes: "" }],
  tests: [],
  prescription: {
    prescriptionDate: new Date().toISOString(),
    notes: "",
    items: [{ medicationName: "", strength: "", dosage: "", frequency: "", duration: "", instructions: "", sortOrder: 0 }],
  },
});

const SECTIONS = [
  ["consult-doctor", "Doctor"],
  ["consult-vitals", "Vitals"],
  ["consult-notes", "Notes"],
  ["consult-diagnoses", "Diagnoses"],
  ["consult-tests", "Tests"],
  ["consult-rx", "Prescription"],
  ["consult-followup", "Follow-up"],
] as const;

export default function ConsultationFormPage() {
  const { patientId, id } = useParams<{ patientId?: string; id?: string }>();
  const navigate = useNavigate();
  const isNew = !id;
  const [patient, setPatient] = useState<Patient | null>(null);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [tests, setTests] = useState<MasterItem[]>([]);
  const [medications, setMedications] = useState<MasterItem[]>([]);
  const [initial, setInitial] = useState<ConsultationDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState<"none" | "consultation" | "prescription">("none");
  const [saved, setSaved] = useState<ConsultationDetails | null>(null);
  const [dirtyWarn, setDirtyWarn] = useState(false);

  useUnsavedNavigationGuard(dirtyWarn && printMode === "none");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const doctorList = await getDoctors();
      const activeDoctors = (Array.isArray(doctorList) ? doctorList : []).filter((d) => d.active !== false);
      setDoctors(activeDoctors);

      try {
        const [testList, medList] = await Promise.all([searchTests(), searchMedications()]);
        setTests(Array.isArray(testList) ? testList : []);
        setMedications(Array.isArray(medList) ? medList : []);
      } catch {
        setTests([]);
        setMedications([]);
      }

      if (id) {
        const details = await getConsultationById(id);
        const p = await getPatientById(details.patientId);
        setPatient(p);
        setInitial({
          ...details,
          visitDate: details.visitDate ? details.visitDate.slice(0, 16) : new Date().toISOString().slice(0, 16),
          followUpDate: details.followUpDate ? details.followUpDate.slice(0, 10) : "",
          diagnoses: details.diagnoses?.length ? details.diagnoses : [{ diagnosisName: "", isPrimary: true }],
          tests: details.tests ?? [],
          prescription: details.prescription ?? {
            prescriptionDate: new Date().toISOString(),
            items: [{ medicationName: "", dosage: "", frequency: "", duration: "", instructions: "" }],
          },
          vitals: details.vitals ?? emptyConsultation(details.patientId).vitals,
        });
        setSaved(details);
      } else if (patientId) {
        const p = await getPatientById(patientId);
        setPatient(p);
        const base = emptyConsultation(patientId);
        base.vitals = {
          ...base.vitals!,
          height: p.height ?? null,
          weight: p.weight ?? null,
          bmi: p.bmi ?? calculateBmi(p.height, p.weight),
        };
        const linked = activeDoctors.find((d) => d.userId);
        const selected = linked || (activeDoctors.length === 1 ? activeDoctors[0] : undefined);
        if (selected?.id) {
          base.doctorId = selected.id;
          base.consultationFee = Number(selected.defaultConsultationFee || 0);
        }
        setInitial(base);
      }
    } catch (err) {
      setInitial(null);
      setLoadError(requestErrorMessage(err, "Consultation could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [id, patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  const doctorOptions = useMemo(
    () => doctors.map((d) => ({ label: `${d.fullName}${d.specialization ? ` (${d.specialization})` : ""}`, value: d.id! })),
    [doctors]
  );

  const openPrint = (mode: "consultation" | "prescription") => {
    if (mode === "prescription" && saved && incompletePrescription(saved)) {
      if (!window.confirm("Some medicines are missing dosage or frequency. Print anyway?")) return;
    }
    setPrintMode(mode);
  };

  if (loading) {
    return <div className="p-6 text-slate-500">Loading consultation...</div>;
  }

  if (!initial) {
    return (
      <div className="p-6">
        <p className="text-red-700 mb-3">{loadError || "Unable to load consultation."}</p>
        <div className="flex gap-2">
          <Button label="Retry" className="form-button-primary" onClick={() => void load()} />
          <Button
            label="Back"
            className="form-button-secondary"
            onClick={() => navigate(patientId ? `/clinic/patients/${patientId}` : "/clinic/patients")}
          />
        </div>
      </div>
    );
  }

  if (printMode !== "none" && saved) {
    return (
      <div className="clinic-print-stage">
        <div className="no-print mb-3 flex flex-wrap gap-2">
          <Button label="Back" className="form-button-secondary" onClick={() => setPrintMode("none")} />
          <Button label="Print" className="form-button-primary" onClick={() => window.print()} />
        </div>
        {printMode === "consultation" ? (
          <ConsultationPrintView consultation={saved} patient={patient} />
        ) : (
          <PrescriptionPrintView consultation={saved} patient={patient} />
        )}
      </div>
    );
  }

  return (
    <div className="card p-6 border-2 border-gray-300 rounded-md">
      <Formik
        initialValues={initial}
        enableReinitialize
        validationSchema={validationSchema}
        onSubmit={async (values, { setSubmitting }) => {
          try {
            const payload: ConsultationDetails = {
              ...values,
              visitDate: new Date(values.visitDate).toISOString(),
              followUpDate: values.followUpRequired && values.followUpDate ? new Date(values.followUpDate).toISOString() : null,
              followUpNotes: values.followUpRequired ? values.followUpNotes?.trim() || null : null,
              diagnoses: (values.diagnoses || []).filter((d) => d.diagnosisName?.trim()),
              tests: (values.tests || []).filter((t) => t.testName?.trim()),
              prescription: {
                ...values.prescription!,
                prescriptionDate: values.prescription?.prescriptionDate || new Date().toISOString(),
                items: (values.prescription?.items || []).filter((i) => i.medicationName?.trim()),
              },
            };

            const result = values.id
              ? await updateConsultation(values.id, payload)
              : await createConsultation(payload);
            setSaved(result);
            setDirtyWarn(false);
            if (result.id) {
              navigate(`/clinic/consultations/${result.id}`);
              return;
            }
            const returnPatientId = result.patientId || patient?.id || patientId;
            navigate(returnPatientId ? `/clinic/patients/${returnPatientId}` : "/clinic/patients");
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {({ values, setFieldValue, isSubmitting, dirty }) => (
          <>
            <DirtyWatcher dirty={dirty} onDirtyChange={setDirtyWarn} />
            <Form>
              <div className="sticky top-0 z-20 -mx-6 -mt-6 mb-4 border-b bg-white px-6 py-3">
                <div className="flex flex-col md:flex-row md:justify-between gap-3">
                  <div>
                    <h1 className="text-2xl font-bold">{values.id ? "Edit Consultation" : "New Consultation"}</h1>
                    {patient && (
                      <div className="text-sm text-slate-600 mt-1">
                        {patient.fullName} · {patient.mrNumber} · {genderLabel(patient.gender)}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 no-print">
                    <Button type="submit" label={isSubmitting ? "Saving..." : "Save Consultation"} className="form-button-primary" disabled={isSubmitting} />
                    {values.id && (
                      <>
                        <Button type="button" label="Print Consultation" className="form-button-secondary" onClick={() => openPrint("consultation")} />
                        <Button type="button" label="Print Prescription" className="form-button-secondary" onClick={() => openPrint("prescription")} />
                      </>
                    )}
                    <Button
                      type="button"
                      label="Back"
                      className="form-button-secondary"
                      onClick={() => {
                        if (dirty && !window.confirm("You have unsaved changes. Leave anyway?")) return;
                        if (values.id) {
                          navigate(`/clinic/consultations/${values.id}`);
                          return;
                        }
                        navigate(patient?.id ? `/clinic/patients/${patient.id}` : "/clinic/patients");
                      }}
                    />
                  </div>
                </div>
                <nav className="mt-3 flex flex-wrap gap-2" aria-label="Consultation sections">
                  {SECTIONS.map(([sectionId, label]) => (
                    <button
                      key={sectionId}
                      type="button"
                      className="text-sm underline text-slate-700"
                      onClick={() => document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                    >
                      {label}
                    </button>
                  ))}
                </nav>
              </div>

              <div className="mb-4 border border-amber-700 bg-amber-50 px-3 py-2 rounded">
                <span className="font-semibold uppercase text-amber-900">Allergies: </span>
                <span className="font-bold text-amber-950">{patient?.allergies?.trim() || "No known allergies"}</span>
              </div>

              <section id="consult-doctor" className="mb-5 scroll-mt-28">
                <h2 className="text-lg font-semibold mb-2">Doctor & Fee</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="consult-doctorId" className="form-input-label">Doctor *</label>
                    <Dropdown
                      inputId="consult-doctorId"
                      value={values.doctorId}
                      options={doctorOptions}
                      filter
                      placeholder="Select doctor"
                      className="form-input"
                      onChange={(e) => {
                        setFieldValue("doctorId", e.value);
                        const doc = doctors.find((d) => d.id === e.value);
                        if (doc && isNew) {
                          setFieldValue("consultationFee", Number(doc.defaultConsultationFee || 0));
                        }
                      }}
                    />
                    <ErrorMessage name="doctorId" component="div" className="text-red-500 text-sm" />
                  </div>
                  <Field name="visitDate">
                    {({ field }: any) => (
                      <div>
                        <label htmlFor="consult-visitDate" className="form-input-label">Visit Date</label>
                        <InputText id="consult-visitDate" {...field} type="datetime-local" className="form-input w-full" />
                      </div>
                    )}
                  </Field>
                  <Field name="consultationFee">
                    {({ field }: any) => (
                      <div>
                        <label htmlFor="consult-fee" className="form-input-label">Consultation Fee *</label>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">Rs.</span>
                          <InputText
                            id="consult-fee"
                            {...field}
                            type="number"
                            min={0}
                            step="0.01"
                            className="form-input w-full"
                            onChange={(e) => setFieldValue("consultationFee", Number(e.target.value))}
                          />
                        </div>
                        <div className="text-sm text-slate-500 mt-1">{formatCurrency(values.consultationFee)}</div>
                        <ErrorMessage name="consultationFee" component="div" className="text-red-500 text-sm" />
                      </div>
                    )}
                  </Field>
                </div>
              </section>

              <section id="consult-vitals" className="mb-5 scroll-mt-28">
                <h2 className="text-lg font-semibold mb-2">Vitals</h2>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  {[
                    ["vitals.temperature", "Temperature (°C)"],
                    ["vitals.systolicBP", "Systolic BP"],
                    ["vitals.diastolicBP", "Diastolic BP"],
                    ["vitals.pulse", "Pulse"],
                    ["vitals.respiratoryRate", "Respiratory Rate"],
                    ["vitals.oxygenSaturation", "SpO2 (%)"],
                    ["vitals.height", "Height (cm)"],
                    ["vitals.weight", "Weight (kg)"],
                    ["vitals.bmi", "BMI"],
                  ].map(([name, label]) => (
                    <Field key={name} name={name}>
                      {({ field }: any) => (
                        <div>
                          <label htmlFor={`consult-${name}`} className="form-input-label">{label}</label>
                          <InputText
                            id={`consult-${name}`}
                            name={name}
                            type="number"
                            className="form-input w-full"
                            value={field.value ?? ""}
                            readOnly={name === "vitals.bmi"}
                            onChange={(e) => {
                              const val = e.target.value === "" ? null : Number(e.target.value);
                              setFieldValue(name, val);
                              if (name === "vitals.height" || name === "vitals.weight") {
                                const height = name === "vitals.height" ? val : values.vitals?.height;
                                const weight = name === "vitals.weight" ? val : values.vitals?.weight;
                                setFieldValue("vitals.bmi", calculateBmi(height, weight));
                              }
                            }}
                          />
                        </div>
                      )}
                    </Field>
                  ))}
                </div>
              </section>

              <section id="consult-notes" className="scroll-mt-28">
                {[
                  ["chiefComplaint", "Chief Complaint"],
                  ["history", "History / History of Present Illness"],
                  ["examination", "Examination"],
                  ["observations", "Doctor Observations"],
                  ["diagnosisNotes", "Diagnosis Notes"],
                  ["advice", "Advice / Instructions"],
                ].map(([name, label]) => (
                  <section className="mb-4" key={name}>
                    <DictatedInput name={name} label={label} rows={3} />
                  </section>
                ))}
              </section>

              <section id="consult-diagnoses" className="mb-5 scroll-mt-28">
                <h2 className="text-lg font-semibold mb-2">Diagnoses</h2>
                <FieldArray name="diagnoses">
                  {({ push, remove }) => (
                    <div className="space-y-2">
                      {(values.diagnoses || []).map((_, index) => (
                        <div key={index} className="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
                          <DictatedInput
                            name={`diagnoses.${index}.diagnosisName`}
                            label="Diagnosis"
                            className="md:col-span-2"
                          />
                          <div className="flex items-center gap-2 pb-2">
                            <InputSwitch
                              inputId={`consult-primary-${index}`}
                              checked={!!values.diagnoses?.[index]?.isPrimary}
                              onChange={(e) => setFieldValue(`diagnoses.${index}.isPrimary`, e.value)}
                            />
                            <label htmlFor={`consult-primary-${index}`} className="text-sm">Primary</label>
                          </div>
                          <Button
                            type="button"
                            label="Remove"
                            className="form-button-secondary p-button-sm"
                            onClick={() => remove(index)}
                          />
                        </div>
                      ))}
                      <Button type="button" label="Add Diagnosis" className="form-button-secondary" onClick={() => push({ diagnosisName: "", isPrimary: false })} />
                    </div>
                  )}
                </FieldArray>
              </section>

              <section id="consult-tests" className="mb-5 scroll-mt-28">
                <h2 className="text-lg font-semibold mb-2">Recommended Tests</h2>
                <datalist id="clinic-test-suggestions">
                  {tests.map((item) => (
                    <option key={item.id} value={item.name} />
                  ))}
                </datalist>
                <FieldArray name="tests">
                  {({ push, remove }) => (
                    <div className="space-y-2">
                      {(values.tests || []).length === 0 && (
                        <div className="text-sm text-slate-500">No tests have been recommended.</div>
                      )}
                      {(values.tests || []).map((_, index) => (
                        <div key={index} className="grid grid-cols-1 md:grid-cols-3 gap-2 items-end">
                          <Field name={`tests.${index}.testName`}>
                            {({ field }: any) => (
                              <div>
                                <label htmlFor={`consult-test-${index}`} className="form-input-label">Test</label>
                                <InputText
                                  id={`consult-test-${index}`}
                                  {...field}
                                  className="form-input w-full"
                                  list="clinic-test-suggestions"
                                />
                              </div>
                            )}
                          </Field>
                          <Field name={`tests.${index}.notes`}>
                            {({ field }: any) => (
                              <div>
                                <label htmlFor={`consult-test-notes-${index}`} className="form-input-label">Notes</label>
                                <InputText id={`consult-test-notes-${index}`} {...field} className="form-input w-full" />
                              </div>
                            )}
                          </Field>
                          <Button
                            type="button"
                            label="Remove"
                            className="form-button-secondary p-button-sm"
                            onClick={() => remove(index)}
                          />
                        </div>
                      ))}
                      <Button
                        type="button"
                        label="Add Test"
                        className="form-button-secondary"
                        onClick={() => push({ testName: "", notes: "" })}
                      />
                    </div>
                  )}
                </FieldArray>
              </section>

              <section id="consult-rx" className="mb-5 scroll-mt-28">
                <h2 className="text-lg font-semibold mb-2">Prescription</h2>
                <datalist id="clinic-medication-suggestions">
                  {medications.map((item) => (
                    <option key={item.id} value={item.name} />
                  ))}
                </datalist>
                <FieldArray name="prescription.items">
                  {({ push, remove }) => (
                    <div className="space-y-3">
                      {(values.prescription?.items || []).length === 0 && (
                        <div className="text-sm text-slate-500">No prescriptions found.</div>
                      )}
                      {(values.prescription?.items || []).map((_, index) => (
                        <div key={index} className="grid grid-cols-1 md:grid-cols-3 gap-2 border p-3 rounded">
                          <Field name={`prescription.items.${index}.medicationName`}>
                            {({ field }: any) => (
                              <div>
                                <label htmlFor={`consult-med-${index}`} className="form-input-label">Medication</label>
                                <InputText
                                  id={`consult-med-${index}`}
                                  {...field}
                                  className="form-input w-full"
                                  list="clinic-medication-suggestions"
                                />
                              </div>
                            )}
                          </Field>
                          <Field name={`prescription.items.${index}.strength`}>
                            {({ field }: any) => (
                              <div>
                                <label htmlFor={`consult-strength-${index}`} className="form-input-label">Strength</label>
                                <InputText id={`consult-strength-${index}`} {...field} className="form-input w-full" />
                              </div>
                            )}
                          </Field>
                          <Field name={`prescription.items.${index}.dosage`}>
                            {({ field }: any) => (
                              <div>
                                <label htmlFor={`consult-dosage-${index}`} className="form-input-label">Dosage</label>
                                <InputText id={`consult-dosage-${index}`} {...field} className="form-input w-full" />
                                <ErrorMessage name={`prescription.items.${index}.dosage`} component="div" className="text-red-500 text-sm" />
                              </div>
                            )}
                          </Field>
                          <Field name={`prescription.items.${index}.frequency`}>
                            {({ field }: any) => (
                              <div>
                                <label htmlFor={`consult-frequency-${index}`} className="form-input-label">Frequency</label>
                                <InputText id={`consult-frequency-${index}`} {...field} className="form-input w-full" />
                                <ErrorMessage name={`prescription.items.${index}.frequency`} component="div" className="text-red-500 text-sm" />
                              </div>
                            )}
                          </Field>
                          <Field name={`prescription.items.${index}.duration`}>
                            {({ field }: any) => (
                              <div>
                                <label htmlFor={`consult-duration-${index}`} className="form-input-label">Duration</label>
                                <InputText id={`consult-duration-${index}`} {...field} className="form-input w-full" />
                              </div>
                            )}
                          </Field>
                          <Field name={`prescription.items.${index}.instructions`}>
                            {({ field }: any) => (
                              <div>
                                <label htmlFor={`consult-instructions-${index}`} className="form-input-label">Instructions</label>
                                <InputText id={`consult-instructions-${index}`} {...field} className="form-input w-full" />
                              </div>
                            )}
                          </Field>
                          <div className="md:col-span-3">
                            <Button
                              type="button"
                              label="Remove"
                              className="form-button-secondary p-button-sm"
                              onClick={() => remove(index)}
                            />
                          </div>
                        </div>
                      ))}
                      <Button
                        type="button"
                        label="Add Medication"
                        className="form-button-secondary"
                        onClick={() =>
                          push({
                            medicationName: "",
                            strength: "",
                            dosage: "",
                            frequency: "",
                            duration: "",
                            instructions: "",
                            sortOrder: (values.prescription?.items?.length || 0) + 1,
                          })
                        }
                      />
                    </div>
                  )}
                </FieldArray>
              </section>

              <section id="consult-followup" className="mb-5 scroll-mt-28">
                <h2 className="text-lg font-semibold mb-2">Follow-up</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="flex items-center gap-2 md:col-span-3">
                    <InputSwitch
                      inputId="consult-followup-required"
                      checked={values.followUpRequired}
                      onChange={(e) => {
                        setFieldValue("followUpRequired", e.value);
                        if (!e.value) {
                          setFieldValue("followUpDate", "");
                          setFieldValue("followUpNotes", "");
                        }
                      }}
                    />
                    <label htmlFor="consult-followup-required">Follow-up required</label>
                  </div>
                  {values.followUpRequired && (
                    <>
                      <Field name="followUpDate">
                        {({ field }: any) => (
                          <div>
                            <label htmlFor="consult-followUpDate" className="form-input-label">Follow-up date <span className="text-red-500">*</span></label>
                            <InputText id="consult-followUpDate" {...field} type="date" className="form-input w-full" />
                            <ErrorMessage name="followUpDate" component="div" className="text-red-500 text-sm" />
                          </div>
                        )}
                      </Field>
                      <DictatedInput
                        name="followUpNotes"
                        label="Follow-up reason"
                        rows={2}
                        required
                        className="md:col-span-3"
                      />
                    </>
                  )}
                </div>
              </section>

              <div className="sticky bottom-0 z-20 -mx-6 -mb-6 mt-4 border-t bg-white px-6 py-3 flex gap-2 no-print">
                <Button type="submit" label={isSubmitting ? "Saving..." : "Save Consultation"} className="form-button-primary" disabled={isSubmitting} />
              </div>
            </Form>
          </>
        )}
      </Formik>
    </div>
  );
}

function DirtyWatcher({ dirty, onDirtyChange }: { dirty: boolean; onDirtyChange: (v: boolean) => void }) {
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  return null;
}
