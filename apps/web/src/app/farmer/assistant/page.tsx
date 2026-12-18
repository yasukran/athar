import type { Metadata } from "next";
import Link from "next/link";
import { AssistantChat, type ChatMessage } from "@/components/AssistantChat";
import { btn, Notice, PageHeader } from "@/components/ui";
import { aiWording, type Part } from "@/lib/assistant";
import { requireRole } from "@/lib/auth";
import { date } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Farm assistant" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  await requireRole("farmer", "/farmer/assistant");
  const { t, lang } = await getDict();
  const a = t.assistant;
  const supabase = (await db())!;
  const c = (await searchParams).c;
  const { data: conversations } = await supabase.from("assistant_conversations").select("id, title, created_at").order("created_at", { ascending: false }).limit(12);
  const open = (conversations ?? []).find((x) => x.id === c) ?? null;
  let initial: ChatMessage[] = [];
  if (open) {
    const { data } = await supabase.from("assistant_messages").select("role, content, data").eq("conversation_id", open.id).order("id").limit(200);
    initial = ((data ?? []) as { role: "user" | "assistant"; content: string; data: { parts?: Part[] } | null }[]).map((m) => ({ role: m.role, text: m.content, parts: m.data?.parts }));
  }
  return (
    <>
      <PageHeader title={a.title} lead={a.lead} actions={<Link href="/farmer/assistant" className={btn("outline")}>{a.newChat}</Link>} />
      <div className="mb-5"><Notice>{aiWording() ? a.modeAi : a.mode}</Notice></div>
      <div className="grid gap-6 lg:grid-cols-[1fr_16rem]">
        <AssistantChat key={open?.id ?? "new"} conversationId={open?.id ?? null} initial={initial} />
        <aside>
          <h2 className="mb-3 text-sm font-semibold text-muted">{a.history}</h2>
          <ul className="grid gap-1.5 text-sm">
            {(conversations ?? []).length === 0 ? <li className="text-muted">{a.empty}</li> : null}
            {(conversations ?? []).map((x) => (
              <li key={x.id}>
                <Link href={`/farmer/assistant?c=${x.id}`} className={`block rounded-[10px] px-3 py-2 hover:bg-surface ${open?.id === x.id ? "bg-surface font-semibold" : ""}`}>
                  <span className="line-clamp-1">{x.title || "…"}</span>
                  <span className="text-xs text-muted">{date(lang, x.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  );
}
