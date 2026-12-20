import {
  appendDictation,
  dictationError,
  dictationStartError,
  stopDictation,
  toggleDictation,
  type DictationRecognition,
} from "./dictation";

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

describe("dictation", () => {
  afterEach(() => {
    stopDictation();
    jest.useRealTimers();
  });

  it("adds spoken words after text already in the field", () => {
    expect(appendDictation("Fever", "for three days")).toBe("Fever for three days");
    expect(appendDictation("", "  cough  ")).toBe("cough");
    expect(appendDictation("Fever", "   ")).toBe("Fever");
  });

  it("asks for the microphone and ignores a quiet pause", () => {
    expect(dictationError("not-allowed")).toMatch(/microphone/i);
    expect(dictationError("no-speech")).toBeNull();
  });

  it("writes the transcript into the field and stops on a second request", () => {
    const recognition = new FakeRecognition();
    const heard: string[] = [];
    const request = {
      name: "chiefComplaint",
      getValue: () => "Fever",
      onText: (value: string) => heard.push(value),
      onError: jest.fn(),
      createRecognition: () => recognition,
    };

    toggleDictation(request);
    expect(recognition.start).toHaveBeenCalledTimes(1);
    recognition.hear("for three days");
    expect(heard.at(-1)).toBe("Fever for three days");

    toggleDictation(request);
    expect(recognition.stop).toHaveBeenCalledTimes(1);
  });

  it("keeps listening after a phrase and appends the next one", () => {
    jest.useFakeTimers();
    const recognition = new FakeRecognition();
    recognition.stop = jest.fn();
    const heard: string[] = [];
    toggleDictation({
      name: "chiefComplaint",
      getValue: () => "",
      onText: (value) => heard.push(value),
      onError: jest.fn(),
      createRecognition: () => recognition,
    });

    recognition.hear("Fever");
    recognition.onend?.();
    expect(recognition.start).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(200);
    expect(recognition.start).toHaveBeenCalledTimes(2);

    recognition.hear("and cough");
    expect(heard.at(-1)).toBe("Fever and cough");
  });

  it("explains when the page cannot use the microphone", () => {
    expect(dictationStartError(false, true)).toMatch(/https or localhost/);
    expect(dictationStartError(true, false)).toMatch(/Chrome or Edge/);
    expect(dictationStartError(true, true)).toBeNull();
  });

  it("reports when this browser cannot dictate", () => {
    const onError = jest.fn();
    toggleDictation({
      name: "history",
      getValue: () => "",
      onText: jest.fn(),
      onError,
      createRecognition: () => null,
    });
    expect(onError).toHaveBeenCalledWith("Dictation needs Chrome or Edge.");
  });
});
