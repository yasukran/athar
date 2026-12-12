// Seeds a development Supabase project with clearly labelled demonstration data.
//
//   SUPABASE_URL=...  SUPABASE_SERVICE_ROLE_KEY=...  SEED_PASSWORD=...  npm run seed
//   npm run seed -- --reset     (removes the demo data and demo users, then stops)
//
// Uses the service-role key, which bypasses Row Level Security. Run it from
// your own machine only. Never put that key in the web or mobile app, in
// Vercel "NEXT_PUBLIC_" variables, or in git.
//
// Everything created here is flagged is_demo = true and shown with a "Demo"
// badge in the apps. The farms are fictional; none is a real, verified farm.

import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.SEED_PASSWORD;
const reset = process.argv.includes("--reset");
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
if (!reset && (!password || password.length < 10)) {
  console.error("Set SEED_PASSWORD (at least 10 characters) for the demo accounts.");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const DOMAIN = "demo.athar.invalid"; // reserved TLD: these addresses can never receive mail
const must = async (promise, what) => {
  const { data, error } = await promise;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

async function removeDemo() {
  const farms = await must(db.from("farms").select("id").eq("is_demo", true), "list demo farms");
  const ids = farms.map((f) => f.id);
  if (ids.length) {
    await must(db.from("reservations").delete().in("farm_id", ids), "delete demo reservations");
    await must(db.from("farms").delete().in("id", ids), "delete demo farms");
  }
  let page = 1;
  for (;;) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`list users: ${error.message}`);
    for (const u of data.users) {
      if (u.email?.endsWith(`@${DOMAIN}`)) {
        await db.from("audit_logs").delete().eq("actor_id", u.id);
        const { error: e } = await db.auth.admin.deleteUser(u.id);
        if (e) throw new Error(`delete ${u.email}: ${e.message}`);
      }
    }
    if (data.users.length < 200) break;
    page += 1;
  }
}

async function user(name, role, fullName) {
  const data = await must(
    db.auth.admin.createUser({
      email: `${name}@${DOMAIN}`,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, role: role === "farmer" ? "farmer" : "customer" },
    }),
    `create ${name}`,
  );
  return data.user.id;
}

const DEMO_NOTE_EN = "Demonstration data. This is a fictional farm used to show how Athar works.";
const DEMO_NOTE_AR = "بيانات تجريبية. هذه مزرعة افتراضية لتوضيح طريقة عمل أثر.";

async function main() {
  console.log("Removing existing demo data…");
  await removeDemo();
  if (reset) return console.log("Demo data removed.");

  console.log("Creating demo accounts…");
  const farmerA = await user("farmer.liwa", "farmer", "Demo Farmer (Liwa)");
  const farmerB = await user("farmer.zayed", "farmer", "Demo Farmer (Madinat Zayed)");
  const farmerC = await user("farmer.ghayathi", "farmer", "Demo Farmer (Ghayathi)");
  const customer = await user("customer", "customer", "Demo Customer");
  const official = await user("official", "customer", "Demo Official");
  await must(db.from("profiles").update({ role: "gov_admin" }).eq("id", official), "promote official");
  await must(
    db.from("gov_permissions").insert({ user_id: official, can_review_farms: true, can_suspend: true, can_export: true }),
    "grant permissions",
  );

  const regions = await must(db.from("regions").select("id, name_en"), "regions");
  const region = (name) => regions.find((r) => r.name_en === name)?.id ?? null;

  console.log("Creating demo farms…");
  const farmRows = [
    { owner_id: farmerA, name_en: "Demo Farm: Liwa Date Grove", name_ar: "مزرعة تجريبية: بستان نخيل ليوا", owner_name: "Demo Farmer (Liwa)", phone: "+971500000001", region_id: region("Liwa"), latitude: 23.132, longitude: 53.771, farm_type: "date_palm", size_hectares: 12, crops: ["Khalas", "Dabbas", "Fardh"], practices: ["Drip irrigation"], offers_pickup: true, offers_delivery: false, status: "verified" },
    { owner_id: farmerA, name_en: "Demo Farm: Mezairaa Family Farm", name_ar: "مزرعة تجريبية: مزرعة مزيرعة العائلية", owner_name: "Demo Farmer (Liwa)", phone: "+971500000001", region_id: region("Liwa"), latitude: 23.145, longitude: 53.705, farm_type: "mixed", size_hectares: 6, crops: ["Dates", "Tomatoes", "Lemons"], practices: ["Mixed cropping"], offers_pickup: true, offers_delivery: true, status: "verified" },
    { owner_id: farmerB, name_en: "Demo Farm: Madinat Zayed Greenhouses", name_ar: "مزرعة تجريبية: بيوت مدينة زايد المحمية", owner_name: "Demo Farmer (Madinat Zayed)", phone: "+971500000002", region_id: region("Madinat Zayed"), latitude: 23.684, longitude: 53.705, farm_type: "greenhouse", size_hectares: 3.5, crops: ["Cucumbers", "Sweet peppers", "Aubergines"], practices: ["Cooled greenhouses", "Integrated pest management"], offers_pickup: true, offers_delivery: true, status: "verified" },
    { owner_id: farmerC, name_en: "Demo Farm: Ghayathi Vegetable Farm", name_ar: "مزرعة تجريبية: مزرعة غياثي للخضروات", owner_name: "Demo Farmer (Ghayathi)", phone: "+971500000003", region_id: region("Ghayathi"), latitude: 23.835, longitude: 52.805, farm_type: "open_field", size_hectares: 8, crops: ["Onions", "Watermelon", "Okra"], practices: ["Open-field cultivation"], offers_pickup: true, offers_delivery: false, status: "verified" },
    { owner_id: farmerC, name_en: "Demo Farm: Al Mirfa Herb Garden", name_ar: "مزرعة تجريبية: حديقة المرفأ للأعشاب", owner_name: "Demo Farmer (Ghayathi)", phone: "+971500000003", region_id: region("Al Mirfa"), latitude: 24.09, longitude: 53.49, farm_type: "hydroponic", size_hectares: 1, crops: ["Mint", "Basil", "Lettuce"], practices: ["Hydroponics"], offers_pickup: true, offers_delivery: true, status: "pending" },
  ].map((f) => ({ ...f, emirate: "AUH", description_en: DEMO_NOTE_EN, description_ar: DEMO_NOTE_AR, is_demo: true }));
  const farms = await must(db.from("farms").insert(farmRows).select("id, name_en"), "insert farms");
  const farm = (part) => farms.find((f) => f.name_en.includes(part)).id;
  await must(
    db.from("farm_verification_requests").insert({ farm_id: farm("Al Mirfa"), submitted_by: farmerC, licence_number: "DEMO-0005", farmer_note: "Demonstration request awaiting review." }),
    "pending request",
  );

  console.log("Creating demo products…");
  const P = (farmPart, category, en, ar, unit, price, qty, season) => ({
    farm_id: farm(farmPart), category_id: category, name_en: en, name_ar: ar, unit, price_aed: price, quantity_available: qty,
    is_seasonal: !!season, season_start_month: season?.[0] ?? null, season_end_month: season?.[1] ?? null,
    status: qty > 0 ? "active" : "sold_out", is_demo: true, description_en: DEMO_NOTE_EN, description_ar: DEMO_NOTE_AR,
  });
  const products = await must(
    db.from("products").insert([
      P("Liwa Date Grove", "dates", "Khalas dates", "تمر خلاص", "kg", 28, 420, [7, 10]),
      P("Liwa Date Grove", "dates", "Dabbas dates", "تمر دباس", "kg", 20, 900, [8, 11]),
      P("Liwa Date Grove", "dates", "Fardh dates", "تمر فرض", "kg", 22, 0, [8, 11]),
      P("Mezairaa", "vegetables", "Tomatoes", "طماطم", "kg", 5, 180, [11, 4]),
      P("Mezairaa", "fruit", "Lemons", "ليمون", "kg", 8, 120),
      P("Mezairaa", "eggs", "Farm eggs (tray of 30)", "بيض المزرعة (طبق 30)", "box", 24, 40),
      P("Madinat Zayed", "vegetables", "Cucumbers", "خيار", "kg", 4.5, 260),
      P("Madinat Zayed", "vegetables", "Sweet peppers", "فلفل حلو", "kg", 9, 120),
      P("Madinat Zayed", "vegetables", "Aubergines", "باذنجان", "kg", 5, 310),
      P("Ghayathi", "vegetables", "Onions", "بصل", "kg", 3, 600, [12, 5]),
      P("Ghayathi", "fruit", "Watermelon", "بطيخ", "kg", 3.5, 800, [4, 8]),
      P("Ghayathi", "vegetables", "Okra", "بامية", "kg", 12, 90, [5, 10]),
    ]).select("id, name_en, farm_id, unit, price_aed, name_ar"),
    "insert products",
  );
  const product = (name) => products.find((p) => p.name_en === name);

  console.log("Creating demo surplus and reservations…");
  const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString();
  const S = (name, qty, price, days) => ({ product_id: product(name).id, farm_id: product(name).farm_id, quantity_declared: qty, quantity_remaining: qty, price_aed: price, available_until: inDays(days), note: "Demonstration surplus listing." });
  const surplus = await must(
    db.from("surplus_listings").insert([S("Dabbas dates", 300, 12, 10), S("Aubergines", 150, 3, 4), S("Watermelon", 400, 2, 6)]).select("id, product_id"),
    "insert surplus",
  );
  const surplusFor = (name) => surplus.find((s) => s.product_id === product(name).id).id;

  const order = async (ref, status, name, qty, viaSurplus, price) => {
    const p = product(name);
    const res = await must(
      db.from("reservations").insert({ reference: ref, customer_id: customer, farm_id: p.farm_id, status, fulfilment: "pickup", customer_name: "Demo Customer", customer_phone: "+971500000009", total_aed: qty * price }).select("id").single(),
      `reservation ${ref}`,
    );
    await must(
      db.from("reservation_items").insert({ reservation_id: res.id, product_id: p.id, surplus_listing_id: viaSurplus ? surplusFor(name) : null, product_name_en: p.name_en, product_name_ar: p.name_ar, unit: p.unit, quantity: qty, unit_price_aed: price }),
      `items ${ref}`,
    );
    await must(db.from("order_status_history").insert({ reservation_id: res.id, status, changed_by: customer }), `history ${ref}`);
    // Keep stock consistent with the seeded reservations.
    if (viaSurplus) {
      const s = await must(db.from("surplus_listings").select("quantity_remaining").eq("id", surplusFor(name)).single(), "surplus stock");
      await must(db.from("surplus_listings").update({ quantity_remaining: Number(s.quantity_remaining) - qty }).eq("id", surplusFor(name)), "surplus stock");
    } else {
      const cur = await must(db.from("products").select("quantity_available").eq("id", p.id).single(), "stock");
      await must(db.from("products").update({ quantity_available: Number(cur.quantity_available) - qty }).eq("id", p.id), "stock");
    }
  };
  await order("ATH-DEMO-0001", "pending", "Khalas dates", 5, false, 28);
  await order("ATH-DEMO-0002", "ready", "Cucumbers", 10, false, 4.5);
  await order("ATH-DEMO-0003", "completed", "Dabbas dates", 40, true, 12);
  await must(db.from("saved_farms").insert({ user_id: customer, farm_id: farm("Liwa Date Grove") }), "saved farm");

  console.log(`\nDone. Demo accounts (password: the SEED_PASSWORD you supplied):
  farmer.liwa@${DOMAIN}       farmer
  farmer.zayed@${DOMAIN}      farmer
  farmer.ghayathi@${DOMAIN}   farmer (one farm awaiting review)
  customer@${DOMAIN}          customer
  official@${DOMAIN}          government administrator`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
