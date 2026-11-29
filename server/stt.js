// Optional: Sarvam AI speech-to-text for uploaded voice notes, when SARVAM_API_KEY is set.
// Without a key, the app still works with live browser speech recognition and the sample orders.
const RAW_KEY = process.env.SARVAM_API_KEY || '';
const KEY = RAW_KEY.startsWith('your-') ? '' : RAW_KEY; // ignore the .env.example placeholder
const MODEL = process.env.SARVAM_STT_MODEL || 'saarika:v2.5';
const URL = process.env.SARVAM_STT_URL || 'https://api.sarvam.ai/speech-to-text';

const enabled = () => Boolean(KEY);

async function transcribe(buffer, mimeType, filename) {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType || 'audio/wav' }), filename || 'voice-note.wav');
  form.append('model', MODEL);
  form.append('language_code', process.env.SARVAM_LANGUAGE || 'unknown');
  const res = await fetch(URL, {
    method: 'POST',
    headers: { 'api-subscription-key': KEY },
    body: form,
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`Sarvam HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return { transcript: data.transcript || '', language: data.language_code || null };
}

module.exports = { enabled, transcribe, MODEL };
