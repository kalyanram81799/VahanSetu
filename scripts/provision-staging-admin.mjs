import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { createClient } from "@supabase/supabase-js";

const STAGING_PROJECT_ID = "gllqvmxhczyuynklfrzs";
const STAGING_URL = `https://${STAGING_PROJECT_ID}.supabase.co`;
const PAGE_SIZE = 1000;

class ProvisioningError extends Error {}

function normalizePhone(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  return digits.length === 10 ? digits : null;
}

function readConfiguration() {
  const configuredUrl = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const password = process.env.STAGING_ADMIN_PASSWORD;

  if (!configuredUrl || !serviceRoleKey || !password) {
    throw new ProvisioningError(
      "SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and STAGING_ADMIN_PASSWORD must be set in the local process environment.",
    );
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(configuredUrl);
  } catch {
    throw new ProvisioningError("SUPABASE_URL is invalid.");
  }

  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.hostname !== `${STAGING_PROJECT_ID}.supabase.co` ||
    parsedUrl.port ||
    parsedUrl.pathname !== "/" ||
    parsedUrl.search ||
    parsedUrl.hash ||
    parsedUrl.username ||
    parsedUrl.password
  ) {
    throw new ProvisioningError(
      `Refusing to run: SUPABASE_URL must be exactly ${STAGING_URL}.`,
    );
  }

  if (password.length < 12) {
    throw new ProvisioningError(
      "STAGING_ADMIN_PASSWORD must be at least 12 characters.",
    );
  }

  return { serviceRoleKey, password };
}

async function promptForAdminDetails() {
  const readline = createInterface({ input: stdin, output: stdout });
  try {
    const fullName = (await readline.question("Administrator full name: ")).trim();
    if (fullName.length < 1 || fullName.length > 120) {
      throw new ProvisioningError(
        "Full name must be between 1 and 120 characters.",
      );
    }

    const phoneInput = await readline.question(
      "Administrator phone (10 digits, optional +91 prefix): ",
    );
    const phone = normalizePhone(phoneInput);
    if (!phone) {
      throw new ProvisioningError(
        "Phone must normalize to exactly 10 digits.",
      );
    }

    const confirmation = await readline.question(
      `Type PROVISION ${STAGING_PROJECT_ID} to continue: `,
    );
    if (confirmation !== `PROVISION ${STAGING_PROJECT_ID}`) {
      throw new ProvisioningError("Provisioning was not confirmed.");
    }

    return { fullName, phone };
  } finally {
    readline.close();
  }
}

async function inspectAuthUsers(supabase, phone, email, excludedUserId = null) {
  let page = 1;
  let adminExists = false;
  let phoneExists = false;
  let matchingUserId = null;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: PAGE_SIZE,
    });
    if (error || !data) {
      throw new ProvisioningError(
        "Unable to inspect staging Auth users; no provisioning was attempted.",
      );
    }

    for (const user of data.users) {
      if (user.id === excludedUserId) continue;

      if (user.app_metadata?.role === "admin") {
        adminExists = true;
      }

      const emailMatches =
        user.email?.toLowerCase() === email.toLowerCase();
      const authPhoneMatches = normalizePhone(user.phone) === phone;
      const metadataPhoneMatches =
        normalizePhone(user.user_metadata?.phone) === phone;

      if (emailMatches || authPhoneMatches || metadataPhoneMatches) {
        phoneExists = true;
        matchingUserId ??= user.id;
      }
    }

    if (data.users.length < PAGE_SIZE) break;
    page += 1;
  }

  return { adminExists, phoneExists, matchingUserId };
}

async function inspectProfiles(supabase, phone) {
  let offset = 0;
  let adminExists = false;
  let phoneExists = false;

  while (true) {
    const { data, error } = await supabase
      .from("users")
      .select("id, role, phone")
      .range(offset, offset + PAGE_SIZE - 1);
    if (error || !data) {
      throw new ProvisioningError(
        "Unable to inspect staging user profiles; no provisioning was attempted.",
      );
    }

    for (const profile of data) {
      if (profile.role === "admin") {
        adminExists = true;
      }
      if (normalizePhone(profile.phone) === phone) {
        phoneExists = true;
      }
    }

    if (data.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  return { adminExists, phoneExists };
}

async function assertNoConflicts(supabase, phone, email, excludedUserId = null) {
  const [authState, profileState] = await Promise.all([
    inspectAuthUsers(supabase, phone, email, excludedUserId),
    inspectProfiles(supabase, phone),
  ]);

  if (authState.adminExists || profileState.adminExists) {
    throw new ProvisioningError(
      "An administrator already exists in staging; no new administrator was created.",
    );
  }
  if (authState.phoneExists || profileState.phoneExists) {
    throw new ProvisioningError(
      "This phone already exists in staging Auth or public.users; no account was created.",
    );
  }
}

async function findProfileByAuthId(supabase, authUserId) {
  return supabase
    .from("users")
    .select("id, auth_user_id, role, phone, full_name, approval_status")
    .eq("auth_user_id", authUserId)
    .maybeSingle();
}

function isExpectedProfile(profile, authUserId, phone, fullName) {
  return (
    profile.auth_user_id === authUserId &&
    profile.role === "admin" &&
    profile.phone === phone &&
    profile.full_name === fullName &&
    profile.approval_status === "active"
  );
}

async function main() {
  let authUserId = null;
  let authCreatedByThisRun = false;
  let authStatus = "not created";
  let profileStatus = "not attempted";
  let cleanupStatus = "not needed";
  let profileId = null;
  let profileInsertAttempted = false;
  let profileOutcomeUnknown = false;
  let authCreateAttempted = false;
  let provisioningSucceeded = false;
  let targetUrlVerified = false;
  let failureMessage = null;
  let supabase = null;
  let adminDetails = null;
  let email = null;
  let password = null;

  try {
    const configuration = readConfiguration();
    targetUrlVerified = true;
    password = configuration.password;
    supabase = createClient(STAGING_URL, configuration.serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    adminDetails = await promptForAdminDetails();
    email = `${adminDetails.phone}@phone-auth.invalid`;

    await assertNoConflicts(supabase, adminDetails.phone, email);

    authCreateAttempted = true;
    authStatus = "creation outcome unknown until verified";
    const { data: authData, error: authError } =
      await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { role: "admin" },
        user_metadata: {
          full_name: adminDetails.fullName,
          phone: adminDetails.phone,
        },
      });

    if (authError || !authData.user) {
      const authState = await inspectAuthUsers(
        supabase,
        adminDetails.phone,
        email,
      );
      if (authState.matchingUserId) {
        authUserId = authState.matchingUserId;
        authStatus = "unknown; matching Auth account found";
      } else {
        authStatus = "not confirmed; no matching Auth account found";
      }
      throw new ProvisioningError(
        "The Auth Admin API did not confirm creation. Inspect staging Auth before retrying.",
      );
    }

    authUserId = authData.user.id;
    authCreatedByThisRun = true;
    authStatus = "created";

    if (
      authData.user.email?.toLowerCase() !== email.toLowerCase() ||
      authData.user.app_metadata?.role !== "admin"
    ) {
      throw new ProvisioningError(
        "The created Auth account did not have the expected email and trusted admin metadata.",
      );
    }

    const { data: verifiedAuthData, error: verifyAuthError } =
      await supabase.auth.admin.getUserById(authUserId);
    if (
      verifyAuthError ||
      verifiedAuthData.user?.app_metadata?.role !== "admin"
    ) {
      throw new ProvisioningError(
        "Trusted admin metadata could not be verified; the new Auth account will be rolled back if safe.",
      );
    }

    await assertNoConflicts(
      supabase,
      adminDetails.phone,
      email,
      authUserId,
    );

    profileInsertAttempted = true;
    profileStatus = "creation pending";
    const { data: profileData, error: profileError } = await supabase
      .from("users")
      .insert({
        auth_user_id: authUserId,
        role: "admin",
        phone: adminDetails.phone,
        full_name: adminDetails.fullName,
        approval_status: "active",
      })
      .select("id, auth_user_id, role, phone, full_name, approval_status")
      .single();

    if (profileError || !profileData) {
      const verification = await findProfileByAuthId(supabase, authUserId);
      if (verification.error) {
        profileStatus = "unknown; database outcome could not be verified";
        profileOutcomeUnknown = true;
        throw new ProvisioningError(
          "Profile creation returned an uncertain result. The Auth account was retained to avoid deleting a possibly linked account; manual reconciliation is required.",
        );
      }
      if (verification.data) {
        if (
          !isExpectedProfile(
            verification.data,
            authUserId,
            adminDetails.phone,
            adminDetails.fullName,
          )
        ) {
          profileStatus = "unknown; linked profile does not match expected values";
          profileOutcomeUnknown = true;
          throw new ProvisioningError(
            "A profile exists for the new Auth account but does not match the requested admin values; manual reconciliation is required.",
          );
        }
        profileId = verification.data.id;
        profileStatus = "created and verified";
        provisioningSucceeded = true;
      } else {
        profileStatus = "failed";
        throw new ProvisioningError(
          "Profile creation failed; the new Auth account will be deleted if it has no linked profile.",
        );
      }
    } else if (
      !isExpectedProfile(
        profileData,
        authUserId,
        adminDetails.phone,
        adminDetails.fullName,
      )
    ) {
      profileStatus = "unknown; inserted profile did not match expected values";
      profileOutcomeUnknown = true;
      throw new ProvisioningError(
        "The inserted profile did not match the requested values; manual reconciliation is required.",
      );
    } else {
      profileId = profileData.id;
      profileStatus = "created and verified";
      provisioningSucceeded = true;
    }
  } catch (error) {
    failureMessage =
      error instanceof ProvisioningError
        ? error.message
        : "An unexpected error occurred; inspect staging before retrying.";

    if (
      authCreateAttempted &&
      !authCreatedByThisRun &&
      authStatus === "creation outcome unknown until verified"
    ) {
      try {
        const authState = await inspectAuthUsers(
          supabase,
          adminDetails.phone,
          email,
        );
        if (authState.matchingUserId) {
          authUserId = authState.matchingUserId;
          authStatus = "unknown; matching Auth account found";
        } else {
          authStatus = "not confirmed; no matching Auth account found";
        }
      } catch {
        authStatus = "unknown; Auth status could not be checked";
      }
    }

    if (authCreatedByThisRun && authUserId && !provisioningSucceeded) {
      if (!profileOutcomeUnknown) {
        let verification;
        try {
          verification = await findProfileByAuthId(supabase, authUserId);
        } catch {
          profileStatus = "unknown; database outcome could not be verified";
          profileOutcomeUnknown = true;
        }

        if (verification?.error) {
          profileStatus = "unknown; database outcome could not be verified";
          profileOutcomeUnknown = true;
        } else if (verification?.data) {
          if (
            adminDetails &&
            isExpectedProfile(
              verification.data,
              authUserId,
              adminDetails.phone,
              adminDetails.fullName,
            )
          ) {
            profileId = verification.data.id;
            profileStatus = "created and verified";
            provisioningSucceeded = true;
          } else {
            profileStatus = "unknown; linked profile requires manual review";
            profileOutcomeUnknown = true;
          }
        } else if (verification) {
          profileStatus =
            profileInsertAttempted && profileStatus !== "failed"
              ? "failed"
              : profileStatus;
        }
      }

      if (!provisioningSucceeded && !profileOutcomeUnknown) {
        try {
          const { error: deleteError } =
            await supabase.auth.admin.deleteUser(authUserId);
          if (deleteError) {
            cleanupStatus = "failed; the Auth account may remain unlinked";
          } else {
            authStatus = "rolled back; newly created Auth account deleted";
            cleanupStatus = "deleted newly created Auth account";
          }
        } catch {
          cleanupStatus = "failed; the Auth account may remain unlinked";
        }
      } else if (!provisioningSucceeded && profileOutcomeUnknown) {
        cleanupStatus =
          "not attempted because profile linkage could not be verified";
      }
    }
  } finally {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.STAGING_ADMIN_PASSWORD;
  }

  console.log(
    `Target project URL validation: ${targetUrlVerified ? "passed" : "not passed"}`,
  );
  console.log(`Target project ID: ${STAGING_PROJECT_ID}`);
  console.log(`Auth account status: ${authStatus}`);
  console.log(`public.users profile status: ${profileStatus}`);
  console.log(`Auth cleanup status: ${cleanupStatus}`);
  if (profileId) {
    console.log(`Verified profile ID: ${profileId}`);
  }
  if (
    authUserId &&
    !provisioningSucceeded &&
    cleanupStatus !== "deleted newly created Auth account"
  ) {
    console.log(`Auth user ID requiring review: ${authUserId}`);
  }
  if (failureMessage && !provisioningSucceeded) {
    console.error(`Provisioning stopped: ${failureMessage}`);
    process.exitCode = 1;
  } else if (provisioningSucceeded) {
    console.log("Staging administrator provisioning completed.");
  } else {
    console.error("Provisioning did not complete; inspect staging before retrying.");
    process.exitCode = 1;
  }
}

main().catch(() => {
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.STAGING_ADMIN_PASSWORD;
  console.error("Provisioning stopped before status reporting.");
  process.exitCode = 1;
});
