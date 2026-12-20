import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Formik, Form, Field, ErrorMessage } from "formik";
import * as Yup from "yup";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Button } from "primereact/button";
import type { Practice } from "../models/clinic.models";
import { getCurrentPractice, updateCurrentPractice } from "../services/clinic.service";
import { requestErrorMessage } from "../utils/clinic.utils";
import { optionalPhoneSchema } from "../../core/utils/phone";

const validationSchema = Yup.object({
  name: Yup.string().trim().required("Practice name is required"),
  phone: optionalPhoneSchema(),
  email: Yup.string().nullable().email("Enter a valid email address"),
});

export default function PracticePage() {
  const navigate = useNavigate();
  const [practice, setPractice] = useState<Practice | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setPractice(await getCurrentPractice());
    } catch (err) {
      setPractice(null);
      setLoadError(requestErrorMessage(err, "Practice could not be loaded."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading) return <div className="p-6 text-slate-500">Loading practice...</div>;
  if (!practice) {
    return (
      <div className="p-6">
        <p className="text-red-700 mb-3">{loadError || "Unable to load practice."}</p>
        <Button label="Retry" className="form-button-primary" onClick={() => void load()} />
      </div>
    );
  }

  return (
    <div className="card p-6 border-2 border-gray-300 rounded-md">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <h1 className="text-2xl font-bold">Practice Settings</h1>
        <Button
          type="button"
          label="Back"
          className="form-button-secondary"
          onClick={() => navigate("/clinic/patients")}
        />
      </div>
      {savedNotice && <p className="mb-3 text-sm text-green-800">{savedNotice}</p>}
      <Formik
        initialValues={practice}
        enableReinitialize
        validationSchema={validationSchema}
        onSubmit={async (values, { setSubmitting }) => {
          try {
            const saved = await updateCurrentPractice(values);
            setPractice(saved ?? values);
            setSavedNotice("Practice saved.");
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {({ isSubmitting }) => (
          <Form className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field name="name">
              {({ field }: any) => (
                <div>
                  <label htmlFor="practice-name" className="form-input-label">Practice Name *</label>
                  <InputText id="practice-name" {...field} className="form-input w-full" />
                  <ErrorMessage name="name" component="div" className="text-red-500 text-sm" />
                </div>
              )}
            </Field>
            <Field name="phone">
              {({ field }: any) => (
                <div>
                  <label htmlFor="practice-phone" className="form-input-label">Phone</label>
                  <InputText id="practice-phone" {...field} className="form-input w-full" />
                  <ErrorMessage name="phone" component="div" className="text-red-500 text-sm" />
                </div>
              )}
            </Field>
            <Field name="email">
              {({ field }: any) => (
                <div>
                  <label htmlFor="practice-email" className="form-input-label">Email</label>
                  <InputText id="practice-email" {...field} className="form-input w-full" />
                  <ErrorMessage name="email" component="div" className="text-red-500 text-sm" />
                </div>
              )}
            </Field>
            <Field name="website">
              {({ field }: any) => (
                <div>
                  <label htmlFor="practice-website" className="form-input-label">Website</label>
                  <InputText id="practice-website" {...field} className="form-input w-full" />
                </div>
              )}
            </Field>
            <Field name="address">
              {({ field }: any) => (
                <div className="md:col-span-2">
                  <label htmlFor="practice-address" className="form-input-label">Address</label>
                  <InputTextarea id="practice-address" {...field} rows={3} className="form-input w-full" />
                </div>
              )}
            </Field>
            <div className="md:col-span-2 flex gap-2">
              <Button type="submit" label={isSubmitting ? "Saving..." : "Save Practice"} className="form-button-primary" disabled={isSubmitting} />
            </div>
          </Form>
        )}
      </Formik>
    </div>
  );
}
