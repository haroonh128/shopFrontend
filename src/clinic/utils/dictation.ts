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
    case "service-not-allowed":
      return "Allow the microphone to dictate into this field.";
    case "audio-capture":
      return "No microphone was found.";
    case "network":
      return "Dictation needs a connection. Check the network and try again.";
    case "aborted":
    case "no-speech":
      return null;
    default:
      return "Dictation stopped. Try again.";
  }
}

export type DictationResult = {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
};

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

function spokenText(event: DictationResult): string {
  let spoken = "";
  for (let index = 0; index < event.results.length; index += 1) {
    spoken += event.results[index][0]?.transcript ?? "";
  }
  return spoken;
}

function beginDictation(request: DictationRequest, recognition: DictationRecognition) {
  recognition.lang = "en-US";
  recognition.continuous = true;
  recognition.interimResults = true;

  let base = request.getValue() ?? "";
  let latest = base;
  let userStopped = false;
  let blocked = false;
  let afterStop: (() => void) | undefined;

  const finish = () => {
    if (active?.name === request.name) {
      active = null;
      publish();
    }
  };

  const stop = (then?: () => void) => {
    userStopped = true;
    afterStop = then;
    try {
      recognition.stop();
    } catch {
      finish();
      then?.();
    }
  };

  recognition.onresult = (event) => {
    latest = appendDictation(base, spokenText(event));
    request.onText(latest);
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
    base = latest;
    try {
      recognition.start();
    } catch {
      blocked = true;
      request.onError("Dictation stopped. Try again.");
      finish();
    }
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
    const recognition = openRecognition(request);
    if (!recognition) {
      request.onError("Dictation needs Chrome or Edge.");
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
