import type { TTSInterface } from '@/types/index';

const SPEECH_START_TIMEOUT = 4_000;
const MIN_SPEECH_STALL_TIMEOUT = 18_000;

/** Owns delayed work for a single dialogue run and ignores callbacks from older runs. */
export class DialoguePlayback {
  private revision = 0;
  private speechAvailable = true;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  public get current(): number {
    return this.revision;
  }

  public reset(): number {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.speechAvailable = true;
    return ++this.revision;
  }

  public playLine(text: string, tts: Pick<TTSInterface, 'getIsSupported' | 'speak' | 'stop'>, advance: () => void): void {
    const run = this.current;
    const readingTime = Math.max(1700, text.length * 66);
    if (!this.speechAvailable || !tts.getIsSupported()) {
      this.after(run, readingTime, advance);
      return;
    }

    const shownAt = performance.now();
    let waitingForSpeech = true;
    const isCurrentSpeech = () => waitingForSpeech && run === this.current;
    const fallback = () => {
      if (!isCurrentSpeech()) return;
      waitingForSpeech = false;
      this.speechAvailable = false;
      cancelTimer();
      tts.stop();
      this.after(run, Math.max(0, readingTime - (performance.now() - shownAt)), advance);
    };
    let cancelTimer = this.after(run, SPEECH_START_TIMEOUT, fallback);
    const onSpeechProgress = () => {
      if (!isCurrentSpeech()) return;
      cancelTimer();
      // Some engines omit word boundary events. Allow enough time for the entire line.
      cancelTimer = this.after(run, Math.max(MIN_SPEECH_STALL_TIMEOUT, readingTime * 3), fallback);
    };
    tts.speak(text, onSpeechProgress, () => {
      if (!isCurrentSpeech()) return;
      waitingForSpeech = false;
      cancelTimer();
      advance();
    }, fallback, onSpeechProgress);
  }

  public after(revision: number, delay: number, callback: () => void): () => void {
    if (revision !== this.revision) return () => {};
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (revision === this.revision) callback();
    }, delay);
    this.timers.add(timer);
    return () => {
      clearTimeout(timer);
      this.timers.delete(timer);
    };
  }
}
