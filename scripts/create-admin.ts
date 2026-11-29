/**
 * Creates (or promotes) a user allowed into /admin. Run it yourself:
 *
 *   pnpm create-admin <email>
 *
 * A random password is generated and printed once (change it later from the
 * Supabase dashboard if you like). Existing users are just promoted.
 */
import { randomBytes } from "node:crypto";
import { scriptClient } from "./_db";

async function main() {
  const [email] = process.argv.slice(2);
  if (!email) {
    console.error("usage: pnpm create-admin <email>");
    process.exit(1);
  }
  const db = scriptClient();
  const password = randomBytes(12).toString("base64url");

  let userId: string | undefined;
  let createdNew = false;
  const { data: created, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (created?.user) {
    userId = created.user.id;
    createdNew = true;
  } else if (error && /already|registered|exists/i.test(error.message)) {
    for (let page = 1; !userId; page++) {
      const { data: list, error: listErr } = await db.auth.admin.listUsers({ page, perPage: 200 });
      if (listErr) throw listErr;
      userId = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
      if (list.users.length < 200) break;
    }
    if (!userId) throw error;
  } else {
    throw error;
  }

  const { error: insErr } = await db.from("admins").upsert({ user_id: userId });
  if (insErr) throw insErr;
  console.log(`Admin ready: ${email}`);
  if (createdNew) console.log(`Password: ${password}  (shown once — store it now)`);
  else console.log("Existing user promoted; their password is unchanged.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
