function doctorLabel(name?: string | null): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "your doctor";
  if (/^dr\.?\s/i.test(trimmed)) return trimmed;
  return `Dr ${trimmed}`;
}

/** One private WhatsApp text. The patient's name is filled in; nothing is sent to a group. */
export function buildPatientUpdateMessage(
  patientName: string,
  doctorName: string | null | undefined,
  update: string
): string {
  const name = patientName.trim() || "there";
  const body = update.trim();
  return `Assalam o Alaikum ${name}, this is an update from ${doctorLabel(doctorName)}.\n\n${body}`;
}
