import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

function readEnvFile() {
  const content = fs.readFileSync(".env", "utf8");
  const env = {};

  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (match) {
      env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
    }
  }
  return env;
}

const result = {
  adminProfilesFound: 0,
  successfullyUpdated: 0,
  verificationStatus: "not completed",
};

async function main() {
  let env;
  try {
    env = readEnvFile();
  } catch {
    throw new Error("Unable to read the root .env file.");
  }

  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Supabase URL or service-role key is missing from .env.");
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data: adminProfiles, error: profileError } = await supabase
    .from("users")
    .select("id, auth_user_id, role")
    .eq("role", "admin");

  if (profileError) {
    throw new Error("Unable to fetch admin profiles.");
  }

  result.adminProfilesFound = adminProfiles?.length ?? 0;
  if (result.adminProfilesFound !== 2) {
    throw new Error("Expected exactly two admin profiles; no updates were made.");
  }

  if (adminProfiles.some((profile) => !profile.auth_user_id)) {
    throw new Error("An admin profile is missing its Auth account link; no updates were made.");
  }

  const authUserIds = adminProfiles.map((profile) => profile.auth_user_id);
  if (new Set(authUserIds).size !== 2) {
    throw new Error("Both admin profiles point to the same Auth account; no updates were made.");
  }

  for (const profile of adminProfiles) {
    const { data: authData, error: getUserError } =
      await supabase.auth.admin.getUserById(profile.auth_user_id);
    if (getUserError || !authData.user) {
      throw new Error("Unable to fetch an admin Auth account.");
    }

    const appMetadata = authData.user.app_metadata ?? {};
    const { error: updateError } =
      await supabase.auth.admin.updateUserById(profile.auth_user_id, {
        app_metadata: {
          ...appMetadata,
          role: "admin",
        },
      });
    if (updateError) {
      throw new Error("Unable to update an admin Auth account.");
    }

    const { data: verifiedData, error: verifyError } =
      await supabase.auth.admin.getUserById(profile.auth_user_id);
    if (verifyError || verifiedData.user?.app_metadata?.role !== "admin") {
      throw new Error("An admin Auth account failed metadata verification.");
    }

    result.successfullyUpdated++;
  }

  result.verificationStatus = "passed";
}

main()
  .catch((error) => {
    result.verificationStatus = `failed: ${error.message}`;
    process.exitCode = 1;
  })
  .finally(() => {
    console.log(`Admin profiles found: ${result.adminProfilesFound}`);
    console.log(`Successfully updated: ${result.successfullyUpdated}`);
    console.log(`Verification status: ${result.verificationStatus}`);
  });
