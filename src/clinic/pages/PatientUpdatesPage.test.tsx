import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PatientUpdatesPage from "./PatientUpdatesPage";
import { getActivePatients } from "../services/clinic.service";

jest.mock("../services/clinic.service", () => ({
  getActivePatients: jest.fn(),
}));

const getActivePatientsMock = getActivePatients as jest.MockedFunction<typeof getActivePatients>;

describe("PatientUpdatesPage", () => {
  beforeEach(() => {
    getActivePatientsMock.mockResolvedValue({
      doctorLinked: true,
      doctorName: "Sara Ali",
      items: [
        {
          patientId: "1",
          patientName: "Ayesha Khan",
          patientMRNumber: "MR-000001",
          contactNumber: "03001234567",
          lastVisitDate: "2026-01-02",
        },
        {
          patientId: "2",
          patientName: "Bilal Ahmed",
          patientMRNumber: "MR-000002",
          contactNumber: "03007654321",
          lastVisitDate: "2026-02-03",
        },
      ],
    });
    jest.spyOn(window, "open").mockImplementation(() => null);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("sends the update as a private chat, one patient at a time", async () => {
    render(<PatientUpdatesPage />);

    expect(await screen.findByText("Ayesha Khan")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Update"), "Clinic is closed tomorrow.");
    expect(screen.getByRole("button", { name: /Message selected/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Ayesha Khan" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Bilal Ahmed" }));
    jest.spyOn(window, "confirm").mockReturnValue(true);
    await userEvent.click(screen.getByRole("button", { name: /Message selected/ }));

    const firstPreview = await screen.findByLabelText("What Ayesha Khan will see");
    expect(firstPreview).toHaveValue(
      "Assalam o Alaikum Ayesha Khan, this is an update from Dr Sara Ali.\n\nClinic is closed tomorrow."
    );

    await userEvent.click(screen.getByRole("button", { name: "Open WhatsApp" }));
    expect(window.open).toHaveBeenCalledWith(
      expect.stringContaining("https://wa.me/923001234567"),
      "_blank",
      "noopener,noreferrer"
    );
    const openedUrl = (window.open as jest.Mock).mock.calls[0][0] as string;
    expect(openedUrl).not.toContain("923007654321");

    await userEvent.click(screen.getByRole("button", { name: "Next patient" }));
    const secondPreview = await screen.findByLabelText("What Bilal Ahmed will see");
    expect(secondPreview).toHaveValue(
      "Assalam o Alaikum Bilal Ahmed, this is an update from Dr Sara Ali.\n\nClinic is closed tomorrow."
    );
  });
});
