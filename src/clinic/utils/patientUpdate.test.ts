import { buildPatientUpdateMessage } from "./patientUpdate";

describe("buildPatientUpdateMessage", () => {
  it("addresses one patient and names the doctor", () => {
    expect(
      buildPatientUpdateMessage("Ayesha Khan", "Sara Ali", "Clinic is closed tomorrow.")
    ).toBe(
      "Assalam o Alaikum Ayesha Khan, this is an update from Dr Sara Ali.\n\nClinic is closed tomorrow."
    );
  });

  it("keeps a doctor name that already has a title", () => {
    const message = buildPatientUpdateMessage("Ali", "Dr Ahmed", "Please rebook.");
    expect(message).toContain("from Dr Ahmed.");
    expect(message).not.toContain("Dr Dr");
  });

  it("trims the update and uses a fallback name", () => {
    expect(buildPatientUpdateMessage("  ", null, "  Bring your reports.  ")).toBe(
      "Assalam o Alaikum there, this is an update from your doctor.\n\nBring your reports."
    );
  });
});
