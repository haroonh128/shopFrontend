export function appendDictation(current: string, spoken: string): string {
  const addition = spoken.replace(/\s+/g, " ").trim();
  if (!addition) return current;
  if (!current.trim()) return addition;
  return `${current.replace(/\s+$/, "")} ${addition}`;
}

/** A missing message means the pause should not be shown as a failure. */
export function dictationError(code: string): string | null {
  switch (code) {
    case "not-allowed":
      return "Allow the microphone to dictate into this field.";
    case "service-not-allowed":
      return "Dictation is blocked on this page. Open the clinic on https or localhost in Chrome or Edge.";
    case "audio-capture":
      return "No microphone was found.";
    case "network":
      return "The browser could not reach its speech service. Check the internet connection and try again.";
    case "aborted":
    case "no-speech":
      return null;
    default:
      return "Dictation stopped. Try again.";
  }
}

export type DictationResultItem = ArrayLike<{ transcript: string }> & { isFinal?: boolean };

export type DictationResult = {
  resultIndex?: number;
  results: ArrayLike<DictationResultItem>;
};

export function dictationStartError(secure: boolean, supported: boolean): string | null {
  if (!secure) return "Dictation needs a secure page. Open the clinic on https or localhost.";
  if (!supported) return "Dictation needs Chrome or Edge.";
  return null;
}

export type DictationRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: DictationResult) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type RecognitionConstructor = new () => DictationRecognition;

type DictationHost = Window & {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
};

export function recognitionFactory(host: DictationHost = window): (() => DictationRecognition) | null {
  const Constructor = host.SpeechRecognition || host.webkitSpeechRecognition;
  if (!Constructor) return null;
  return () => new Constructor();
}

type DictationSession = {
  name: string;
  stop: (then?: () => void) => void;
};

type DictationRequest = {
  name: string;
  getValue: () => string;
  onText: (value: string) => void;
  onError: (message: string | null) => void;
  createRecognition?: () => DictationRecognition | null;
};

const listeners = new Set<(name: string | null) => void>();
let active: DictationSession | null = null;

function publish() {
  const name = active?.name ?? null;
  listeners.forEach((listener) => listener(name));
}

export function subscribeDictation(listener: (name: string | null) => void): () => void {
  listeners.add(listener);
  listener(active?.name ?? null);
  return () => listeners.delete(listener);
}

export function stopDictation(name?: string) {
  if (!active) return;
  if (name && active.name !== name) return;
  active.stop();
}

function readUtterance(event: DictationResult): { finalText: string; interim: string } {
  const finals: string[] = [];
  const interimParts: string[] = [];
  const start = event.resultIndex ?? 0;
  for (let index = start; index < event.results.length; index += 1) {
    const result = event.results[index];
    const transcript = result?.[0]?.transcript ?? "";
    if (!transcript.trim()) continue;
    if (result.isFinal === false) interimParts.push(transcript.trim());
    else finals.push(transcript.trim());
  }
  return {
    finalText: finals.join(" "),
    interim: interimParts.join(" "),
  };
}

function beginDictation(request: DictationRequest, recognition: DictationRecognition) {
  recognition.lang = "en-US";
  // One phrase at a time. Chrome drops audio when a continuous session is restarted immediately.
  recognition.continuous = false;
  recognition.interimResults = true;

  let committed = request.getValue() ?? "";
  let userStopped = false;
  let blocked = false;
  let afterStop: (() => void) | undefined;
  let restartTimer = 0;

  const finish = () => {
    window.clearTimeout(restartTimer);
    if (active?.name === request.name) {
      active = null;
      publish();
    }
  };

  const stop = (then?: () => void) => {
    userStopped = true;
    window.clearTimeout(restartTimer);
    afterStop = then;
    try {
      recognition.stop();
    } catch {
      const next = afterStop;
      afterStop = undefined;
      finish();
      next?.();
      return;
    }
    if (active?.name === request.name) finish();
  };

  recognition.onresult = (event) => {
    const { finalText, interim } = readUtterance(event);
    if (finalText) committed = appendDictation(committed, finalText);
    request.onText(interim ? appendDictation(committed, interim) : committed);
  };

  recognition.onerror = (event) => {
    const message = dictationError(event.error);
    if (!message) return;
    blocked = true;
    request.onError(message);
  };

  recognition.onend = () => {
    const next = afterStop;
    afterStop = undefined;
    if (userStopped || blocked) {
      finish();
      next?.();
      return;
    }
    restartTimer = window.setTimeout(() => {
      if (userStopped || blocked) return;
      try {
        recognition.start();
      } catch (error) {
        const name = error instanceof Error ? error.name : "";
        if (name === "InvalidStateError") return;
        blocked = true;
        request.onError("Dictation stopped. Try again.");
        finish();
      }
    }, 200);
  };

  active = { name: request.name, stop };
  publish();
  try {
    recognition.start();
  } catch {
    finish();
    request.onError("Dictation could not start. Try again.");
  }
}

function openRecognition(request: DictationRequest): DictationRecognition | null {
  if (request.createRecognition) return request.createRecognition();
  const create = recognitionFactory();
  return create ? create() : null;
}

export function toggleDictation(request: DictationRequest) {
  if (active?.name === request.name) {
    active.stop();
    return;
  }

  const start = () => {
    const secure = typeof window === "undefined" || window.isSecureContext !== false;
    const recognition = openRecognition(request);
    const problem = dictationStartError(secure, recognition !== null);
    if (problem || !recognition) {
      request.onError(problem ?? "Dictation needs Chrome or Edge.");
      return;
    }
    beginDictation(request, recognition);
  };

  if (active) {
    active.stop(start);
    return;
  }
  start();
}
