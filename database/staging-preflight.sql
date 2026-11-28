-- Read-only preflight for 20261127_secure_supabase_profiles_and_loads.sql.
-- Run against an isolated staging project BEFORE applying the migration.
-- Results are diagnostics only; this script does not create temporary objects.

BEGIN TRANSACTION READ ONLY;

WITH expected_columns(table_name, column_name, expected_type, migration_adds) AS (
  VALUES
    ('users', 'id', 'uuid', false),
    ('users', 'role', 'text', false),
    ('users', 'full_name', 'text', false),
    ('users', 'phone', 'text', false),
    ('users', 'created_at', 'timestamp with time zone', false),
    ('users', 'approval_status', 'text', false),
    ('users', 'license_status', 'text', false),
    ('users', 'license_submitted', 'boolean', false),
    ('users', 'license_submitted_at', 'timestamp with time zone', false),
    ('users', 'preferred_language', 'text', false),
    ('users', 'admin_message', 'text', false),
    ('users', 'truck_type', 'text', false),
    ('users', 'truck_capacity', 'text', false),
    ('users', 'experience_years', 'text', false),
    ('users', 'license_number', 'text', false),
    ('users', 'truck_number', 'text', false),
    ('users', 'preferred_routes', 'text', false),
    ('users', 'preferred_locations', 'text', false),
    ('users', 'company_name', 'text', false),
    ('users', 'gst_number', 'text', false),
    ('users', 'cargo_types', 'text', false),
    ('users', 'business_address', 'text', false),
    -- The migration adds this link column; existing profiles still need valid links.
    ('users', 'auth_user_id', 'uuid', true),
    ('users', 'current_lat', 'numeric', true),
    ('users', 'current_lng', 'numeric', true),
    ('users', 'last_location_update', 'timestamp with time zone', true),
    ('loads', 'id', 'uuid', false),
    ('loads', 'shipper_id', 'uuid', false),
    ('loads', 'driver_id', 'uuid', false),
    ('loads', 'pickup_lat', 'numeric', false),
    ('loads', 'pickup_lng', 'numeric', false),
    ('loads', 'pickup_city', 'text', false),
    ('loads', 'drop_lat', 'numeric', false),
    ('loads', 'drop_lng', 'numeric', false),
    ('loads', 'drop_city', 'text', false),
    ('loads', 'status', 'text', false),
    ('loads', 'price', 'numeric', false),
    ('loads', 'cargo_type', 'text', false),
    ('loads', 'cargo_weight', 'numeric', false),
    ('loads', 'required_vehicle_type', 'text', false),
    ('loads', 'customer_name', 'text', false),
    ('loads', 'customer_phone', 'text', false),
    ('loads', 'created_at', 'timestamp with time zone', false),
    ('audit_logs', 'id', 'uuid', false),
    ('audit_logs', 'admin_id', 'text', false),
    ('audit_logs', 'admin_name', 'text', false),
    ('audit_logs', 'action', 'text', false),
    ('audit_logs', 'target_user_id', 'text', false),
    ('audit_logs', 'target_user_name', 'text', false),
    ('audit_logs', 'details', 'text', false),
    ('audit_logs', 'created_at', 'timestamp with time zone', false)
),
column_results AS (
  SELECT
    CASE
      WHEN to_regclass(format('public.%I', ec.table_name)) IS NULL
        THEN 'FAIL'
      WHEN a.attnum IS NULL
        THEN CASE WHEN ec.migration_adds THEN 'INFO' ELSE 'FAIL' END
      WHEN format_type(a.atttypid, a.atttypmod) <> ec.expected_type
        THEN 'FAIL'
      ELSE 'PASS'
    END AS status,
    format('column public.%I.%I', ec.table_name, ec.column_name) AS check_name,
    CASE
      WHEN to_regclass(format('public.%I', ec.table_name)) IS NULL
        THEN 'Required table is missing.'
      WHEN a.attnum IS NULL AND ec.migration_adds
        THEN format('Missing; migration adds it as %s.', ec.expected_type)
      WHEN a.attnum IS NULL
        THEN format('Required column is missing; expected type %s.', ec.expected_type)
      WHEN format_type(a.atttypid, a.atttypmod) <> ec.expected_type
        THEN format('Found type %s; expected %s.',
          format_type(a.atttypid, a.atttypmod), ec.expected_type)
      ELSE format('Present with type %s.', format_type(a.atttypid, a.atttypmod))
    END AS detail
  FROM expected_columns ec
  LEFT JOIN pg_class c
    ON c.oid = to_regclass(format('public.%I', ec.table_name))
  LEFT JOIN pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_attribute a
    ON a.attrelid = c.oid
   AND a.attname = ec.column_name
   AND a.attnum > 0
   AND NOT a.attisdropped
),
table_results AS (
  SELECT
    CASE WHEN to_regclass(required_table) IS NULL THEN 'FAIL' ELSE 'PASS' END AS status,
    'required table ' || required_table AS check_name,
    CASE WHEN to_regclass(required_table) IS NULL
      THEN 'Migration requires this pre-existing table.'
      ELSE 'Present.'
    END AS detail
  FROM (VALUES
    ('public.users'),
    ('public.loads'),
    ('public.audit_logs'),
    ('auth.users')
  ) AS t(required_table)
  UNION ALL
  SELECT
    CASE WHEN a.attnum IS NULL THEN 'FAIL' ELSE 'PASS' END,
    'required column auth.users.' || required_column.column_name,
    CASE WHEN a.attnum IS NULL THEN 'Supabase Auth column is missing.'
      ELSE format('Present with type %s.', format_type(a.atttypid, a.atttypmod))
    END
  FROM (VALUES ('id'), ('email')) AS required_column(column_name)
  LEFT JOIN pg_attribute a
    ON a.attrelid = to_regclass('auth.users')
   AND a.attname = required_column.column_name
   AND a.attnum > 0
   AND NOT a.attisdropped
),
recruitment_results AS (
  SELECT
    CASE
      WHEN to_regclass('public.driver_recruitments') IS NULL THEN 'INFO'
      WHEN missing.required_count > 0 THEN 'FAIL'
      ELSE 'PASS'
    END AS status,
    'public.driver_recruitments baseline shape' AS check_name,
    CASE
      WHEN to_regclass('public.driver_recruitments') IS NULL
        THEN 'Table is absent; the migration creates it.'
      WHEN missing.required_count > 0
        THEN format('Existing table is missing or has incompatible required columns (%s).',
          missing.required_count)
      ELSE 'Existing table has the required columns and types.'
    END AS detail
  FROM (
    SELECT count(*) FILTER (
      WHERE a.attnum IS NULL OR format_type(a.atttypid, a.atttypmod) <> x.expected_type
    ) AS required_count
    FROM (VALUES
      ('id', 'uuid'),
      ('shipper_id', 'uuid'),
      ('driver_id', 'uuid'),
      ('load_id', 'uuid'),
      ('status', 'text'),
      ('created_at', 'timestamp with time zone')
    ) AS x(column_name, expected_type)
    LEFT JOIN pg_attribute a
      ON a.attrelid = to_regclass('public.driver_recruitments')
     AND a.attname = x.column_name
     AND a.attnum > 0
     AND NOT a.attisdropped
  ) AS missing
),
constraint_results AS (
  SELECT
    CASE WHEN EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = to_regclass('public.users')
        AND contype = 'p'
        AND conkey = ARRAY[
          (SELECT attnum FROM pg_attribute
           WHERE attrelid = to_regclass('public.users')
             AND attname = 'id' AND NOT attisdropped)
        ]::smallint[]
    ) THEN 'PASS' ELSE 'FAIL' END AS status,
    'users primary key' AS check_name,
    'Migration and frontend require public.users(id) as the profile identifier.' AS detail
  UNION ALL
  SELECT
    CASE WHEN EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = to_regclass('public.audit_logs')
        AND contype = 'p'
        AND conkey = ARRAY[
          (SELECT attnum FROM pg_attribute
           WHERE attrelid = to_regclass('public.audit_logs')
             AND attname = 'id' AND NOT attisdropped)
        ]::smallint[]
    ) THEN 'PASS' ELSE 'FAIL' END,
    'audit_logs primary key',
    'Edge Function audit inserts select the created row by id; public.audit_logs.id must be a primary key.'
  UNION ALL
  SELECT
    CASE WHEN EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = to_regclass('auth.users')
        AND contype = 'p'
        AND conkey = ARRAY[
          (SELECT attnum FROM pg_attribute
           WHERE attrelid = to_regclass('auth.users')
             AND attname = 'id' AND NOT attisdropped)
        ]::smallint[]
    ) THEN 'PASS' ELSE 'FAIL' END,
    'auth.users primary key',
    'Auth ID must be unique for profile links and Auth Admin deletion.'
  UNION ALL
  SELECT
    CASE WHEN EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = to_regclass('public.users')
        AND contype = 'c'
        AND pg_get_constraintdef(oid) ILIKE '%role%'
        AND pg_get_constraintdef(oid) ILIKE '%driver%'
        AND pg_get_constraintdef(oid) ILIKE '%shipper%'
        AND pg_get_constraintdef(oid) ILIKE '%admin%'
    ) THEN 'PASS' ELSE 'WARN' END,
    'users role constraint',
    'Expected role check should allow only driver, shipper, and admin; migration does not add this constraint.'
  UNION ALL
  SELECT
    CASE WHEN EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = to_regclass('public.users')
        AND contype = 'c'
        AND pg_get_constraintdef(oid) ILIKE '%approval_status%'
        AND pg_get_constraintdef(oid) ILIKE '%pending_review%'
        AND pg_get_constraintdef(oid) ILIKE '%active%'
        AND pg_get_constraintdef(oid) ILIKE '%disabled%'
        AND pg_get_constraintdef(oid) ILIKE '%rejected%'
    ) THEN 'PASS' ELSE 'WARN' END,
    'users approval status constraint',
    'Expected approval check should permit active, pending_review, disabled, and rejected; migration does not add this constraint.'
  UNION ALL
  SELECT
    CASE WHEN EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = to_regclass('public.users')
        AND contype = 'c'
        AND pg_get_constraintdef(oid) ILIKE '%license_status%'
        AND pg_get_constraintdef(oid) ILIKE '%pending%'
        AND pg_get_constraintdef(oid) ILIKE '%approved%'
        AND pg_get_constraintdef(oid) ILIKE '%rejected%'
    ) THEN 'PASS' ELSE 'WARN' END,
    'users license status constraint',
    'Expected license check should permit pending, approved, and rejected; migration does not add this constraint.'
  UNION ALL
  SELECT
    CASE
      WHEN to_regclass('public.driver_recruitments') IS NULL THEN 'INFO'
      WHEN EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass('public.driver_recruitments')
          AND contype = 'p'
          AND conkey = ARRAY[
            (SELECT attnum FROM pg_attribute
             WHERE attrelid = to_regclass('public.driver_recruitments')
               AND attname = 'id' AND NOT attisdropped)
          ]::smallint[]
      ) THEN 'PASS' ELSE 'FAIL'
    END,
    'driver_recruitments primary key',
    'If the table already exists, id must be its primary key; an absent table will be created with this key.'
  UNION ALL
  SELECT
    CASE
      WHEN to_regclass('public.driver_recruitments') IS NULL THEN 'INFO'
      WHEN EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass('public.driver_recruitments')
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%pending%'
          AND pg_get_constraintdef(oid) ILIKE '%accepted%'
          AND pg_get_constraintdef(oid) ILIKE '%rejected%'
      ) THEN 'PASS' ELSE 'WARN'
    END,
    'driver_recruitments status constraint',
    'Existing recruitment table should constrain status to pending, accepted, and rejected.'
  UNION ALL
  SELECT
    CASE
      WHEN to_regclass('public.driver_recruitments') IS NULL THEN 'INFO'
      WHEN EXISTS (
        SELECT 1 FROM pg_constraint fk
        WHERE fk.contype = 'f'
          AND fk.conrelid = to_regclass('public.driver_recruitments')
          AND fk.confrelid = to_regclass('public.users')
          AND fk.conkey = ARRAY[
            (SELECT attnum FROM pg_attribute
             WHERE attrelid = to_regclass('public.driver_recruitments')
               AND attname = 'shipper_id' AND NOT attisdropped)
          ]::smallint[]
          AND fk.confkey = ARRAY[
            (SELECT attnum FROM pg_attribute
             WHERE attrelid = to_regclass('public.users')
               AND attname = 'id' AND NOT attisdropped)
          ]::smallint[]
      ) THEN 'PASS' ELSE 'FAIL'
    END,
    'driver_recruitments.shipper_id foreign key',
    'An existing table must reference public.users(id); absent table gets this FK from migration.'
  UNION ALL
  SELECT
    CASE
      WHEN to_regclass('public.driver_recruitments') IS NULL THEN 'INFO'
      WHEN EXISTS (
        SELECT 1 FROM pg_constraint fk
        WHERE fk.contype = 'f'
          AND fk.conrelid = to_regclass('public.driver_recruitments')
          AND fk.confrelid = to_regclass('public.users')
          AND fk.conkey = ARRAY[
            (SELECT attnum FROM pg_attribute
             WHERE attrelid = to_regclass('public.driver_recruitments')
               AND attname = 'driver_id' AND NOT attisdropped)
          ]::smallint[]
          AND fk.confkey = ARRAY[
            (SELECT attnum FROM pg_attribute
             WHERE attrelid = to_regclass('public.users')
               AND attname = 'id' AND NOT attisdropped)
          ]::smallint[]
      ) THEN 'PASS' ELSE 'FAIL'
    END,
    'driver_recruitments.driver_id foreign key',
    'An existing table must reference public.users(id); absent table gets this FK from migration.'
  UNION ALL
  SELECT
    CASE
      WHEN to_regclass('public.driver_recruitments') IS NULL THEN 'INFO'
      WHEN EXISTS (
        SELECT 1 FROM pg_constraint fk
        WHERE fk.contype = 'f'
          AND fk.conrelid = to_regclass('public.driver_recruitments')
          AND fk.confrelid = to_regclass('public.loads')
          AND fk.conkey = ARRAY[
            (SELECT attnum FROM pg_attribute
             WHERE attrelid = to_regclass('public.driver_recruitments')
               AND attname = 'load_id' AND NOT attisdropped)
          ]::smallint[]
          AND fk.confkey = ARRAY[
            (SELECT attnum FROM pg_attribute
             WHERE attrelid = to_regclass('public.loads')
               AND attname = 'id' AND NOT attisdropped)
          ]::smallint[]
      ) THEN 'PASS' ELSE 'FAIL'
    END,
    'driver_recruitments.load_id foreign key',
    'An existing table must reference public.loads(id); absent table gets this FK from migration.'
  UNION ALL
  SELECT
    CASE WHEN EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = to_regclass('public.loads')
        AND contype = 'p'
        AND conkey = ARRAY[
          (SELECT attnum FROM pg_attribute
           WHERE attrelid = to_regclass('public.loads')
             AND attname = 'id' AND NOT attisdropped)
        ]::smallint[]
    ) THEN 'PASS' ELSE 'FAIL' END,
    'loads primary key',
    'Migration and frontend require public.loads(id) as the load identifier.'
  UNION ALL
  SELECT
    CASE WHEN EXISTS (
      SELECT 1
      FROM pg_constraint fk
      WHERE fk.contype = 'f'
        AND fk.conrelid = to_regclass('public.loads')
        AND fk.confrelid = to_regclass('public.users')
        AND fk.conkey = ARRAY[
          (SELECT attnum FROM pg_attribute
           WHERE attrelid = to_regclass('public.loads')
             AND attname = 'shipper_id' AND NOT attisdropped)
        ]::smallint[]
        AND fk.confkey = ARRAY[
          (SELECT attnum FROM pg_attribute
           WHERE attrelid = to_regclass('public.users')
             AND attname = 'id' AND NOT attisdropped)
        ]::smallint[]
    ) THEN 'PASS' ELSE 'FAIL' END,
    'loads.shipper_id foreign key',
    'Must reference public.users(id); the migration aborts otherwise.'
  UNION ALL
  SELECT
    CASE WHEN EXISTS (
      SELECT 1
      FROM pg_constraint fk
      WHERE fk.contype = 'f'
        AND fk.conrelid = to_regclass('public.loads')
        AND fk.confrelid = to_regclass('public.users')
        AND fk.conkey = ARRAY[
          (SELECT attnum FROM pg_attribute
           WHERE attrelid = to_regclass('public.loads')
             AND attname = 'driver_id' AND NOT attisdropped)
        ]::smallint[]
        AND fk.confkey = ARRAY[
          (SELECT attnum FROM pg_attribute
           WHERE attrelid = to_regclass('public.users')
             AND attname = 'id' AND NOT attisdropped)
        ]::smallint[]
    ) THEN 'PASS' ELSE 'FAIL' END,
    'loads.driver_id foreign key',
    'Must reference public.users(id); the migration aborts otherwise.'
),
index_name_results AS (
  SELECT
    CASE
      WHEN index_class.oid IS NOT NULL AND idx.indexrelid IS NULL THEN 'FAIL'
      WHEN idx.indexrelid IS NULL THEN 'INFO'
      WHEN idx.indisunique
        AND idx.indisvalid
        AND CASE expected.index_name
          WHEN 'users_auth_user_id_unique'
            THEN pg_get_indexdef(idx.indexrelid) ILIKE '%(auth_user_id)%'
          WHEN 'users_normalized_phone_unique'
            THEN pg_get_indexdef(idx.indexrelid) ILIKE '%regexp_replace%'
          WHEN 'driver_recruitments_load_driver_unique'
            THEN pg_get_indexdef(idx.indexrelid) ILIKE '%(load_id, driver_id)%'
          ELSE false
        END THEN 'PASS'
      ELSE 'FAIL'
    END AS status,
    'migration index name ' || expected.index_name AS check_name,
    CASE
      WHEN index_class.oid IS NOT NULL AND idx.indexrelid IS NULL
        THEN 'A non-index relation already uses this index name; migration index creation will fail.'
      WHEN idx.indexrelid IS NULL THEN 'No existing name collision; migration will create the index.'
      WHEN idx.indisunique AND idx.indisvalid THEN pg_get_indexdef(idx.indexrelid)
      ELSE 'Name already exists but is not a valid unique index; CREATE INDEX IF NOT EXISTS would not repair it.'
    END AS detail
  FROM (VALUES
    ('users_auth_user_id_unique'),
    ('users_normalized_phone_unique'),
    ('driver_recruitments_load_driver_unique')
  ) AS expected(index_name)
  LEFT JOIN pg_class index_class
    ON index_class.relname = expected.index_name
   AND index_class.relnamespace = 'public'::regnamespace
  LEFT JOIN pg_index idx ON idx.indexrelid = index_class.oid
),
data_query AS (
  SELECT CASE
    WHEN to_regclass('public.users') IS NOT NULL
      AND to_regclass('auth.users') IS NOT NULL
      AND to_regclass('public.loads') IS NOT NULL
      AND EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('public.users')
        AND attname = 'phone' AND NOT attisdropped)
      AND EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('public.loads')
        AND attname = 'status' AND NOT attisdropped)
    THEN $data$
      SELECT
        count(*)::bigint AS profile_count,
        count(*) FILTER (
          WHERE (to_jsonb(u) ->> 'auth_user_id') IS NULL
        )::bigint AS null_auth_links,
        (SELECT count(*)::bigint
         FROM public.users p LEFT JOIN auth.users au
           ON au.id::text = (to_jsonb(p) ->> 'auth_user_id')
         WHERE (to_jsonb(p) ->> 'auth_user_id') IS NOT NULL
           AND au.id IS NULL) AS dangling_auth_links,
        (SELECT count(*)::bigint FROM (
          SELECT to_jsonb(linked_user) ->> 'auth_user_id' AS auth_user_id
          FROM public.users linked_user
          WHERE (to_jsonb(linked_user) ->> 'auth_user_id') IS NOT NULL
          GROUP BY (to_jsonb(linked_user) ->> 'auth_user_id')
          HAVING count(*) > 1
        ) duplicate_auth) AS duplicate_auth_groups,
        (SELECT count(*)::bigint FROM public.users p
         WHERE p.phone IS NULL OR CASE
           WHEN length(regexp_replace(p.phone, '[^0-9]', '', 'g')) = 12
             AND left(regexp_replace(p.phone, '[^0-9]', '', 'g'), 2) = '91'
           THEN substring(regexp_replace(p.phone, '[^0-9]', '', 'g') FROM 3)
           ELSE regexp_replace(p.phone, '[^0-9]', '', 'g')
         END !~ '^[0-9]{10}$') AS invalid_phones,
        (SELECT count(*)::bigint FROM (
          SELECT CASE
            WHEN length(regexp_replace(phone, '[^0-9]', '', 'g')) = 12
              AND left(regexp_replace(phone, '[^0-9]', '', 'g'), 2) = '91'
            THEN substring(regexp_replace(phone, '[^0-9]', '', 'g') FROM 3)
            ELSE regexp_replace(phone, '[^0-9]', '', 'g')
          END AS normalized_phone
          FROM public.users
          GROUP BY normalized_phone HAVING count(*) > 1
        ) duplicate_phones) AS duplicate_phone_groups,
        (SELECT count(*)::bigint FROM public.loads
         WHERE status IS NULL OR status NOT IN
           ('available', 'assigned', 'in_transit', 'delivered')) AS invalid_load_statuses
      FROM public.users u
    $data$
    ELSE
      'SELECT NULL::bigint AS profile_count, NULL::bigint AS null_auth_links,
       NULL::bigint AS dangling_auth_links, NULL::bigint AS duplicate_auth_groups,
       NULL::bigint AS invalid_phones, NULL::bigint AS duplicate_phone_groups,
       NULL::bigint AS invalid_load_statuses'
  END AS sql_text
),
data_payload AS (
  SELECT query_to_xml(sql_text, true, false, '') AS payload FROM data_query
),
data_counts AS (
  SELECT
    NULLIF(BTRIM(parsed.profile_count), '')::bigint AS profile_count,
    NULLIF(BTRIM(parsed.null_auth_links), '')::bigint AS null_auth_links,
    NULLIF(BTRIM(parsed.dangling_auth_links), '')::bigint AS dangling_auth_links,
    NULLIF(BTRIM(parsed.duplicate_auth_groups), '')::bigint AS duplicate_auth_groups,
    NULLIF(BTRIM(parsed.invalid_phones), '')::bigint AS invalid_phones,
    NULLIF(BTRIM(parsed.duplicate_phone_groups), '')::bigint AS duplicate_phone_groups,
    NULLIF(BTRIM(parsed.invalid_load_statuses), '')::bigint AS invalid_load_statuses
  FROM data_payload
  CROSS JOIN XMLTABLE(
    '/table/row' PASSING payload
    COLUMNS
      profile_count text PATH 'profile_count',
      null_auth_links text PATH 'null_auth_links',
      dangling_auth_links text PATH 'dangling_auth_links',
      duplicate_auth_groups text PATH 'duplicate_auth_groups',
      invalid_phones text PATH 'invalid_phones',
      duplicate_phone_groups text PATH 'duplicate_phone_groups',
      invalid_load_statuses text PATH 'invalid_load_statuses'
  ) AS parsed
),
data_results AS (
  SELECT
    CASE WHEN profile_count IS NULL THEN 'WARN'
         WHEN null_auth_links = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
    'profile Auth links' AS check_name,
    CASE WHEN profile_count IS NULL
      THEN 'Could not test; required tables/columns are missing (see catalog checks).'
      ELSE format('%s profiles; %s have NULL auth_user_id.', profile_count, null_auth_links)
    END AS detail
  FROM data_counts
  UNION ALL
  SELECT CASE WHEN dangling_auth_links IS NULL THEN 'WARN'
              WHEN dangling_auth_links = 0 THEN 'PASS' ELSE 'FAIL' END,
    'profile Auth links resolve',
    COALESCE(format('%s profile Auth links do not resolve to auth.users.', dangling_auth_links),
      'Could not test because a required table or column is missing.')
  FROM data_counts
  UNION ALL
  SELECT CASE WHEN duplicate_auth_groups IS NULL THEN 'WARN'
              WHEN duplicate_auth_groups = 0 THEN 'PASS' ELSE 'FAIL' END,
    'duplicate Auth links',
    COALESCE(format('%s duplicate auth_user_id groups found.', duplicate_auth_groups),
      'Could not test because a required table or column is missing.')
  FROM data_counts
  UNION ALL
  SELECT CASE WHEN invalid_phones IS NULL THEN 'WARN'
              WHEN invalid_phones = 0 THEN 'PASS' ELSE 'FAIL' END,
    'invalid normalized phones',
    COALESCE(format('%s profiles do not normalize to exactly 10 digits.', invalid_phones),
      'Could not test because a required table or column is missing.')
  FROM data_counts
  UNION ALL
  SELECT CASE WHEN duplicate_phone_groups IS NULL THEN 'WARN'
              WHEN duplicate_phone_groups = 0 THEN 'PASS' ELSE 'FAIL' END,
    'duplicate normalized phones',
    COALESCE(format('%s normalized phone groups have duplicates.', duplicate_phone_groups),
      'Could not test because a required table or column is missing.')
  FROM data_counts
  UNION ALL
  SELECT CASE WHEN invalid_load_statuses IS NULL THEN 'WARN'
              WHEN invalid_load_statuses = 0 THEN 'PASS' ELSE 'FAIL' END,
    'unsupported load statuses',
    COALESCE(format('%s loads have a status outside available/assigned/in_transit/delivered.',
      invalid_load_statuses), 'Could not test because a required table or column is missing.')
  FROM data_counts
),
recruitment_data_query AS (
  SELECT CASE
    WHEN to_regclass('public.driver_recruitments') IS NULL THEN
      'SELECT NULL::bigint AS duplicate_groups'
    WHEN EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid =
      to_regclass('public.driver_recruitments') AND attname = 'load_id' AND NOT attisdropped)
      AND EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid =
      to_regclass('public.driver_recruitments') AND attname = 'driver_id' AND NOT attisdropped)
    THEN 'SELECT count(*)::bigint AS duplicate_groups FROM (
      SELECT load_id, driver_id FROM public.driver_recruitments
      GROUP BY load_id, driver_id HAVING count(*) > 1) duplicate_pairs'
    ELSE 'SELECT NULL::bigint AS duplicate_groups'
  END AS sql_text
),
recruitment_data_result AS (
  SELECT
    CASE WHEN duplicate_groups IS NULL
      THEN CASE WHEN to_regclass('public.driver_recruitments') IS NULL THEN 'INFO' ELSE 'WARN' END
      WHEN duplicate_groups = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
    'duplicate recruitment pairs' AS check_name,
    CASE WHEN duplicate_groups IS NULL
      THEN CASE WHEN to_regclass('public.driver_recruitments') IS NULL
        THEN 'Recruitment table will be created by the migration.'
        ELSE 'Could not test because an existing recruitment table lacks required pair columns.'
      END
      ELSE format('%s duplicate (load_id, driver_id) groups exist.', duplicate_groups)
    END AS detail
  FROM (
    SELECT NULLIF(BTRIM(parsed.duplicate_groups), '')::bigint AS duplicate_groups
    FROM query_to_xml(
      (SELECT sql_text FROM recruitment_data_query), true, false, ''
    ) AS q(payload)
    CROSS JOIN XMLTABLE(
      '/table/row' PASSING q.payload
      COLUMNS duplicate_groups text PATH 'duplicate_groups'
    ) parsed
  ) recruitment_data
),
extension_results AS (
  SELECT
    CASE WHEN to_regprocedure('auth.uid()') IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status,
    'Supabase auth.uid()' AS check_name,
    'Required by policies and security-definer RPC authorization.' AS detail
  UNION ALL
  SELECT
    CASE WHEN to_regprocedure('auth.jwt()') IS NOT NULL THEN 'PASS' ELSE 'FAIL' END,
    'Supabase auth.jwt()',
    'Required for trusted app_metadata administrator checks.'
  UNION ALL
  SELECT
    CASE WHEN to_regprocedure('pg_catalog.gen_random_uuid()') IS NOT NULL
      OR to_regprocedure('gen_random_uuid()') IS NOT NULL THEN 'PASS' ELSE 'FAIL' END,
    'gen_random_uuid()',
    'Required for the migration-created recruitment table primary key.'
),
password_dependency AS (
  SELECT
    CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'WARN' END AS status,
    'legacy users.password dependencies' AS check_name,
    CASE WHEN count(*) = 0
      THEN 'No catalog-tracked dependency on public.users.password found.'
      ELSE format('%s catalog-tracked dependencies exist; inspect before migration.', count(*))
    END AS detail
  FROM pg_depend d
  JOIN pg_attribute a
    ON a.attrelid = d.refobjid
   AND a.attnum = d.refobjsubid
   AND a.attname = 'password'
   AND NOT a.attisdropped
  WHERE d.refclassid = 'pg_class'::regclass
   AND d.refobjid = to_regclass('public.users')
   AND d.refobjsubid > 0
),
old_delete_rpc_dependency AS (
  SELECT
    CASE WHEN to_regprocedure('public.admin_delete_user_profile(uuid)') IS NULL
      THEN 'INFO'
      WHEN count(*) = 0 THEN 'PASS'
      ELSE 'WARN'
    END AS status,
    'old admin-delete RPC dependencies' AS check_name,
    CASE
      WHEN to_regprocedure('public.admin_delete_user_profile(uuid)') IS NULL
        THEN 'Old RPC is absent; nothing to drop.'
      WHEN count(*) = 0
        THEN 'No catalog-tracked dependent objects found.'
      ELSE format('%s catalog-tracked dependencies exist; DROP FUNCTION without CASCADE may stop the migration.',
        count(*))
    END AS detail
  FROM pg_depend
  WHERE refclassid = 'pg_proc'::regclass
    AND refobjid = to_regprocedure('public.admin_delete_user_profile(uuid)')
),
ratings_policy_results AS (
  SELECT
    CASE
      WHEN to_regclass('public.ratings') IS NULL THEN 'WARN'
      WHEN count(*) FILTER (
        WHERE qual ILIKE '%true%' OR with_check ILIKE '%true%'
      ) > 0 THEN 'FAIL'
      WHEN count(*) = 0 THEN 'WARN'
      ELSE 'WARN'
    END AS status,
    'ratings policy scope (not modified by this migration)' AS check_name,
    CASE
      WHEN to_regclass('public.ratings') IS NULL
        THEN 'Ratings table is absent; verify the frontend rating feature and schema separately.'
      WHEN count(*) FILTER (
        WHERE qual ILIKE '%true%' OR with_check ILIKE '%true%'
      ) > 0
        THEN format('%s existing ratings policies contain unconditional expressions; this migration does not replace them.',
          count(*) FILTER (WHERE qual ILIKE '%true%' OR with_check ILIKE '%true%'))
      WHEN count(*) = 0
        THEN 'No ratings policies found; this migration does not add ratings policies.'
      ELSE 'Existing ratings policies found; inspect them because this migration leaves them unchanged.'
    END AS detail
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'ratings'
)
SELECT status, check_name, detail FROM table_results
UNION ALL SELECT status, check_name, detail FROM column_results
UNION ALL SELECT status, check_name, detail FROM recruitment_results
UNION ALL SELECT status, check_name, detail FROM constraint_results
UNION ALL SELECT status, check_name, detail FROM index_name_results
UNION ALL SELECT status, check_name, detail FROM data_results
UNION ALL SELECT status, check_name, detail FROM recruitment_data_result
UNION ALL SELECT status, check_name, detail FROM extension_results
UNION ALL SELECT status, check_name, detail FROM password_dependency
UNION ALL SELECT status, check_name, detail FROM old_delete_rpc_dependency
UNION ALL SELECT status, check_name, detail FROM ratings_policy_results
ORDER BY status DESC, check_name;

COMMIT;
