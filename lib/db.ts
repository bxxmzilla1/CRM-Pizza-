import "server-only";
import postgres from "postgres";

type Sql = ReturnType<typeof postgres>;

const SCHEMA = [
  `create table if not exists leads (
    id integer generated always as identity primary key,
    name text not null,
    phone text not null unique,
    submissions integer not null default 1,
    sms_consent boolean not null default false,
    opted_out boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `create index if not exists leads_updated_at_idx on leads (updated_at desc)`,
  `create table if not exists sms_messages (
    id integer generated always as identity primary key,
    lead_id integer references leads(id) on delete cascade,
    to_phone text not null,
    body text not null,
    kind text not null check (kind in ('auto', 'manual', 'test')),
    status text not null,
    twilio_sid text unique,
    error text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `create index if not exists sms_messages_lead_idx on sms_messages (lead_id, created_at desc)`,
  `create table if not exists settings (
    key text primary key,
    value text not null
  )`,
  `create table if not exists coupons (
    id integer generated always as identity primary key,
    code text not null unique,
    lead_id integer references leads(id) on delete cascade,
    name text not null,
    offer text not null,
    terms text not null default '',
    expires_at timestamptz,
    redeemed_at timestamptz,
    created_at timestamptz not null default now()
  )`,
  `create index if not exists coupons_lead_idx on coupons (lead_id, created_at desc)`,
  `create index if not exists coupons_created_idx on coupons (created_at desc)`,
  `create table if not exists assets (
    name text primary key,
    content_type text not null,
    data bytea not null,
    updated_at timestamptz not null default now()
  )`,
  `create table if not exists undo_requests (
    id integer generated always as identity primary key,
    coupon_id integer not null references coupons(id) on delete cascade,
    reason text not null default '',
    status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
    requested_at timestamptz not null default now(),
    decided_at timestamptz
  )`,
  `create unique index if not exists undo_requests_one_pending_idx on undo_requests (coupon_id) where status = 'pending'`,
  `create index if not exists undo_requests_requested_idx on undo_requests (requested_at desc)`,
  // Blocks Supabase's public Data API from reading these tables; the app connects as the owner.
  `alter table leads enable row level security`,
  `alter table sms_messages enable row level security`,
  `alter table settings enable row level security`,
  `alter table coupons enable row level security`,
  `alter table assets enable row level security`,
  `alter table undo_requests enable row level security`,
];

const globalForDb = globalThis as unknown as {
  __sql?: Sql;
  __schemaReady?: Promise<void>;
};

export function databaseConfigured() {
  return Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
}

// postgres.js forwards unknown URL params (e.g. Supabase's `supa=base-pooler.x`) to the server, which rejects them.
const URL_PARAMS_TO_KEEP = new Set(["sslmode", "application_name", "connect_timeout"]);

function connectionUrl() {
  const raw = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!raw) throw new Error("DATABASE_URL is not set");
  const url = new URL(raw);
  for (const key of [...url.searchParams.keys()]) {
    if (!URL_PARAMS_TO_KEEP.has(key)) url.searchParams.delete(key);
  }
  if (!url.searchParams.has("sslmode") && /supabase\.(co|com)$/.test(url.hostname)) {
    url.searchParams.set("sslmode", "require");
  }
  return url.toString();
}

function getSql(): Sql {
  if (!globalForDb.__sql) {
    globalForDb.__sql = postgres(connectionUrl(), {
      prepare: false,
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  }
  return globalForDb.__sql;
}

async function migrate(sql: Sql) {
  // The app may connect as a least-privilege role that can't run DDL, so skip it when the schema already exists.
  const [{ ready }] = await sql<{ ready: boolean }[]>`
    select to_regclass('public.leads') is not null
       and to_regclass('public.sms_messages') is not null
       and to_regclass('public.settings') is not null
       and to_regclass('public.coupons') is not null
       and to_regclass('public.assets') is not null
       and to_regclass('public.undo_requests') is not null as ready
  `;
  if (ready) return;

  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(724153001)`;
    for (const statement of SCHEMA) await tx.unsafe(statement);
  });
}

/** Returns a SQL client, creating the tables on first use. */
export async function db(): Promise<Sql> {
  const sql = getSql();
  globalForDb.__schemaReady ??= migrate(sql).catch((err) => {
    globalForDb.__schemaReady = undefined;
    throw err;
  });
  await globalForDb.__schemaReady;
  return sql;
}
