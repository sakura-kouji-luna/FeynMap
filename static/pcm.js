// Each worklet lives only for one microphone session.
class LessonPCM extends AudioWorkletProcessor {
  process(inputs) {
    const samples = inputs[0]?.[0];
    if (samples) this.port.postMessage(samples);
    return true;
  }
}
registerProcessor("lesson-pcm", LessonPCM);
