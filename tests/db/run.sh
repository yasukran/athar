#!/usr/bin/env bash
# Runs the database tests against a throwaway PostgreSQL database.
#
#   DATABASE_URL=postgres://user:pass@localhost:5432/athar_test ./tests/db/run.sh
#
# The database must be empty and the user must be a superuser (roles are
# created). Do not point this at a real Supabase project.
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL to an empty test database}"
cd "$(dirname "$0")/../.."
P="psql $DATABASE_URL -v ON_ERROR_STOP=1 -q"

echo "== applying stub and migrations"
$P -f tests/db/00_supabase_stub.sql
for f in supabase/migrations/*_schema.sql supabase/migrations/*_security.sql supabase/migrations/*_functions.sql supabase/migrations/*_farm_team_roles.sql supabase/migrations/*_bulk_requests_volunteers.sql supabase/migrations/*_guest_orders_demo_payment.sql supabase/migrations/*_market_resources_assistant.sql supabase/migrations/*_pickup_slots_hours_price_reports.sql; do
  $P -f "$f"
done

echo "== workflow tests"
$P -f tests/db/01_workflow_test.sql

echo "== farm team tiers"
$P -f tests/db/02_team_roles_test.sql

echo "== bulk requests and volunteers"
$P -f tests/db/03_bulk_volunteer_test.sql
$P -f tests/db/04_guest_test.sql
$P -f tests/db/05_resources_market_test.sql
$P -f tests/db/06_pickup_slots_test.sql

echo "== concurrency test: 20 simultaneous reservations of 3 kg against 30 kg of stock"
$P <<'SQL'
update products set quantity_available = 30, status = 'active' where id = 'bbbbbbbb-0000-0000-0000-000000000001';
insert into auth.users (id, email, raw_user_meta_data)
select ('99999999-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'c' || g || '@test.local', '{"full_name":"Concurrent"}'
from generate_series(1, 20) g;
SQL
before=$(psql "$DATABASE_URL" -At -c "select count(*) from reservations")
for i in $(seq 1 20); do
  uid=$(printf '99999999-0000-0000-0000-%012d' "$i")
  psql "$DATABASE_URL" -q -c "
    set request.jwt.claim.sub = '$uid'; set role authenticated;
    select create_reservation('aaaaaaaa-0000-0000-0000-000000000001',
      '[{\"product_id\":\"bbbbbbbb-0000-0000-0000-000000000001\",\"quantity\":3}]', 'pickup', 'Concurrent', '+971501234567');" \
    >/dev/null 2>&1 &
done
wait
after=$(psql "$DATABASE_URL" -At -c "select count(*) from reservations")
stock=$(psql "$DATABASE_URL" -At -c "select quantity_available from products where id = 'bbbbbbbb-0000-0000-0000-000000000001'")
reserved=$(psql "$DATABASE_URL" -At -c "select coalesce(sum(i.quantity),0) from reservation_items i join reservations r on r.id = i.reservation_id where r.customer_id::text like '99999999-%'")
echo "   succeeded: $((after - before)) of 20, reserved: $reserved kg, stock left: $stock kg"
if [ "$((after - before))" != "10" ] || [ "$stock" != "0.00" ] || [ "$reserved" != "30.00" ]; then
  echo "CONCURRENCY TEST FAILED"; exit 1
fi
echo "CONCURRENCY TEST PASSED"
