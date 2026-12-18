"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { answer, reword, type Part } from "@/lib/assistant";
import { getSession } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";

export type AskResult = { ok: true; conversationId: string; parts: Part[] } | { ok: false };

/** One question to the assistant. Saves both sides of the exchange in the person's own history. */
export async function ask(conversationId: string | null, message: string): Promise<AskResult> {
  const session = await getSession();
  const supabase = await db();
  const text = message.trim().slice(0, 1000);
  if (!session || session.profile.role !== "farmer" || !supabase || text.length < 2) return { ok: false };
  const { t, lang } = await getDict();
  let id = z.string().uuid().safeParse(conversationId).success ? conversationId! : null;
  if (!id) {
    const { data, error } = await supabase.from("assistant_conversations").insert({ title: text.slice(0, 80) }).select("id").single();
    if (error) return { ok: false };
    id = data.id as string;
  }
  const { error: userError } = await supabase.from("assistant_messages").insert({ conversation_id: id, role: "user", content: text });
  if (userError) return { ok: false };
  let parts: Part[];
  try {
    parts = (await answer(text, t, lang)).parts;
    // With a model configured, the plain sentences are reworded; cards, figures and links are kept as they are.
    const lines = parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text);
    const nicer = await reword(text, lines, lang);
    if (nicer) parts = [...nicer.map((n) => ({ type: "text" as const, text: n })), ...parts.filter((p) => p.type !== "text")];
  } catch {
    return { ok: false };
  }
  const plain = parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join("\n");
  await supabase.from("assistant_messages").insert({ conversation_id: id, role: "assistant", content: plain.slice(0, 6000) || "-", data: { parts } });
  revalidatePath("/farmer/assistant");
  return { ok: true, conversationId: id, parts };
}
