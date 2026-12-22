// Semua pengaturan dibaca dari Environment Variables (lokal: .env.local, Vercel: Project Settings → Environment Variables).
const env = process.env;
const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export function getConfig() {
  const llmCatalog = {
    groq: env.GROQ_API_KEY && {
      name: 'groq',
      baseURL: 'https://api.groq.com/openai/v1',
      apiKey: env.GROQ_API_KEY,
      model: env.GROQ_LLM_MODEL || 'openai/gpt-oss-120b',
      vision: false,
    },
    gemini: env.GEMINI_API_KEY && {
      name: 'gemini',
      baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL || 'gemini-flash-latest',
      vision: true,
    },
  };
  const order = (env.LLM_ORDER || 'groq,gemini').split(',').map((s) => s.trim());

  return {
    deviceKey: env.DEVICE_KEY || '',
    publicBaseUrl: (env.PUBLIC_BASE_URL || '').replace(/\/$/, ''),

    llm: {
      providers: order.map((n) => llmCatalog[n]).filter(Boolean),
      timeoutMs: num(env.LLM_TIMEOUT_MS, 40000),
    },

    stt: {
      apiKey: env.GROQ_API_KEY,
      baseURL: 'https://api.groq.com/openai/v1',
      model: env.STT_MODEL || 'whisper-large-v3-turbo',
      language: env.STT_LANGUAGE || 'id',
      timeoutMs: num(env.STT_TIMEOUT_MS, 40000),
    },

    tts: {
      order: (env.TTS_ORDER || 'fish,edge').split(',').map((s) => s.trim()),
      fish: {
        apiKey: env.FISH_API_KEY || '',
        voiceId: env.FISH_VOICE_ID || '', // suara Wanca (karakter "Ratih" di Fish Audio)
        model: env.FISH_MODEL || 's2.1-pro-free',
      },
      edgeVoice: env.EDGE_TTS_VOICE || 'id-ID-GadisNeural',
      timeoutMs: num(env.TTS_TIMEOUT_MS, 30000),
    },

    interview: {
      targetMinutes: num(env.INTERVIEW_MINUTES, 10), // lama wawancara yang diinginkan (menit)
      closingBufferSec: num(env.CLOSING_BUFFER_SEC, 90), // sisa waktu ≤ ini → pertanyaan berikutnya adalah penutup
      hardMaxQuestions: num(env.HARD_MAX_QUESTIONS, 30), // batas pengaman saja, bukan target (env MAX_QUESTIONS lama sengaja diabaikan)
      maxNoAnswer: num(env.MAX_NO_ANSWER, 3), // diam berturut-turut pada satu pertanyaan sebelum sesi dicukupkan
      sessionTtlSec: 60 * 60 * 3,
      resultTtlSec: 60 * 60 * 24 * 90, // hasil disimpan 90 hari
    },
  };
}
