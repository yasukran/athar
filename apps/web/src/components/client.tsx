"use client";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { addFarmImage } from "@/app/actions/farms";
import { addProductImage } from "@/app/actions/products";
import type { MapFarm } from "@/components/FarmMap";
import { useI18n } from "@/components/I18nProvider";
import { btn, Notice } from "@/components/ui";
import { browserDb } from "@/lib/supabase/client";

const FarmMap = dynamic(() => import("@/components/FarmMap"), {
  ssr: false,
  loading: () => <div className="h-[26rem] w-full animate-pulse border border-line bg-surface-2" />,
});

/** The map needs the browser, so it loads on the client only. */
export function FarmMapLazy(props: { farms: MapFarm[]; openLabel: string; tall?: boolean; focusId?: string | null; onPick?: (id: string) => void; className?: string }) {
  return <FarmMap {...props} />;
}

/** Asks for the visitor's location and re-runs the search sorted by distance. */
export function NearestButton() {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [denied, setDenied] = useState(false);
  return (
    <div className="grid gap-2">
      <button
        type="button"
        className={btn("outline", "sm")}
        onClick={() =>
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              const next = new URLSearchParams(params.toString());
              next.set("sort", "nearest");
              next.set("lat", pos.coords.latitude.toFixed(4));
              next.set("lng", pos.coords.longitude.toFixed(4));
              next.delete("page");
              router.push(`${pathname}?${next.toString()}`);
            },
            () => setDenied(true),
            { maximumAge: 600000, timeout: 10000 },
          )
        }
      >
        {t.market.useLocation}
      </button>
      {denied ? <p className="text-xs text-danger">{t.market.locationDenied}</p> : null}
    </div>
  );
}

const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

/**
 * Uploads a photo straight to Supabase Storage with the user's own session
 * (storage policies allow it only for members of the farm), then records it.
 * On phones the file picker offers the camera.
 */
export function ImageUploader({ farmId, productId }: { farmId: string; productId?: string }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onChange(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!ALLOWED.includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError(t.errors.upload_type);
      return;
    }
    const supabase = browserDb();
    if (!supabase) {
      setError(t.errors.not_configured);
      return;
    }
    setBusy(true);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${farmId}/${crypto.randomUUID()}.${ext}`;
    const bucket = productId ? "product-images" : "farm-images";
    const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type });
    if (uploadError) setError(t.errors.generic);
    else if (productId) await addProductImage(productId, farmId, path);
    else await addFarmImage(farmId, path);
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="grid gap-2">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <label className={`${btn("outline", "sm")} w-fit cursor-pointer`}>
        {busy ? t.farmer.f.uploading : t.farmer.f.upload}
        <input
          ref={input}
          type="file"
          accept={ALLOWED.join(",")}
          className="sr-only"
          disabled={busy}
          onChange={(e) => void onChange(e.target.files?.[0])}
        />
      </label>
    </div>
  );
}

/**
 * Optional photo that sits on top of a drawn illustration. If the file is not
 * there (for example public/images/categories/dates.jpg has not been added),
 * it removes itself and the illustration underneath stays visible.
 */
export function SlotPhoto({ src, className = "" }: { src: string; className?: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [ok, setOk] = useState(true);
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setOk(false);
  }, []);
  if (!ok) return null;
  // A plain <img> on purpose: next/image would log an error for every missing optional file.
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} src={src} alt="" loading="lazy" onError={() => setOk(false)} className={`absolute inset-0 h-full w-full object-cover ${className}`} />;
}
