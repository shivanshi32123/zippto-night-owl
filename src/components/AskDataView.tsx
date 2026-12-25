import React, { useState } from 'react';
import { Loader2, Send } from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTIONS = [
  'Why do night orders lose money even though unit economics before store rent are positive?',
  'Which city should we consolidate first and how much fixed cost would that save over 8 weeks?',
  'Explain why the free-delivery experiment result is misleading if you only look at the 8-week average.',
  'How many orders flipped across the midnight boundary when converting UTC to IST?',
];

export const AskDataView: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendQuestion = async (text: string) => {
    const q = text.trim();
    if (!q || loading) return;

    setError(null);
    setInput('');
    const nextHistory = [...messages, { role: 'user' as const, text: q }];
    setMessages(nextHistory);
    setLoading(true);

    try {
      const resp = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, history: messages }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json?.error || `Request failed (${resp.status})`);
      }
      setMessages([...nextHistory, { role: 'assistant', text: json.answer }]);
    } catch (err: any) {
      setError(err?.message || 'Unable to answer right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">Bonus feature · Grounded in cleaned analytics JSON</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Ask the Data
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Query the verified Zippto Night Owl metrics in plain English (or Hinglish). Every answer is grounded strictly in the cleaned dataset summary.
        </p>
      </div>

      {/* Starter prompts */}
      {messages.length === 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => sendQuestion(s)}
              className="text-left p-4 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 hover:border-slate-400 hover:text-slate-900 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Conversation */}
      {messages.length > 0 && (
        <div className="space-y-4">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`rounded-lg p-4 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-slate-900 text-white ml-8 sm:ml-20'
                  : 'bg-white border border-slate-200 text-slate-800 mr-4 sm:mr-12'
              }`}
            >
              <p className={`text-xs font-medium mb-1 ${m.role === 'user' ? 'text-slate-300' : 'text-slate-500'}`}>
                {m.role === 'user' ? 'You' : 'Data Analyst'}
              </p>
              {m.text}
            </div>
          ))}
          {loading && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 mr-12 inline-flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              Analyzing verified figures…
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="bg-orange-50 border border-orange-200 rounded-lg px-4 py-3 text-xs text-orange-800">
          {error}
        </div>
      )}

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion(input);
        }}
        className="flex gap-2 bg-white border border-slate-200 rounded-lg p-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about unit economics, cities, A/B novelty decay, or data cleaning…"
          className="flex-1 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          Ask
        </button>
      </form>
    </div>
  );
};
