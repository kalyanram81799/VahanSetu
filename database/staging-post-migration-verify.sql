-- Read-only verification for the Supabase profiles/loads/ratings migrations.
-- Run against isolated staging AFTER applying all migrations. This script
-- makes no database changes and does not verify Edge Function deployment.

BEGIN TRANSACTION READ ONLY;

WITH protected_tables(table_name) AS (
  VALUES
    ('users'),
    ('loads'),
    ('driver_recruitments'),
    ('audit_logs'),
    ('ratings')
),
expected_policies(table_name, policy_name, command_name) AS (
  VALUES
    ('users', 'users_select_self_or_admin', 'SELECT'),
    ('users', 'users_update_self_row', 'UPDATE'),
    ('loads', 'loads_select_authorized', 'SELECT'),
    ('driver_recruitments', 'recruitments_select_participants_or_admin', 'SELECT'),
    ('audit_logs', 'audit_logs_select_admin', 'SELECT'),
    ('ratings', 'ratings_select_related_or_admin', 'SELECT')
),
expected_rpcs(signature, function_name) AS (
  VALUES
    ('public.create_own_user_profile(text,text,text)', 'create_own_user_profile'),
    ('public.update_own_user_profile(jsonb)', 'update_own_user_profile'),
    ('public.submit_own_driver_profile(text,text,text,text,text,text,text)', 'submit_own_driver_profile'),
    ('public.submit_own_shipper_profile(text,text,text,text)', 'submit_own_shipper_profile'),
    ('public.update_own_driver_location(numeric,numeric)', 'update_own_driver_location'),
    ('public.list_active_driver_candidates()', 'list_active_driver_candidates'),
    ('public.get_assigned_driver_profiles(uuid[])', 'get_assigned_driver_profiles'),
    ('public.get_marketplace_shipper_profiles(uuid[])', 'get_marketplace_shipper_profiles'),
    ('public.get_assigned_shipper_profile(uuid)', 'get_assigned_shipper_profile'),
    ('public.get_load_customer_contact(uuid)', 'get_load_customer_contact'),
    ('public.create_own_load(numeric,numeric,numeric,numeric,numeric,numeric,text,text)', 'create_own_load'),
    ('public.invite_driver_to_load(uuid,uuid)', 'invite_driver_to_load'),
    ('public.accept_available_load(uuid)', 'accept_available_load'),
    ('public.start_own_load(uuid)', 'start_own_load'),
    ('public.deliver_own_load(uuid)', 'deliver_own_load'),
    ('public.shipper_mark_own_load_delivered(uuid)', 'shipper_mark_own_load_delivered'),
    ('public.release_own_assigned_load(uuid)', 'release_own_assigned_load'),
    ('public.cancel_own_available_load(uuid)', 'cancel_own_available_load'),
    ('public.admin_set_user_approval(uuid,text,text)', 'admin_set_user_approval'),
    ('public.submit_own_load_rating(uuid,integer,text)', 'submit_own_load_rating'),
    ('public.get_profile_rating_summaries(uuid[])', 'get_profile_rating_summaries')
),
table_rls_results AS (
  SELECT
    CASE WHEN c.relrowsecurity THEN 'PASS' ELSE 'FAIL' END AS status,
    'RLS public.' || pt.table_name AS check_name,
    CASE WHEN c.relrowsecurity THEN 'RLS enabled.' ELSE 'RLS is disabled.' END AS detail
  FROM protected_tables pt
  LEFT JOIN pg_class c ON c.oid = to_regclass(format('public.%I', pt.table_name))
),
policy_results AS (
  SELECT
    CASE WHEN p.policyname IS NULL THEN 'FAIL'
         WHEN p.cmd <> ep.command_name OR NOT ('authenticated' = ANY(p.roles)) THEN 'FAIL'
         WHEN p.qual ILIKE '%true%' OR p.with_check ILIKE '%true%' THEN 'FAIL'
         ELSE 'PASS' END AS status,
    format('policy public.%I.%I', ep.table_name, ep.policy_name) AS check_name,
    CASE
      WHEN p.policyname IS NULL THEN 'Expected policy is missing.'
      WHEN p.cmd <> ep.command_name OR NOT ('authenticated' = ANY(p.roles))
        THEN format('Unexpected command or roles. Command=%s Roles=%s', p.cmd, p.roles)
      WHEN p.qual ILIKE '%true%' OR p.with_check ILIKE '%true%'
        THEN format('Unexpected unconditional expression. USING=%s WITH CHECK=%s',
          COALESCE(p.qual, '<none>'), COALESCE(p.with_check, '<none>'))
      ELSE format('Present; USING=%s WITH CHECK=%s',
        COALESCE(p.qual, '<none>'), COALESCE(p.with_check, '<none>'))
    END AS detail
  FROM expected_policies ep
  LEFT JOIN pg_policies p
    ON p.schemaname = 'public'
   AND p.tablename = ep.table_name
   AND p.policyname = ep.policy_name
),
extra_policy_results AS (
  SELECT
    CASE
      WHEN p.permissive = 'PERMISSIVE' THEN 'FAIL'
      ELSE 'WARN'
    END AS status,
    format('unexpected policy public.%I.%I', p.tablename, p.policyname) AS check_name,
    format('Unexpected policy can broaden access. Permissive=%s USING=%s WITH CHECK=%s',
      p.permissive,
      COALESCE(p.qual, '<none>'), COALESCE(p.with_check, '<none>')) AS detail
  FROM pg_policies p
  JOIN protected_tables pt ON pt.table_name = p.tablename
  WHERE p.schemaname = 'public'
    AND NOT EXISTS (
      SELECT 1 FROM expected_policies ep
      WHERE ep.table_name = p.tablename AND ep.policy_name = p.policyname
    )
),
direct_write_results AS (
  SELECT
    CASE WHEN has_table_privilege(role_name, format('public.%I', table_name), privilege)
      OR CASE WHEN privilege IN ('INSERT', 'UPDATE')
        THEN has_any_column_privilege(role_name, format('public.%I', table_name), privilege)
        ELSE false
      END
      THEN 'FAIL' ELSE 'PASS' END AS status,
    format('direct %s privilege for %s on public.%s',
      privilege, role_name, table_name) AS check_name,
    CASE WHEN has_table_privilege(role_name, format('public.%I', table_name), privilege)
      OR CASE WHEN privilege IN ('INSERT', 'UPDATE')
        THEN has_any_column_privilege(role_name, format('public.%I', table_name), privilege)
        ELSE false
      END
      THEN 'Direct table or column write privilege is effective.'
      ELSE 'No effective table-level or column-level privilege.'
    END AS detail
  FROM protected_tables
  CROSS JOIN (VALUES ('anon'), ('authenticated')) roles(role_name)
  CROSS JOIN (VALUES ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) privileges(privilege)
),
auth_fk_result AS (
  SELECT
    CASE WHEN EXISTS (
      SELECT 1
      FROM pg_constraint fk
      WHERE fk.contype = 'f'
        AND fk.conrelid = to_regclass('public.users')
        AND fk.confrelid = to_regclass('auth.users')
        AND fk.conkey = ARRAY[
          (SELECT attnum FROM pg_attribute WHERE attrelid = to_regclass('public.users')
            AND attname = 'auth_user_id' AND NOT attisdropped)
        ]::smallint[]
        AND fk.confkey = ARRAY[
          (SELECT attnum FROM pg_attribute WHERE attrelid = to_regclass('auth.users')
            AND attname = 'id' AND NOT attisdropped)
        ]::smallint[]
        AND fk.confdeltype = 'c'
        AND fk.convalidated
    ) THEN 'PASS' ELSE 'FAIL' END AS status,
    'Auth profile foreign key cascade' AS check_name,
    'public.users.auth_user_id must reference auth.users.id with ON DELETE CASCADE and be validated.' AS detail
),
password_result AS (
  SELECT
    CASE WHEN NOT EXISTS (
      SELECT 1 FROM pg_attribute
      WHERE attrelid = to_regclass('public.users')
        AND attname = 'password'
        AND attnum > 0
        AND NOT attisdropped
    ) THEN 'PASS' ELSE 'FAIL' END AS status,
    'legacy password column' AS check_name,
    'public.users.password must be absent; authentication passwords belong to Supabase Auth.' AS detail
),
index_results AS (
  SELECT
    CASE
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
    'unique index ' || expected.index_name AS check_name,
    COALESCE(pg_get_indexdef(idx.indexrelid), 'Expected unique index is missing.') AS detail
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
status_constraint_result AS (
  SELECT
    CASE WHEN EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = to_regclass('public.loads')
        AND conname = 'loads_status_security_check'
        AND contype = 'c'
        AND convalidated
    ) THEN 'PASS' ELSE 'FAIL' END AS status,
    'load status constraint' AS check_name,
    'loads_status_security_check must be a validated check constraint.' AS detail
),
rpc_results AS (
  SELECT
    CASE
      WHEN fn.oid IS NULL THEN 'FAIL'
      WHEN NOT fn.prosecdef THEN 'FAIL'
      WHEN NOT has_function_privilege('authenticated', fn.oid, 'EXECUTE') THEN 'FAIL'
      WHEN has_function_privilege('anon', fn.oid, 'EXECUTE')
        OR EXISTS (
          SELECT 1
          FROM aclexplode(COALESCE(fn.proacl, acldefault('f', fn.proowner))) acl
          WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
        ) THEN 'FAIL'
      WHEN NOT EXISTS (
        SELECT 1 FROM unnest(COALESCE(fn.proconfig, ARRAY[]::text[])) AS setting
        WHERE setting = 'search_path=pg_catalog, public, auth'
      ) THEN 'FAIL'
      ELSE 'PASS'
    END AS status,
    'RPC ' || er.signature AS check_name,
    CASE
      WHEN fn.oid IS NULL THEN 'Function is missing.'
      WHEN NOT fn.prosecdef THEN 'Function is not SECURITY DEFINER.'
      WHEN NOT has_function_privilege('authenticated', fn.oid, 'EXECUTE')
        THEN 'authenticated lacks EXECUTE.'
      WHEN has_function_privilege('anon', fn.oid, 'EXECUTE')
        OR EXISTS (
          SELECT 1
          FROM aclexplode(COALESCE(fn.proacl, acldefault('f', fn.proowner))) acl
          WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
        )
        THEN 'anon or PUBLIC has EXECUTE.'
      WHEN NOT EXISTS (
        SELECT 1 FROM unnest(COALESCE(fn.proconfig, ARRAY[]::text[])) AS setting
        WHERE setting = 'search_path=pg_catalog, public, auth'
      ) THEN 'Fixed search_path is missing or differs from the migration setting.'
      ELSE 'Present with SECURITY DEFINER, expected search_path and authenticated-only EXECUTE.'
    END AS detail
  FROM expected_rpcs er
  LEFT JOIN pg_proc fn ON fn.oid = to_regprocedure(er.signature)
),
admin_auth_results AS (
  SELECT
    CASE WHEN EXISTS (
      SELECT 1
      FROM pg_proc fn
      WHERE fn.oid = to_regprocedure('public.admin_set_user_approval(uuid,text,text)')
        AND pg_get_functiondef(fn.oid) ILIKE '%app_metadata%'
        AND pg_get_functiondef(fn.oid) ILIKE '%auth.jwt()%'
        AND pg_get_functiondef(fn.oid) NOT ILIKE '%user_metadata%'
    ) AND EXISTS (
      SELECT 1
      FROM pg_proc fn
      WHERE fn.oid = to_regprocedure('public.get_profile_rating_summaries(uuid[])')
        AND pg_get_functiondef(fn.oid) ILIKE '%app_metadata%'
        AND pg_get_functiondef(fn.oid) ILIKE '%auth.jwt()%'
        AND pg_get_functiondef(fn.oid) NOT ILIKE '%user_metadata%'
    ) AND (
      SELECT count(*) = 5
      FROM pg_policies
      WHERE schemaname = 'public'
        AND policyname IN ('users_select_self_or_admin', 'loads_select_authorized',
          'recruitments_select_participants_or_admin', 'audit_logs_select_admin',
          'ratings_select_related_or_admin')
        AND qual ILIKE '%app_metadata%'
        AND qual ILIKE '%auth.jwt()%'
        AND qual NOT ILIKE '%user_metadata%'
    ) THEN 'PASS' ELSE 'FAIL' END AS status,
    'trusted administrator authorization' AS check_name,
    'Admin RPC and admin policies must use trusted auth.jwt() app_metadata, never user_metadata.' AS detail
),
profile_link_results AS (
  SELECT
    CASE WHEN count(*) FILTER (WHERE auth_user_id IS NULL) = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
    'profile Auth links after migration' AS check_name,
    format('%s profiles; %s have NULL Auth links; expected staging baseline is 0 profiles and 0 Auth users.',
      count(*), count(*) FILTER (WHERE auth_user_id IS NULL)) AS detail
  FROM public.users
  UNION ALL
  SELECT
    CASE WHEN dangling.dangling_count + duplicated.duplicate_count = 0
      THEN 'PASS' ELSE 'FAIL' END,
    'profile Auth links resolve uniquely',
    format('%s Auth links are dangling and %s Auth IDs are linked more than once.',
      dangling.dangling_count, duplicated.duplicate_count)
  FROM (
    SELECT count(*) AS dangling_count
    FROM public.users u LEFT JOIN auth.users au ON au.id = u.auth_user_id
    WHERE u.auth_user_id IS NOT NULL AND au.id IS NULL
  ) dangling
  CROSS JOIN (
    SELECT count(*) AS duplicate_count FROM (
        SELECT auth_user_id FROM public.users
        GROUP BY auth_user_id HAVING count(*) > 1
    ) duplicate_auth_ids
  ) duplicated
),
legacy_delete_rpc_result AS (
  SELECT
    CASE WHEN to_regprocedure('public.admin_delete_user_profile(uuid)') IS NULL
      THEN 'PASS' ELSE 'FAIL' END AS status,
    'profile-only admin deletion RPC' AS check_name,
    'admin_delete_user_profile(uuid) must be absent; permanent deletion is performed by the Edge Function.' AS detail
),
data_counts AS (
  SELECT
    'INFO'::text AS status,
    'staging profile/Auth counts'::text AS check_name,
    format('public.users=%s; auth.users=%s. Compare with the recorded pre-migration staging baseline.',
      (SELECT count(*) FROM public.users),
      (SELECT count(*) FROM auth.users)) AS detail
),
ratings_read_privilege_result AS (
  SELECT
    CASE
      WHEN to_regclass('public.ratings') IS NULL THEN 'FAIL'
      WHEN (
        SELECT count(*) = 7
        FROM (VALUES
          ('id'), ('load_id'), ('driver_id'), ('shipper_id'),
          ('rating'), ('comment'), ('created_at')
        ) AS expected(column_name)
        WHERE has_column_privilege(
          'authenticated', 'public.ratings', expected.column_name, 'SELECT'
        )
      )
      AND NOT has_table_privilege('anon', 'public.ratings', 'SELECT')
      AND NOT has_table_privilege('authenticated', 'public.ratings', 'SELECT')
      AND NOT EXISTS (
        SELECT 1
        FROM (VALUES
          ('id'), ('load_id'), ('driver_id'), ('shipper_id'),
          ('rating'), ('comment'), ('created_at')
        ) AS client_columns(column_name)
        WHERE has_column_privilege(
          'anon', 'public.ratings', client_columns.column_name, 'SELECT'
        )
      )
      THEN 'PASS' ELSE 'FAIL' END AS status,
    'ratings read privileges' AS check_name,
    'authenticated must have SELECT only on the seven rating columns; anon and table-wide SELECT must remain revoked.' AS detail
),
ratings_unique_load_result AS (
  SELECT
    CASE WHEN EXISTS (
      SELECT 1
      FROM pg_index i
      WHERE i.indrelid = to_regclass('public.ratings')
        AND i.indisunique
        AND i.indisvalid
        AND i.indislive
        AND i.indnkeyatts = 1
        AND i.indkey[0] = (
          SELECT a.attnum
          FROM pg_attribute a
          WHERE a.attrelid = to_regclass('public.ratings')
            AND a.attname = 'load_id'
            AND a.attnum > 0
            AND NOT a.attisdropped
        )
        AND i.indpred IS NULL
        AND i.indexprs IS NULL
    ) THEN 'PASS' ELSE 'FAIL' END AS status,
    'one rating per load' AS check_name,
    'A valid, non-partial unique index must enforce uniqueness on public.ratings(load_id).' AS detail
),
ratings_row_integrity_result AS (
  SELECT
    CASE WHEN NOT EXISTS (
      SELECT 1
      FROM public.ratings r
      LEFT JOIN public.loads l ON l.id = r.load_id
      WHERE l.id IS NULL
         OR r.shipper_id IS DISTINCT FROM l.shipper_id
         OR r.driver_id IS DISTINCT FROM l.driver_id
         OR l.status IS DISTINCT FROM 'delivered'
    ) THEN 'PASS' ELSE 'FAIL' END AS status,
    'rating owner and completed load' AS check_name,
    'Existing ratings must match their load shipper and driver and refer to delivered loads.' AS detail
),
ratings_score_check_result AS (
  SELECT
    CASE WHEN EXISTS (
      SELECT 1
      FROM pg_constraint c
      WHERE c.conrelid = to_regclass('public.ratings')
        AND c.contype = 'c'
        AND c.convalidated
        AND pg_get_constraintdef(c.oid) ILIKE '%rating >= 1%'
        AND pg_get_constraintdef(c.oid) ILIKE '%rating <= 5%'
    ) THEN 'PASS' ELSE 'FAIL' END AS status,
    'rating score range' AS check_name,
    'A validated constraint must limit ratings to 1 through 5.' AS detail
),
ratings_contact_columns_result AS (
  SELECT
    CASE WHEN NOT EXISTS (
      SELECT 1
      FROM pg_attribute a
      WHERE a.attrelid = to_regclass('public.ratings')
        AND a.attnum > 0
        AND NOT a.attisdropped
        AND a.attname NOT IN (
          'id', 'load_id', 'driver_id', 'shipper_id',
          'rating', 'comment', 'created_at'
        )
    ) THEN 'PASS' ELSE 'FAIL' END AS status,
    'ratings contain no extra or contact columns' AS check_name,
    'Only the reviewed rating fields may be exposed; no customer contact columns are allowed.' AS detail
),
ratings_policy_scope_result AS (
  SELECT
    CASE WHEN EXISTS (
      SELECT 1
      FROM pg_policies p
      WHERE p.schemaname = 'public'
        AND p.tablename = 'ratings'
        AND p.policyname = 'ratings_select_related_or_admin'
        AND p.cmd = 'SELECT'
        AND p.permissive = 'PERMISSIVE'
        AND p.qual ILIKE '%auth.uid()%'
        AND p.qual ILIKE '%auth.jwt()%'
        AND p.qual ILIKE '%app_metadata%'
        AND p.qual ILIKE '%coalesce%'
        AND p.qual ILIKE '%false%'
        AND p.qual ILIKE '%admin%'
        AND p.qual ILIKE '%u.role = ''shipper''%'
        AND p.qual ILIKE '%u.role = ''driver''%'
        AND p.qual ILIKE '%approval_status%'
        AND p.qual ILIKE '%license_status%'
        AND p.qual NOT ILIKE '%user_metadata%'
        AND p.with_check IS NULL
        AND regexp_replace(
          regexp_replace(
            regexp_replace(
              regexp_replace(lower(p.qual), '::text', '', 'g'),
              '\mpublic\.', '', 'g'
            ),
            '\mratings\.', '', 'g'
          ),
          '[[:space:]()]', '', 'g'
        ) = 'coalesceauth.jwt->''app_metadata''->>''role''=''admin'',falseorexistsselect1fromusersuwhereu.auth_user_id=auth.uidandu.role=''shipper''andu.approval_status=''active''andu.id=shipper_idorexistsselect1fromusersuwhereu.auth_user_id=auth.uidandu.role=''driver''andu.approval_status=''active''andu.license_status=''approved''andu.id=driver_id'
        AND (
          SELECT count(*)
          FROM regexp_matches(lower(p.qual), '\mor\M', 'g')
        ) = 2
        AND (
          SELECT count(*)
          FROM regexp_matches(lower(p.qual), '\mand\M', 'g')
        ) = 7
        AND (
          SELECT count(*)
          FROM regexp_matches(lower(p.qual), '\mexists\M', 'g')
        ) = 2
    ) THEN 'PASS' ELSE 'FAIL' END AS status,
    'ratings row access scope' AS check_name,
    'Review rows must be limited to related profiles or administrators identified by trusted app_metadata.' AS detail
),
rating_submission_expected AS (
  SELECT lower(regexp_replace(
    btrim($rating_submit_body$
      DECLARE
        v_shipper_id UUID;
        v_driver_id UUID;
        v_rating_id UUID;
      BEGIN
        IF auth.uid() IS NULL THEN
          RAISE EXCEPTION 'Authentication is required to submit a rating.';
        END IF;

        SELECT u.id
        INTO v_shipper_id
        FROM public.users u
        WHERE u.auth_user_id = auth.uid()
          AND u.role = 'shipper'
          AND u.approval_status = 'active'
        FOR SHARE;

        IF v_shipper_id IS NULL THEN
          RAISE EXCEPTION 'An active authenticated shipper profile is required.';
        END IF;

        IF p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 THEN
          RAISE EXCEPTION 'Rating must be between 1 and 5.';
        END IF;

        SELECT l.driver_id
        INTO v_driver_id
        FROM public.loads l
        WHERE l.id = p_load_id
          AND l.shipper_id = v_shipper_id
          AND l.status = 'delivered'
          AND l.driver_id IS NOT NULL
        FOR UPDATE;

        IF NOT FOUND THEN
          RAISE EXCEPTION
            'Only the shipper who owns a completed load with an assigned driver can rate it.';
        END IF;

        INSERT INTO public.ratings (load_id, driver_id, shipper_id, rating, comment)
        VALUES (
          p_load_id,
          v_driver_id,
          v_shipper_id,
          p_rating,
          NULLIF(trim(p_comment), '')
        )
        RETURNING id INTO v_rating_id;

        RETURN v_rating_id;
      EXCEPTION
        WHEN unique_violation THEN
          RAISE EXCEPTION 'A rating already exists for this load.'
            USING ERRCODE = '23505';
      END
      $rating_submit_body$),
    '[[:space:]]+', ' ', 'g'
  )) AS normalized_body
),
rating_submission_definition AS (
  SELECT
    fn.oid,
    fn.prosecdef,
    fn.prosrc,
    pg_get_functiondef(fn.oid) AS function_definition,
    lower(regexp_replace(
      btrim(fn.prosrc),
      '[[:space:]]+', ' ', 'g'
    )) AS normalized_body
  FROM (SELECT to_regprocedure(
    'public.submit_own_load_rating(uuid,integer,text)'
  ) AS function_oid) expected
  LEFT JOIN pg_proc fn ON fn.oid = expected.function_oid
),
rating_submission_body_comparison AS (
  SELECT
    d.*,
    expected.normalized_body AS expected_body,
    (
      SELECT min(positions.position)
      FROM generate_series(
        1,
        GREATEST(
          COALESCE(length(d.normalized_body), 0),
          length(expected.normalized_body)
        )
      ) AS positions(position)
      WHERE substr(COALESCE(d.normalized_body, ''), positions.position, 1)
        IS DISTINCT FROM substr(expected.normalized_body, positions.position, 1)
    ) AS first_differing_position
  FROM rating_submission_definition d
  CROSS JOIN rating_submission_expected expected
),
rating_submission_check_results AS (
  SELECT
    CASE WHEN checks.passed THEN 'PASS' ELSE 'FAIL' END AS status,
    'rating submission: ' || checks.check_name AS check_name,
    checks.detail AS detail
  FROM rating_submission_body_comparison d
  CROSS JOIN LATERAL (VALUES
    (
      'function exists',
      d.oid IS NOT NULL,
      'The exact public.submit_own_load_rating(uuid,integer,text) signature must exist.'
    ),
    (
      'SECURITY DEFINER',
      COALESCE(d.prosecdef, FALSE),
      'The function must remain SECURITY DEFINER.'
    ),
    (
      'authenticated caller required',
      COALESCE(d.function_definition ILIKE '%auth.uid() IS NULL%', FALSE),
      'The function must reject calls without auth.uid().'
    ),
    (
      'shipper derived from auth.uid()',
      COALESCE(
        d.function_definition ILIKE '%u.auth_user_id = auth.uid()%'
        AND d.function_definition ILIKE '%INTO v_shipper_id%',
        FALSE
      ),
      'The shipper profile ID must be selected through the caller Auth ID.'
    ),
    (
      'active shipper required',
      COALESCE(
        d.function_definition ILIKE '%u.role = ''shipper''%'
        AND d.function_definition ILIKE '%u.approval_status = ''active''%',
        FALSE
      ),
      'The caller profile must have shipper role and active approval status.'
    ),
    (
      'load ownership enforced',
      COALESCE(
        d.function_definition ILIKE '%l.id = p_load_id%'
        AND d.function_definition ILIKE '%l.shipper_id = v_shipper_id%',
        FALSE
      ),
      'The selected load must be the requested load owned by the derived shipper.'
    ),
    (
      'delivered load required',
      COALESCE(d.function_definition ILIKE '%l.status = ''delivered''%', FALSE),
      'The selected load must have delivered status.'
    ),
    (
      'assigned driver required',
      COALESCE(d.function_definition ILIKE '%l.driver_id IS NOT NULL%', FALSE),
      'The selected load must have an assigned driver.'
    ),
    (
      'driver derived from load',
      COALESCE(
        d.function_definition ILIKE '%SELECT l.driver_id%'
        AND d.function_definition ILIKE '%INTO v_driver_id%',
        FALSE
      ),
      'The driver ID must be read from the selected load.'
    ),
    (
      'insert uses derived identities',
      COALESCE(
        d.function_definition ILIKE '%INSERT INTO public.ratings%'
        AND d.function_definition ILIKE '%v_driver_id%'
        AND d.function_definition ILIKE '%v_shipper_id%',
        FALSE
      ),
      'The rating insert must use the derived driver and shipper IDs.'
    ),
    (
      'load row locked during submission',
      COALESCE(d.function_definition ILIKE '%FOR UPDATE%', FALSE),
      'The selected load must be locked while the rating is submitted.'
    ),
    (
      'score bounds enforced',
      COALESCE(
        d.function_definition ILIKE '%p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5%',
        FALSE
      ),
      'The function must reject NULL scores and scores outside 1 through 5.'
    ),
    (
      'rating ID returned',
      COALESCE(
        d.function_definition ILIKE '%RETURNING id INTO v_rating_id%'
        AND d.function_definition ILIKE '%RETURN v_rating_id%',
        FALSE
      ),
      'The function must return the inserted rating ID.'
    ),
    (
      'expected OR-token count',
      (SELECT count(*) FROM regexp_matches(lower(d.prosrc), '\mor\M', 'g')) = 1,
      format(
        'Found %s OR tokens in pg_proc.prosrc; expected 1 for the score guard.',
        (SELECT count(*) FROM regexp_matches(lower(d.prosrc), '\mor\M', 'g'))
      )
    ),
    (
      'expected AND-token count',
      (SELECT count(*) FROM regexp_matches(lower(d.prosrc), '\mand\M', 'g')) = 7,
      format(
        'Found %s AND tokens in pg_proc.prosrc; expected 7, including BETWEEN 1 AND 5.',
        (SELECT count(*) FROM regexp_matches(lower(d.prosrc), '\mand\M', 'g'))
      )
    ),
    (
      'normalized body matches migration',
      d.normalized_body = d.expected_body,
      CASE WHEN d.normalized_body = d.expected_body THEN
        'The whitespace-normalized live pg_proc.prosrc matches the migration body.'
      ELSE format(
        'Normalized bodies differ; lengths live=%s expected=%s; first differing position=%s; live excerpt=%s; expected excerpt=%s.',
        COALESCE(length(d.normalized_body), 0),
        length(d.expected_body),
        d.first_differing_position,
        substring(
          COALESCE(d.normalized_body, '')
          FROM GREATEST(COALESCE(d.first_differing_position, 1) - 30, 1)
          FOR 80
        ),
        substring(
          d.expected_body
          FROM GREATEST(COALESCE(d.first_differing_position, 1) - 30, 1)
          FOR 80
        )
      )
      END
    )
  ) AS checks(check_name, passed, detail)
),
rating_summary_logic_result AS (
  SELECT
    CASE
      WHEN fn.oid IS NULL THEN 'FAIL'
      WHEN pg_get_functiondef(fn.oid) ILIKE '%auth.uid()%'
      AND pg_get_functiondef(fn.oid) ILIKE '%app_metadata%'
      AND pg_get_functiondef(fn.oid) ILIKE '%auth.jwt()%'
      AND pg_get_functiondef(fn.oid) ILIKE '%u.role = ''shipper''%'
      AND pg_get_functiondef(fn.oid) ILIKE '%u.role = ''driver''%'
      AND pg_get_functiondef(fn.oid) ILIKE '%approval_status = ''active''%'
      AND pg_get_functiondef(fn.oid) ILIKE '%license_status = ''approved''%'
      AND pg_get_functiondef(fn.oid) NOT ILIKE '%user_metadata%'
      AND pg_get_functiondef(fn.oid) ILIKE '%r.driver_id = ANY%'
      AND pg_get_functiondef(fn.oid) NOT ILIKE '%r.shipper_id%'
      AND pg_get_functiondef(fn.oid) ILIKE '%GROUP BY r.driver_id%'
      AND (
        SELECT count(*)
        FROM regexp_matches(lower(fn.prosrc), '\mor\M', 'g')
      ) = 1
      AND (
        SELECT count(*)
        FROM regexp_matches(lower(fn.prosrc), '\mand\M', 'g')
      ) = 5
      AND (
        SELECT count(*)
        FROM regexp_matches(lower(fn.prosrc), '\mreturn query\M', 'g')
      ) = 1
      AND lower(regexp_replace(btrim(fn.prosrc), '[[:space:]]+', ' ', 'g'))
        = lower(regexp_replace(btrim($rating_summary_body$
          BEGIN
            IF auth.uid() IS NULL THEN
              RAISE EXCEPTION 'Authentication is required to view rating summaries.';
            END IF;

            IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', FALSE) IS NOT TRUE
              AND NOT EXISTS (
                SELECT 1
                FROM public.users u
                WHERE u.auth_user_id = auth.uid()
                  AND (
                    (u.role = 'shipper' AND u.approval_status = 'active')
                    OR (
                      u.role = 'driver'
                      AND u.approval_status = 'active'
                      AND u.license_status = 'approved'
                    )
                  )
              )
            THEN
              RAISE EXCEPTION
                'An active authenticated marketplace profile is required to view rating summaries.';
            END IF;

            RETURN QUERY
            SELECT r.driver_id, round(avg(r.rating)::NUMERIC, 1), count(*)::BIGINT
            FROM public.ratings r
            WHERE r.driver_id = ANY(COALESCE(p_driver_ids, ARRAY[]::UUID[]))
            GROUP BY r.driver_id;
          END
          $rating_summary_body$), '[[:space:]]+', ' ', 'g'))
      AND pg_get_function_result(fn.oid)
        = 'TABLE(profile_id uuid, average_rating numeric, rating_count bigint)'
      THEN 'PASS' ELSE 'FAIL' END AS status,
    'rating summary RPC scope' AS check_name,
    'The summary RPC must require an active authenticated profile or trusted admin and return only driver ID, average, and count.' AS detail
  FROM (SELECT to_regprocedure(
    'public.get_profile_rating_summaries(uuid[])'
  ) AS function_oid) expected
  LEFT JOIN pg_proc fn ON fn.oid = expected.function_oid
)
SELECT status, check_name, detail FROM table_rls_results
UNION ALL SELECT status, check_name, detail FROM policy_results
UNION ALL SELECT status, check_name, detail FROM extra_policy_results
UNION ALL SELECT status, check_name, detail FROM direct_write_results
UNION ALL SELECT status, check_name, detail FROM auth_fk_result
UNION ALL SELECT status, check_name, detail FROM password_result
UNION ALL SELECT status, check_name, detail FROM index_results
UNION ALL SELECT status, check_name, detail FROM status_constraint_result
UNION ALL SELECT status, check_name, detail FROM rpc_results
UNION ALL SELECT status, check_name, detail FROM admin_auth_results
UNION ALL SELECT status, check_name, detail FROM profile_link_results
UNION ALL SELECT status, check_name, detail FROM legacy_delete_rpc_result
UNION ALL SELECT status, check_name, detail FROM data_counts
UNION ALL SELECT status, check_name, detail FROM ratings_read_privilege_result
UNION ALL SELECT status, check_name, detail FROM ratings_unique_load_result
UNION ALL SELECT status, check_name, detail FROM ratings_row_integrity_result
UNION ALL SELECT status, check_name, detail FROM ratings_score_check_result
UNION ALL SELECT status, check_name, detail FROM ratings_contact_columns_result
UNION ALL SELECT status, check_name, detail FROM ratings_policy_scope_result
UNION ALL SELECT status, check_name, detail FROM rating_submission_check_results
UNION ALL SELECT status, check_name, detail FROM rating_summary_logic_result
ORDER BY status DESC, check_name;

COMMIT;
