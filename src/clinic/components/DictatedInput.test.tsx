import "@testing-library/jest-dom";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Form, Formik } from "formik";
import DictatedInput from "./DictatedInput";
import { stopDictation, type DictationRecognition } from "../utils/dictation";

class FakeRecognition implements DictationRecognition {
  lang = "";
  continuous = false;
  interimResults = false;
  onresult: DictationRecognition["onresult"] = null;
  onerror: DictationRecognition["onerror"] = null;
  onend: DictationRecognition["onend"] = null;
  start = jest.fn();
  stop = jest.fn(() => {
    this.onend?.();
  });

  hear(transcript: string) {
    this.onresult?.({ results: [{ 0: { transcript }, length: 1 }] });
  }
}

describe("DictatedInput", () => {
  const host = window as Window & { webkitSpeechRecognition?: new () => DictationRecognition };
  let recognition: FakeRecognition;

  beforeEach(() => {
    recognition = new FakeRecognition();
    host.webkitSpeechRecognition = function Recognition(this: DictationRecognition) {
      return recognition;
    } as unknown as new () => DictationRecognition;
  });

  afterEach(() => {
    act(() => {
      stopDictation();
    });
    delete host.webkitSpeechRecognition;
  });

  it("dictates into the labeled field", async () => {
    render(
      <Formik initialValues={{ chiefComplaint: "Fever" }} onSubmit={() => undefined}>
        <Form>
          <DictatedInput name="chiefComplaint" label="Chief Complaint" rows={3} />
        </Form>
      </Formik>
    );

    await userEvent.click(screen.getByRole("button", { name: "Dictate Chief Complaint" }));
    act(() => {
      recognition.hear("for three days");
    });

    expect(screen.getByLabelText("Chief Complaint")).toHaveValue("Fever for three days");
    expect(screen.getByRole("button", { name: "Stop dictating Chief Complaint" })).toHaveAttribute("aria-pressed", "true");
  });
});
