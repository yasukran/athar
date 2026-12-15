import type { Metadata } from "next";
import Link from "next/link";
import { btn } from "@/components/ui";

export const metadata: Metadata = { title: "Demo video" };

/** The two-minute walkthrough, playable in the browser. */
export default function DemoPage() {
  return (
    <div className="mx-auto grid max-w-5xl gap-5">
      <h1 className="text-4xl">Athar in two minutes</h1>
      <p className="max-w-prose text-muted">
        A guest order, the farm owner&apos;s portal and the government dashboard, then how the site runs on Vercel and Supabase. All data shown is demo data.
      </p>
      <video src="/athar-demo.mp4" controls playsInline preload="metadata" className="aspect-video w-full rounded-[20px] border border-line bg-black" />
      <p>
        <Link href="/" className={btn("primary")}>Open the live site</Link>
      </p>
    </div>
  );
}
