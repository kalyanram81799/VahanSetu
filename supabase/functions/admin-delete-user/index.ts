import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function respond(status: number, body?: Record<string, unknown>) {
  return new Response(body ? JSON.stringify(body) : null, {
    status,
    headers: corsHeaders,
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return respond(204);
  if (request.method !== "POST") {
    return respond(405, { error: "Method not allowed." });
  }

  const authorization = request.headers.get("Authorization");
  const tokenMatch = authorization?.match(/^Bearer\s+(\S+)$/i);
  if (!tokenMatch) return respond(401, { error: "Authentication is required." });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return respond(400, { error: "A valid JSON request body is required." });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("targetProfileId" in body) ||
    typeof body.targetProfileId !== "string" ||
    !uuidPattern.test(body.targetProfileId)
  ) {
    return respond(400, { error: "A valid target profile ID is required." });
  }
  const targetProfileId = body.targetProfileId;

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Required Supabase Edge Function configuration is missing.");
    return respond(500, { error: "The deletion service is not configured." });
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data: callerData, error: callerError } =
      await callerClient.auth.getUser(tokenMatch[1]);
    const caller = callerData.user;
    if (callerError || !caller) {
      return respond(401, { error: "The access token is invalid or expired." });
    }
    if (caller.app_metadata?.role !== "admin") {
      return respond(403, { error: "Trusted administrator access is required." });
    }

    const { data: target, error: targetError } = await adminClient
      .from("users")
      .select("id, auth_user_id, role, full_name")
      .eq("id", targetProfileId)
      .maybeSingle();
    if (targetError) {
      console.error("Unable to load target profile for deletion.");
      return respond(500, { error: "The target profile could not be verified." });
    }
    if (!target) return respond(404, { error: "The target profile was not found." });
    if (target.role === "admin") {
      return respond(403, { error: "Administrator accounts cannot be deleted here." });
    }
    if (target.auth_user_id === caller.id) {
      return respond(403, { error: "Administrators cannot delete their own account." });
    }
    if (
      typeof target.auth_user_id !== "string" ||
      !uuidPattern.test(target.auth_user_id)
    ) {
      return respond(409, { error: "The target profile has no valid Auth account link." });
    }

    const { data: authTarget, error: authTargetError } =
      await adminClient.auth.admin.getUserById(target.auth_user_id);
    if (authTargetError || !authTarget.user) {
      return respond(409, { error: "The linked Auth account could not be verified." });
    }
    if (authTarget.user.app_metadata?.role === "admin") {
      return respond(403, { error: "Administrator Auth accounts cannot be deleted here." });
    }

    const { data: auditEntry, error: auditInsertError } = await adminClient
      .from("audit_logs")
      .insert({
        admin_id: caller.id,
        admin_name: "Administrator",
        action: "user_deletion_started",
        target_user_id: target.id,
        target_user_name: target.full_name || "Unknown user",
        details: "Permanent Auth account deletion initiated by an authorized administrator.",
      })
      .select("id")
      .single();
    if (auditInsertError || !auditEntry) {
      console.error("Unable to create the deletion audit entry.");
      return respond(500, { error: "Deletion could not proceed because audit logging failed." });
    }

    const { error: deletionError } = await adminClient.auth.admin.deleteUser(
      target.auth_user_id,
      false,
    );
    if (deletionError) {
      const { error: auditUpdateError } = await adminClient
        .from("audit_logs")
        .update({
          action: "user_deletion_failed",
          details: "Permanent Auth account deletion failed after authorization.",
        })
        .eq("id", auditEntry.id);
      if (auditUpdateError) {
        console.error("Unable to finalize the failed-deletion audit entry.");
      }
      return respond(502, { error: "The Auth account could not be deleted." });
    }

    const { data: remainingProfile, error: cascadeCheckError } = await adminClient
      .from("users")
      .select("id")
      .eq("id", target.id)
      .maybeSingle();
    if (cascadeCheckError || remainingProfile) {
      const { error: auditUpdateError } = await adminClient
        .from("audit_logs")
        .update({
          action: "user_deletion_cascade_failed",
          details: cascadeCheckError
            ? "Auth account deleted, but the linked profile cascade could not be verified."
            : "Auth account deleted, but the linked profile remains after the cascade.",
        })
        .eq("id", auditEntry.id);
      if (auditUpdateError) {
        console.error("Unable to finalize the cascade-failure audit entry.");
      }
      return respond(200, {
        success: true,
        authDeleted: true,
        profileRemoved: remainingProfile ? false : null,
        auditFinalized: !auditUpdateError,
        warning: cascadeCheckError
          ? "The Auth account was deleted, but profile removal could not be verified."
          : "The Auth account was deleted, but its profile remains.",
      });
    }

    const { error: auditUpdateError } = await adminClient
      .from("audit_logs")
      .update({
        action: "user_deleted",
        details: "Auth account permanently deleted; linked profile removed by foreign-key cascade.",
      })
      .eq("id", auditEntry.id);
    if (auditUpdateError) {
      console.error("Deletion succeeded, but the audit entry could not be finalized.");
      return respond(200, {
        success: true,
        auditFinalized: false,
        warning: "The account was deleted, but the audit status could not be finalized.",
      });
    }

    return respond(200, {
      success: true,
      authDeleted: true,
      profileRemoved: true,
      auditFinalized: true,
    });
  } catch {
    console.error("Unexpected admin-delete-user failure.");
    return respond(500, { error: "The deletion request could not be completed." });
  }
});
