import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Info, RefreshCw, Send, ShieldAlert, Sparkles, Trash2, User } from 'lucide-react';
import {
  MEDICAL_CONDITIONS,
  MedicalConditionId,
  Station,
  evaluateForMedicalProfile,
  safeParseJson,
} from '../data/airQuality';

interface AiChatViewProps {
  stations: Station[];
  selectedStation: Station;
  medicalConditions: MedicalConditionId[];
}

interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const CHAT_HISTORY_STORAGE_KEY = 'ub_air_ai_chat_messages_v1';
const CHAT_DRAFT_STORAGE_KEY = 'ub_air_ai_chat_draft_v1';
const MAX_SAVED_MESSAGES = 40;

const SUGGESTED_QUESTIONS: Array<{ text: string; pillClass: string }> = [
  {
    text: 'Хүүхдээ өнөөдөр хаана тоглуулбал аюулгүй вэ?',
    pillClass:
      'bg-vivid-lime/12 border-vivid-lime/40 text-vivid-lime-text hover:bg-vivid-lime/20',
  },
  {
    text: 'Орой 19:00 цагт гадаа алхаж болох уу?',
    pillClass:
      'bg-glowing-amber/12 border-glowing-amber/40 text-glowing-amber-text hover:bg-glowing-amber/20',
  },
  {
    text: 'Миний өвчин ба өнөөдрийн бохирдолд юуг анхаарах вэ?',
    pillClass:
      'bg-neon-magenta/12 border-neon-magenta/40 text-neon-magenta-text hover:bg-neon-magenta/20',
  },
  {
    text: 'Миний эрүүл мэндийн горимд ямар дүүрэг хамгийн цэвэр вэ?',
    pillClass:
      'bg-electric-cyan/12 border-electric-cyan/40 text-electric-cyan-text hover:bg-electric-cyan/20',
  },
];

function createWelcomeMessage(station: Station, verdictLabel: string): ChatItem {
  return {
    id: 'welcome',
    role: 'assistant',
    text: `Сайн байна уу! Одоогоор ${station.name} орчимд AQI ${station.aqi} (${verdictLabel}) байна. Хүүхдээ хаана тоглуулах, таны эрүүл мэндийн нөхцөлд өнөөдөр юуг анхаарах эсвэл аль дүүрэг рүү явахаа надаас асуугаарай (Кирилл болон Angli galig-аар бичиж болно).`,
  };
}

export function AiChatView({
  stations,
  selectedStation,
  medicalConditions,
}: AiChatViewProps) {
  const assessment = evaluateForMedicalProfile(selectedStation, medicalConditions);
  const chatScrollRef = useRef<HTMLElement | null>(null);

  const [messages, setMessages] = useState<ChatItem[]>(() => {
    try {
      const saved = localStorage.getItem(CHAT_HISTORY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter(
            (m): m is ChatItem =>
              Boolean(m) &&
              typeof m.id === 'string' &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.text === 'string'
          );
          if (valid.length > 0) return valid.slice(-MAX_SAVED_MESSAGES);
        }
      }
    } catch {
      // ignore storage errors
    }
    return [createWelcomeMessage(selectedStation, assessment.verdictLabel)];
  });

  const [input, setInput] = useState<string>(() => {
    try {
      return localStorage.getItem(CHAT_DRAFT_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const [isLoading, setIsLoading] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<'checking' | 'ready' | 'unconfigured' | 'unavailable'>(
    'checking'
  );

  // Persist messages & draft to localStorage whenever they change
  useEffect(() => {
    try {
      const nonEmpty = messages.filter((m) => m.text.trim().length > 0);
      if (nonEmpty.length > 0) {
        localStorage.setItem(
          CHAT_HISTORY_STORAGE_KEY,
          JSON.stringify(nonEmpty.slice(-MAX_SAVED_MESSAGES))
        );
      }
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_DRAFT_STORAGE_KEY, input);
    } catch {
      // ignore storage errors
    }
  }, [input]);

  // Keep newest message/stream in view
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isLoading]);

  const checkAiAvailability = useCallback(async () => {
    setAiStatus('checking');
    try {
      const res = await fetch('/api/ai/status');
      const parsed = await safeParseJson<{ configured?: boolean }>(res);
      if (!parsed.ok || parsed.isHtmlFallback) {
        setAiStatus('unavailable');
        return;
      }
      setAiStatus(parsed.data?.configured ? 'ready' : 'unconfigured');
    } catch {
      setAiStatus('unavailable');
    }
  }, []);

  useEffect(() => {
    checkAiAvailability();
  }, [checkAiAvailability]);

  const conditionLabels = medicalConditions
    .filter((id) => id !== 'none')
    .map((id) => MEDICAL_CONDITIONS.find((m) => m.id === id)?.label ?? id);

  const handleClearChat = () => {
    const welcome = [createWelcomeMessage(selectedStation, assessment.verdictLabel)];
    setMessages(welcome);
    setNoticeMsg(null);
    try {
      localStorage.setItem(CHAT_HISTORY_STORAGE_KEY, JSON.stringify(welcome));
    } catch {
      // ignore
    }
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatItem = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextMessages = [...messages, userMsg];
    const assistantMsgId = `a_${Date.now() + 1}`;
    setMessages(nextMessages);
    setInput('');
    setIsLoading(true);
    setNoticeMsg(null);

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stream: true,
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
          selectedStation: {
            name: selectedStation.name,
            fullDistrict: selectedStation.fullDistrict,
            aqi: selectedStation.aqi,
            pm25: selectedStation.pm25,
            temp: selectedStation.temp,
            wind: selectedStation.wind,
            crowdLevel: selectedStation.crowdLevel,
            isPredicted: selectedStation.isPredicted,
          },
          medicalConditions: conditionLabels,
          stationsSummary: stations.map((s) => ({
            name: s.name,
            aqi: s.aqi,
            crowdLevel: s.crowdLevel,
            category: s.category,
          })),
        }),
      });

      const contentType = response.headers.get('content-type') || '';

      // Handle streamed plain-text response immediately chunk-by-chunk
      if (response.ok && contentType.includes('text/plain') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = '';
        let createdBubble = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunkText = decoder.decode(value, { stream: true });
          if (!chunkText) continue;
          accumulated += chunkText;
          if (!createdBubble) {
            createdBubble = true;
            setMessages((prev) => [
              ...prev,
              { id: assistantMsgId, role: 'assistant', text: accumulated },
            ]);
          } else {
            const snapshot = accumulated;
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantMsgId ? { ...m, text: snapshot } : m))
            );
          }
        }

        const finalFlush = decoder.decode();
        if (finalFlush) {
          accumulated += finalFlush;
          const snapshot = accumulated;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantMsgId ? { ...m, text: snapshot } : m))
          );
        }

        if (!accumulated.trim()) {
          setNoticeMsg('AI туслах хариу өгч чадсангүй. Дахин оролдоно уу.');
        }
        return;
      }

      // Fallback JSON / error handling
      const parsed = await safeParseJson<{
        reply?: string;
        error?: string;
        code?: string;
      }>(response);

      if (parsed.isHtmlFallback || !parsed.ok || !parsed.data) {
        setAiStatus('unavailable');
        setNoticeMsg(
          'AI сервер рүү холбогдож чадсангүй. Хэрэв та Share холбоосоор нээсэн бол үндсэн Preview дээр нээж, Settings > Secrets хэсэгт API түлхүүрээ шалгана уу.'
        );
        return;
      }

      const data = parsed.data;
      if (response.status === 503 || data.code === 'AI_UNCONFIGURED') {
        setAiStatus('unconfigured');
        return;
      }

      if (!response.ok || !data.reply) {
        setNoticeMsg(data.error || 'AI туслах хариу өгч чадсангүй.');
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          role: 'assistant',
          text: data.reply as string,
        },
      ]);
    } catch {
      setNoticeMsg('Сүлжээний холболтоо шалгаад дахин оролдоно уу.');
    } finally {
      setIsLoading(false);
    }
  };

  const hasUserMessages = messages.some((m) => m.role === 'user');
  const isWaitingForFirstToken =
    isLoading && messages[messages.length - 1]?.role === 'user';

  return (
    <div className="flex-1 w-full max-w-md md:max-w-[920px] mx-auto px-4 md:px-5 pt-5 pb-24 md:pb-8 flex flex-col gap-4">
      {/* Glowing Header Card */}
      <section className="bg-surface-container-low/95 border border-electric-cyan/45 neon-glow-cyan rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-electric-cyan/15 border border-electric-cyan/45 text-electric-cyan-text flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg md:text-xl font-bold text-on-surface">AI Агаарын Туслах</h1>
            <p className="text-xs text-on-surface-variant truncate">
              {selectedStation.name} (AQI {selectedStation.aqi}) ·{' '}
              {conditionLabels.length > 0 ? conditionLabels.join(', ') : 'Энгийн горим'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="px-2.5 py-1 rounded-lg bg-electric-cyan/15 border border-electric-cyan/40 text-xs font-bold text-electric-cyan-text tabular-nums"
            title="1 куб метр агаар дахь нарийн тоосонцрын жин (микрограмм)"
          >
            Нарийн тоос · {selectedStation.pm25} мкг/м³
          </span>
          {assessment.alertLevel !== 'low' && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-aqi-unhealthy/15 text-neon-magenta-text border border-hot-coral/45 text-xs font-bold">
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{assessment.actionHeadline}</span>
            </div>
          )}
          {hasUserMessages && (
            <button
              type="button"
              disabled={isLoading}
              onClick={handleClearChat}
              title="Чат цэвэрлэх"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container border border-outline-variant/65 text-xs font-semibold text-on-surface-variant hover:text-hot-coral-text hover:border-hot-coral/45 transition-colors cursor-pointer disabled:opacity-45"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Шинэ чат</span>
            </button>
          )}
        </div>
      </section>

      {/* Clear Activation Instructions when AI key is not set or server unavailable */}
      {(aiStatus === 'unconfigured' || aiStatus === 'unavailable') && (
        <section className="rounded-2xl p-4 bg-surface-container-low border border-outline-variant/65 flex items-start justify-between gap-3 text-xs text-on-surface">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-electric-cyan-text shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 leading-relaxed">
              <p className="font-bold">
                {aiStatus === 'unconfigured'
                  ? 'AI Туслахыг идэвхжүүлэхийн тулд:'
                  : 'AI сервер түр холбогдоогүй байна'}
              </p>
              <p className="text-on-surface-variant">
                1. Дэлгэцийн баруун дээд хэсгээс <strong>Settings → Secrets</strong> рүү орно уу.
                <br />
                2. Gemini API түлхүүрээ нэмээд хадгалсны дараа <strong>Дахин шалгах</strong> товчийг
                дарна уу.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={checkAiAvailability}
            className="shrink-0 px-3 py-1.5 rounded-xl bg-surface-container border border-electric-cyan/40 text-xs font-bold text-electric-cyan-text hover:bg-electric-cyan/15 flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Дахин шалгах</span>
          </button>
        </section>
      )}

      {/* Multi-Colored Neon Quick Prompt Buttons */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {SUGGESTED_QUESTIONS.map((item) => (
          <button
            key={item.text}
            type="button"
            disabled={isLoading}
            onClick={() => sendMessage(item.text)}
            className={`shrink-0 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${item.pillClass}`}
          >
            {item.text}
          </button>
        ))}
      </div>

      {/* Chat Messages Window */}
      <section
        ref={chatScrollRef}
        className="flex-1 min-h-[320px] max-h-[52dvh] md:max-h-[480px] overflow-y-auto bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-4 flex flex-col gap-3.5"
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}
            >
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                  isUser
                    ? 'bg-electric-cyan text-[#0f172a] border-electric-cyan'
                    : 'bg-electric-cyan/15 text-electric-cyan-text border-electric-cyan/40'
                }`}
              >
                {isUser ? (
                  <User className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Bot className="w-4 h-4" aria-hidden="true" />
                )}
              </div>
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  isUser
                    ? 'bg-gradient-to-r from-electric-cyan to-primary-fixed-dim text-[#0f172a] font-medium'
                    : 'bg-surface-container text-on-surface border border-outline-variant/55'
                }`}
              >
                {msg.text}
              </div>
            </div>
          );
        })}

        {isWaitingForFirstToken && (
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-electric-cyan/15 border border-electric-cyan/40 text-electric-cyan-text flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="rounded-2xl px-4 py-3 text-sm bg-surface-container text-on-surface-variant border border-outline-variant/55">
              Хариулт бэлдэж байна...
            </div>
          </div>
        )}
      </section>

      {noticeMsg && (
        <div className="rounded-xl px-4 py-2.5 bg-surface-container-low border border-outline-variant text-xs text-on-surface-variant flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-electric-cyan-text" aria-hidden="true" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* Glowing Cyan Message Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex items-center gap-2 bg-surface-container-low border border-outline-variant/75 focus-within:border-electric-cyan focus-within:neon-glow-cyan rounded-2xl p-2 transition-all"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Агаарын бохирдол, хүүхэд салхилуулах газар, өвчин эмгэгтээ тохирсон зөвлөгөө асуу..."
          className="flex-1 px-3 py-2 bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          aria-label="Илгээх"
          className="px-4 py-2.5 rounded-xl bg-electric-cyan text-[#0f172a] text-sm font-bold hover:opacity-90 disabled:opacity-45 transition-opacity flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Илгээх</span>
        </button>
      </form>
    </div>
  );
}
