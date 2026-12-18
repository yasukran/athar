"use client";
import { useRef, useState } from "react";
import { setResourceImage } from "@/app/actions/resources";
import { useI18n } from "@/components/I18nProvider";
import { btn, Notice } from "@/components/ui";
import { browserDb } from "@/lib/supabase/client";

const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

/** Uploads one photo for a resource into the farm's image folder, then records its path. */
export function ResourceImageUploader({ farmId, resourceId }: { farmId: string; resourceId: string }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function onChange(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!ALLOWED.includes(file.type) || file.size > 5 * 1024 * 1024) return setError(t.errors.upload_type);
    const supabase = browserDb();
    if (!supabase) return setError(t.errors.not_configured);
    setBusy(true);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${farmId}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("farm-images").upload(path, file, { contentType: file.type });
    if (uploadError) setError(t.errors.generic);
    else await setResourceImage(resourceId, path);
    setBusy(false);
    if (input.current) input.current.value = "";
  }
  return (
    <div className="grid gap-2">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <label className={`${btn("outline", "sm")} w-fit cursor-pointer`}>
        {busy ? t.farmer.f.uploading : `${t.resources.image}: ${t.farmer.f.upload}`}
        <input ref={input} type="file" accept={ALLOWED.join(",")} className="sr-only" disabled={busy} onChange={(e) => void onChange(e.target.files?.[0])} />
      </label>
    </div>
  );
}
