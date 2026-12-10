


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE OR REPLACE FUNCTION "public"."health_check"() RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select true;
$$;


ALTER FUNCTION "public"."health_check"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."health_check"() IS 'Returns true when the API and database are reachable.';



CREATE OR REPLACE FUNCTION "public"."is_family_admin"("p_family_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists (
    select 1
    from public.family_members m
    where m.family_id = p_family_id
      and m.user_id = (select auth.uid())
      and m.is_active
      and m.role = 'admin'
  );
$$;


ALTER FUNCTION "public"."is_family_admin"("p_family_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."is_family_admin"("p_family_id" "uuid") IS 'True when the current user is the active admin of the family.';



CREATE OR REPLACE FUNCTION "public"."is_family_member"("p_family_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists (
    select 1
    from public.family_members m
    where m.family_id = p_family_id
      and m.user_id = (select auth.uid())
      and m.is_active
  );
$$;


ALTER FUNCTION "public"."is_family_member"("p_family_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."is_family_member"("p_family_id" "uuid") IS 'True when the current user is an active member of the family.';



CREATE OR REPLACE FUNCTION "public"."set_audit_columns"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;


ALTER FUNCTION "public"."set_audit_columns"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."set_audit_columns"() IS 'Trigger: fills created_at/created_by on insert and updated_at/updated_by on every write.';



CREATE OR REPLACE FUNCTION "public"."set_deleted_by"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if new.deleted_at is null then
    new.deleted_by := null;
  elsif tg_op = 'INSERT' or old.deleted_at is null then
    new.deleted_by := coalesce(auth.uid(), new.deleted_by);
  else
    new.deleted_by := old.deleted_by;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."set_deleted_by"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."set_deleted_by"() IS 'Trigger: fills deleted_by when deleted_at is set, clears it on restore.';


SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."expense_categories" (
    "key" "text" NOT NULL,
    "sort_order" smallint DEFAULT 0 NOT NULL,
    CONSTRAINT "expense_categories_key_format" CHECK (("key" ~ '^[a-z][a-z0-9_]*$'::"text"))
);


ALTER TABLE "public"."expense_categories" OWNER TO "postgres";


COMMENT ON TABLE "public"."expense_categories" IS 'Expense category keys. Labels live in the locale files.';



CREATE TABLE IF NOT EXISTS "public"."expenses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "family_id" "uuid" NOT NULL,
    "vehicle_id" "uuid" NOT NULL,
    "category_key" "text" NOT NULL,
    "expense_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "amount_kop" bigint NOT NULL,
    "currency" character(3) DEFAULT 'UAH'::"bpchar" NOT NULL,
    "odometer_km" integer,
    "fuel_type" "text",
    "liters" numeric(7,2),
    "price_per_liter_kop" bigint,
    "is_full_tank" boolean,
    "description" "text",
    "driver_member_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "deleted_at" timestamp with time zone,
    "deleted_by" "uuid",
    CONSTRAINT "expenses_amount_kop_positive" CHECK (("amount_kop" > 0)),
    CONSTRAINT "expenses_currency_supported" CHECK (("currency" = 'UAH'::"bpchar")),
    CONSTRAINT "expenses_description_length" CHECK (("char_length"("description") <= 500)),
    CONSTRAINT "expenses_fuel_fields" CHECK (
CASE
    WHEN ("category_key" = 'fuel'::"text") THEN ("fuel_type" IS NOT NULL)
    ELSE (("fuel_type" IS NULL) AND ("liters" IS NULL) AND ("price_per_liter_kop" IS NULL) AND ("is_full_tank" IS NULL))
END),
    CONSTRAINT "expenses_liters_positive" CHECK (("liters" > (0)::numeric)),
    CONSTRAINT "expenses_odometer_km_non_negative" CHECK (("odometer_km" >= 0)),
    CONSTRAINT "expenses_price_per_liter_kop_positive" CHECK (("price_per_liter_kop" > 0))
);


ALTER TABLE "public"."expenses" OWNER TO "postgres";


COMMENT ON TABLE "public"."expenses" IS 'Car expenses. Soft-deleted with deleted_at; the total amount is the truth.';



COMMENT ON COLUMN "public"."expenses"."amount_kop" IS 'Total paid, in minor units of currency (kopiyky for UAH).';



COMMENT ON COLUMN "public"."expenses"."price_per_liter_kop" IS 'Price per liter in minor units; may not match amount/liters exactly.';



COMMENT ON COLUMN "public"."expenses"."driver_member_id" IS 'Member responsible for the expense (the driver).';



CREATE TABLE IF NOT EXISTS "public"."families" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    CONSTRAINT "families_name_length" CHECK ((("char_length"("btrim"("name")) >= 1) AND ("char_length"("btrim"("name")) <= 100)))
);


ALTER TABLE "public"."families" OWNER TO "postgres";


COMMENT ON TABLE "public"."families" IS 'A family: the owner of cars, members, expenses and invites.';



CREATE TABLE IF NOT EXISTS "public"."family_members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "family_id" "uuid" NOT NULL,
    "user_id" "uuid",
    "display_name" "text" NOT NULL,
    "role" "text" DEFAULT 'member'::"text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    CONSTRAINT "family_members_admin_is_active" CHECK ((("role" <> 'admin'::"text") OR "is_active")),
    CONSTRAINT "family_members_display_name_length" CHECK ((("char_length"("btrim"("display_name")) >= 1) AND ("char_length"("btrim"("display_name")) <= 50))),
    CONSTRAINT "family_members_role" CHECK (("role" = ANY (ARRAY['admin'::"text", 'member'::"text"])))
);


ALTER TABLE "public"."family_members" OWNER TO "postgres";


COMMENT ON TABLE "public"."family_members" IS 'People in a family. Deactivated, never deleted.';



COMMENT ON COLUMN "public"."family_members"."display_name" IS 'Name the member chose, shown in the app.';



CREATE TABLE IF NOT EXISTS "public"."fuel_types" (
    "key" "text" NOT NULL,
    "sort_order" smallint DEFAULT 0 NOT NULL,
    CONSTRAINT "fuel_types_key_format" CHECK (("key" ~ '^[a-z][a-z0-9_]*$'::"text"))
);


ALTER TABLE "public"."fuel_types" OWNER TO "postgres";


COMMENT ON TABLE "public"."fuel_types" IS 'Fuel keys (petrol, lpg, electric...). Labels live in the locale files.';



CREATE TABLE IF NOT EXISTS "public"."invites" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "family_id" "uuid" NOT NULL,
    "token_hash" "bytea" NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '7 days'::interval) NOT NULL,
    "revoked_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    CONSTRAINT "invites_expires_within_7_days" CHECK (("expires_at" <= ("created_at" + '7 days'::interval))),
    CONSTRAINT "invites_token_hash_sha256" CHECK (("octet_length"("token_hash") = 32))
);


ALTER TABLE "public"."invites" OWNER TO "postgres";


COMMENT ON TABLE "public"."invites" IS 'Invite links of a family: hashed token, 7-day expiry, revocable.';



COMMENT ON COLUMN "public"."invites"."token_hash" IS 'SHA-256 of the token in the link; the token itself is never stored.';



CREATE TABLE IF NOT EXISTS "public"."vehicle_fuel_types" (
    "vehicle_id" "uuid" NOT NULL,
    "family_id" "uuid" NOT NULL,
    "fuel_type" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid" DEFAULT "auth"."uid"()
);


ALTER TABLE "public"."vehicle_fuel_types" OWNER TO "postgres";


COMMENT ON TABLE "public"."vehicle_fuel_types" IS 'Fuels a car takes. family_id is copied from the car for RLS.';



CREATE TABLE IF NOT EXISTS "public"."vehicles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "family_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "make" "text",
    "model" "text",
    "year" smallint,
    "plate" "text",
    "initial_odometer_km" integer DEFAULT 0 NOT NULL,
    "is_archived" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    CONSTRAINT "vehicles_initial_odometer_km_non_negative" CHECK (("initial_odometer_km" >= 0)),
    CONSTRAINT "vehicles_make_length" CHECK (("char_length"("make") <= 50)),
    CONSTRAINT "vehicles_model_length" CHECK (("char_length"("model") <= 50)),
    CONSTRAINT "vehicles_name_length" CHECK ((("char_length"("btrim"("name")) >= 1) AND ("char_length"("btrim"("name")) <= 50))),
    CONSTRAINT "vehicles_plate_length" CHECK (("char_length"("plate") <= 20)),
    CONSTRAINT "vehicles_year_range" CHECK ((("year" >= 1900) AND ("year" <= 2100)))
);


ALTER TABLE "public"."vehicles" OWNER TO "postgres";


COMMENT ON TABLE "public"."vehicles" IS 'A family car. Archived when sold, never deleted.';



COMMENT ON COLUMN "public"."vehicles"."initial_odometer_km" IS 'Odometer when the car was added, in km.';



ALTER TABLE ONLY "public"."expense_categories"
    ADD CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."families"
    ADD CONSTRAINT "families_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."family_members"
    ADD CONSTRAINT "family_members_family_id_id_key" UNIQUE ("family_id", "id");



ALTER TABLE ONLY "public"."family_members"
    ADD CONSTRAINT "family_members_family_user_key" UNIQUE ("family_id", "user_id");



ALTER TABLE ONLY "public"."family_members"
    ADD CONSTRAINT "family_members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."fuel_types"
    ADD CONSTRAINT "fuel_types_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "public"."invites"
    ADD CONSTRAINT "invites_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."invites"
    ADD CONSTRAINT "invites_token_hash_key" UNIQUE ("token_hash");



ALTER TABLE ONLY "public"."vehicle_fuel_types"
    ADD CONSTRAINT "vehicle_fuel_types_pkey" PRIMARY KEY ("vehicle_id", "fuel_type");



ALTER TABLE ONLY "public"."vehicles"
    ADD CONSTRAINT "vehicles_family_id_id_key" UNIQUE ("family_id", "id");



ALTER TABLE ONLY "public"."vehicles"
    ADD CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id");



CREATE INDEX "expenses_category_key_idx" ON "public"."expenses" USING "btree" ("category_key");



CREATE INDEX "expenses_family_id_driver_member_id_idx" ON "public"."expenses" USING "btree" ("family_id", "driver_member_id");



CREATE INDEX "expenses_family_id_expense_date_idx" ON "public"."expenses" USING "btree" ("family_id", "expense_date" DESC);



CREATE INDEX "expenses_vehicle_id_expense_date_idx" ON "public"."expenses" USING "btree" ("vehicle_id", "expense_date" DESC);



CREATE INDEX "expenses_vehicle_id_fuel_type_idx" ON "public"."expenses" USING "btree" ("vehicle_id", "fuel_type");



CREATE UNIQUE INDEX "family_members_one_admin_idx" ON "public"."family_members" USING "btree" ("family_id") WHERE ("role" = 'admin'::"text");



CREATE INDEX "family_members_user_id_idx" ON "public"."family_members" USING "btree" ("user_id");



CREATE INDEX "invites_family_id_idx" ON "public"."invites" USING "btree" ("family_id");



CREATE INDEX "vehicle_fuel_types_family_id_idx" ON "public"."vehicle_fuel_types" USING "btree" ("family_id");



CREATE INDEX "vehicle_fuel_types_fuel_type_idx" ON "public"."vehicle_fuel_types" USING "btree" ("fuel_type");



CREATE OR REPLACE TRIGGER "set_audit_columns" BEFORE INSERT OR UPDATE ON "public"."expenses" FOR EACH ROW EXECUTE FUNCTION "public"."set_audit_columns"();



CREATE OR REPLACE TRIGGER "set_audit_columns" BEFORE INSERT OR UPDATE ON "public"."families" FOR EACH ROW EXECUTE FUNCTION "public"."set_audit_columns"();



CREATE OR REPLACE TRIGGER "set_audit_columns" BEFORE INSERT OR UPDATE ON "public"."family_members" FOR EACH ROW EXECUTE FUNCTION "public"."set_audit_columns"();



CREATE OR REPLACE TRIGGER "set_audit_columns" BEFORE INSERT OR UPDATE ON "public"."invites" FOR EACH ROW EXECUTE FUNCTION "public"."set_audit_columns"();



CREATE OR REPLACE TRIGGER "set_audit_columns" BEFORE INSERT OR UPDATE ON "public"."vehicles" FOR EACH ROW EXECUTE FUNCTION "public"."set_audit_columns"();



CREATE OR REPLACE TRIGGER "set_deleted_by" BEFORE INSERT OR UPDATE ON "public"."expenses" FOR EACH ROW EXECUTE FUNCTION "public"."set_deleted_by"();



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_category_key_fkey" FOREIGN KEY ("category_key") REFERENCES "public"."expense_categories"("key");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_deleted_by_fkey" FOREIGN KEY ("deleted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_driver_fkey" FOREIGN KEY ("family_id", "driver_member_id") REFERENCES "public"."family_members"("family_id", "id");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_fuel_type_fkey" FOREIGN KEY ("vehicle_id", "fuel_type") REFERENCES "public"."vehicle_fuel_types"("vehicle_id", "fuel_type");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_vehicle_fkey" FOREIGN KEY ("family_id", "vehicle_id") REFERENCES "public"."vehicles"("family_id", "id");



ALTER TABLE ONLY "public"."families"
    ADD CONSTRAINT "families_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."families"
    ADD CONSTRAINT "families_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."family_members"
    ADD CONSTRAINT "family_members_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."family_members"
    ADD CONSTRAINT "family_members_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."family_members"
    ADD CONSTRAINT "family_members_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."family_members"
    ADD CONSTRAINT "family_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."invites"
    ADD CONSTRAINT "invites_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."invites"
    ADD CONSTRAINT "invites_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."invites"
    ADD CONSTRAINT "invites_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."vehicle_fuel_types"
    ADD CONSTRAINT "vehicle_fuel_types_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."vehicle_fuel_types"
    ADD CONSTRAINT "vehicle_fuel_types_family_id_vehicle_id_fkey" FOREIGN KEY ("family_id", "vehicle_id") REFERENCES "public"."vehicles"("family_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."vehicle_fuel_types"
    ADD CONSTRAINT "vehicle_fuel_types_fuel_type_fkey" FOREIGN KEY ("fuel_type") REFERENCES "public"."fuel_types"("key");



ALTER TABLE ONLY "public"."vehicles"
    ADD CONSTRAINT "vehicles_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."vehicles"
    ADD CONSTRAINT "vehicles_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."vehicles"
    ADD CONSTRAINT "vehicles_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE "public"."expense_categories" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "expense_categories_select_all" ON "public"."expense_categories" FOR SELECT TO "authenticated" USING (true);



ALTER TABLE "public"."expenses" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "expenses_insert_member" ON "public"."expenses" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_family_member"("family_id"));



CREATE POLICY "expenses_select_member" ON "public"."expenses" FOR SELECT TO "authenticated" USING ("public"."is_family_member"("family_id"));



CREATE POLICY "expenses_update_member" ON "public"."expenses" FOR UPDATE TO "authenticated" USING ("public"."is_family_member"("family_id")) WITH CHECK ("public"."is_family_member"("family_id"));



ALTER TABLE "public"."families" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "families_select_member" ON "public"."families" FOR SELECT TO "authenticated" USING ("public"."is_family_member"("id"));



CREATE POLICY "families_update_admin" ON "public"."families" FOR UPDATE TO "authenticated" USING ("public"."is_family_admin"("id")) WITH CHECK ("public"."is_family_admin"("id"));



ALTER TABLE "public"."family_members" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "family_members_select_member" ON "public"."family_members" FOR SELECT TO "authenticated" USING ("public"."is_family_member"("family_id"));



CREATE POLICY "family_members_update_admin" ON "public"."family_members" FOR UPDATE TO "authenticated" USING ("public"."is_family_admin"("family_id")) WITH CHECK ("public"."is_family_admin"("family_id"));



ALTER TABLE "public"."fuel_types" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "fuel_types_select_all" ON "public"."fuel_types" FOR SELECT TO "authenticated" USING (true);



ALTER TABLE "public"."invites" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "invites_insert_admin" ON "public"."invites" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_family_admin"("family_id"));



CREATE POLICY "invites_select_admin" ON "public"."invites" FOR SELECT TO "authenticated" USING ("public"."is_family_admin"("family_id"));



CREATE POLICY "invites_update_admin" ON "public"."invites" FOR UPDATE TO "authenticated" USING ("public"."is_family_admin"("family_id")) WITH CHECK ("public"."is_family_admin"("family_id"));



ALTER TABLE "public"."vehicle_fuel_types" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "vehicle_fuel_types_delete_admin" ON "public"."vehicle_fuel_types" FOR DELETE TO "authenticated" USING ("public"."is_family_admin"("family_id"));



CREATE POLICY "vehicle_fuel_types_insert_admin" ON "public"."vehicle_fuel_types" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_family_admin"("family_id"));



CREATE POLICY "vehicle_fuel_types_select_member" ON "public"."vehicle_fuel_types" FOR SELECT TO "authenticated" USING ("public"."is_family_member"("family_id"));



ALTER TABLE "public"."vehicles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "vehicles_insert_admin" ON "public"."vehicles" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_family_admin"("family_id"));



CREATE POLICY "vehicles_select_member" ON "public"."vehicles" FOR SELECT TO "authenticated" USING ("public"."is_family_member"("family_id"));



CREATE POLICY "vehicles_update_admin" ON "public"."vehicles" FOR UPDATE TO "authenticated" USING ("public"."is_family_admin"("family_id")) WITH CHECK ("public"."is_family_admin"("family_id"));



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "public"."health_check"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."health_check"() TO "anon";
GRANT ALL ON FUNCTION "public"."health_check"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."health_check"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_family_admin"("p_family_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_family_admin"("p_family_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_family_admin"("p_family_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_family_member"("p_family_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_family_member"("p_family_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_family_member"("p_family_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_audit_columns"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."set_deleted_by"() FROM PUBLIC;



GRANT SELECT ON TABLE "public"."expense_categories" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."expense_categories" TO "service_role";



GRANT SELECT ON TABLE "public"."expenses" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."expenses" TO "service_role";



GRANT INSERT("id") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("family_id") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("vehicle_id"),UPDATE("vehicle_id") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("category_key"),UPDATE("category_key") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("expense_date"),UPDATE("expense_date") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("amount_kop"),UPDATE("amount_kop") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("currency"),UPDATE("currency") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("odometer_km"),UPDATE("odometer_km") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("fuel_type"),UPDATE("fuel_type") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("liters"),UPDATE("liters") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("price_per_liter_kop"),UPDATE("price_per_liter_kop") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("is_full_tank"),UPDATE("is_full_tank") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("description"),UPDATE("description") ON TABLE "public"."expenses" TO "authenticated";



GRANT INSERT("driver_member_id"),UPDATE("driver_member_id") ON TABLE "public"."expenses" TO "authenticated";



GRANT UPDATE("deleted_at") ON TABLE "public"."expenses" TO "authenticated";



GRANT SELECT ON TABLE "public"."families" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."families" TO "service_role";



GRANT UPDATE("name") ON TABLE "public"."families" TO "authenticated";



GRANT SELECT ON TABLE "public"."family_members" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."family_members" TO "service_role";



GRANT UPDATE("display_name") ON TABLE "public"."family_members" TO "authenticated";



GRANT UPDATE("is_active") ON TABLE "public"."family_members" TO "authenticated";



GRANT SELECT ON TABLE "public"."fuel_types" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."fuel_types" TO "service_role";



GRANT SELECT ON TABLE "public"."invites" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."invites" TO "service_role";



GRANT INSERT("id") ON TABLE "public"."invites" TO "authenticated";



GRANT INSERT("family_id") ON TABLE "public"."invites" TO "authenticated";



GRANT INSERT("token_hash") ON TABLE "public"."invites" TO "authenticated";



GRANT INSERT("expires_at") ON TABLE "public"."invites" TO "authenticated";



GRANT UPDATE("revoked_at") ON TABLE "public"."invites" TO "authenticated";



GRANT SELECT,DELETE ON TABLE "public"."vehicle_fuel_types" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."vehicle_fuel_types" TO "service_role";



GRANT INSERT("vehicle_id") ON TABLE "public"."vehicle_fuel_types" TO "authenticated";



GRANT INSERT("family_id") ON TABLE "public"."vehicle_fuel_types" TO "authenticated";



GRANT INSERT("fuel_type") ON TABLE "public"."vehicle_fuel_types" TO "authenticated";



GRANT SELECT ON TABLE "public"."vehicles" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."vehicles" TO "service_role";



GRANT INSERT("id") ON TABLE "public"."vehicles" TO "authenticated";



GRANT INSERT("family_id") ON TABLE "public"."vehicles" TO "authenticated";



GRANT INSERT("name"),UPDATE("name") ON TABLE "public"."vehicles" TO "authenticated";



GRANT INSERT("make"),UPDATE("make") ON TABLE "public"."vehicles" TO "authenticated";



GRANT INSERT("model"),UPDATE("model") ON TABLE "public"."vehicles" TO "authenticated";



GRANT INSERT("year"),UPDATE("year") ON TABLE "public"."vehicles" TO "authenticated";



GRANT INSERT("plate"),UPDATE("plate") ON TABLE "public"."vehicles" TO "authenticated";



GRANT INSERT("initial_odometer_km"),UPDATE("initial_odometer_km") ON TABLE "public"."vehicles" TO "authenticated";



GRANT UPDATE("is_archived") ON TABLE "public"."vehicles" TO "authenticated";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";







