"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { ask } from "@/app/actions/assistant";
import { useI18n } from "@/components/I18nProvider";
import { PriceResult } from "@/components/PriceResult";
import { btn } from "@/components/ui";
import { money, num } from "@/lib/format";
import type { Part } from "@/lib/assistant";

export type ChatMessage = { role: "user" | "assistant"; text?: string; parts?: Part[] };
type Recognition = { lang: string; interimResults: boolean; onresult: ((e: { results: { 0: { 0: { transcript: string } } } }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start: () => void };

export function AssistantChat({ conversationId, initial }: { conversationId: string | null; initial: ChatMessage[] }) {
  const { t, lang } = useI18n();
  const a = t.assistant;
  const [id, setId] = useState(conversationId);
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [input, setInput] = useState("");
  const [failed, setFailed] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceOff, setVoiceOff] = useState(false);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, pending]);

  function send(text: string) {
    const q = text.trim();
    if (q.length < 2 || pending) return;
    setFailed(false);
    setInput("");
    setMessages((m) => [...m, { role: "user", text: q }]);
    start(async () => {
      const res = await ask(id, q);
      if (!res.ok) return setFailed(true);
      setId(res.conversationId);
      setMessages((m) => [...m, { role: "assistant", parts: res.parts }]);
    });
  }
  function speak() {
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return setVoiceOff(true);
    const rec = new Ctor();
    rec.lang = lang === "ar" ? "ar-AE" : "en-AE";
    rec.interimResults = false;
    rec.onresult = (e) => setInput(e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  }

  const part = (p: Part, i: number) => {
    if (p.type === "text") return <p key={i} className="whitespace-pre-line">{p.text}</p>;
    if (p.type === "price") return <div key={i} className="rounded-[14px] border border-line bg-bg p-4"><PriceResult r={p.rec} t={t} lang={lang} /></div>;
    if (p.type === "links")
      return (
        <p key={i} className="flex flex-wrap gap-2">
          {p.links.map((l) => <Link key={l.href + l.label} href={l.href} className={btn("outline", "sm")}>{l.label}</Link>)}
        </p>
      );
    return (
      <div key={i} className="grid gap-3 rounded-[14px] border border-line bg-bg p-4">
        <h3 className="font-bold">{a.draft}</h3>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">{a.a.fieldProduct}</dt><dd className="font-semibold">{p.name}</dd>
          <dt className="text-muted">{a.a.fieldQty}</dt><dd className="font-semibold tabular-nums">{p.quantity === null ? "-" : `${num(lang, p.quantity)} ${t.units[p.unit]}`}</dd>
          <dt className="text-muted">{a.a.fieldPrice}</dt><dd className="font-semibold tabular-nums">{p.price === null ? "-" : `${money(lang, p.price)} ${t.common.aed} ${t.common.per} ${t.units[p.unit]}`}</dd>
          {p.rec?.position ? (
            <>
              <dt className="text-muted">{a.a.fieldCheck}</dt>
              <dd className={p.rec.position.where === "within" ? "text-primary" : "text-terra"}>{t.mi.where[p.rec.position.where]} ({money(lang, p.rec.min)} – {money(lang, p.rec.max)}{p.rec.demoData ? `, ${t.mi.classes.demo}` : ""})</dd>
            </>
          ) : null}
        </dl>
        <Link href={p.href} className={`${btn("primary")} w-fit`}>{a.draftOpen}</Link>
        <p className="text-xs text-muted">{a.draftNote}</p>
      </div>
    );
  };

  return (
    <div className="flex h-[70vh] min-h-[28rem] flex-col rounded-[20px] border border-line">
      <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5" aria-live="polite">
        {messages.length === 0 ? (
          <div className="grid gap-3">
            <p className="text-sm font-semibold text-muted">{a.suggestions}</p>
            <div className="flex flex-wrap gap-2">
              {[a.s1, a.s2, a.s3, a.s4, a.s5, a.s6].map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="rounded-full bg-surface-2 px-4 py-2 text-start text-sm font-semibold hover:bg-olive-soft">{s}</button>
              ))}
            </div>
          </div>
        ) : null}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end"><p className="max-w-[85%] rounded-[16px] rounded-ee-sm bg-primary px-4 py-2.5 text-primary-ink">{m.text}</p></div>
          ) : (
            <div key={i} className="grid max-w-[92%] gap-2.5 rounded-[16px] rounded-es-sm bg-surface px-4 py-3 text-[0.95rem]">{m.parts ? m.parts.map(part) : <p className="whitespace-pre-line">{m.text}</p>}</div>
          ),
        )}
        {pending ? <p className="text-sm text-muted">{a.thinking}</p> : null}
        {failed ? <p className="text-sm font-semibold text-danger">{a.error}</p> : null}
        <div ref={end} />
      </div>
      <form
        className="flex items-center gap-2 border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <button type="button" onClick={speak} aria-label={a.voice} title={voiceOff ? a.voiceUnsupported : a.voice} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border ${listening ? "border-terra bg-terra-soft text-terra" : "border-line hover:border-primary hover:text-primary"}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-6 9a6 6 0 0 0 12 0m-6 6v3" />
          </svg>
        </button>
        <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={1000} placeholder={listening ? a.listening : a.placeholder} aria-label={a.placeholder} className="field-input flex-1" />
        <button type="submit" disabled={pending || input.trim().length < 2} className={btn("primary")}>{a.send}</button>
      </form>
      {voiceOff ? <p className="px-4 pb-3 text-xs text-muted">{a.voiceUnsupported}</p> : null}
    </div>
  );
}
