import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const target = resolve("supabase/functions/.env");
const example = resolve("supabase/functions/.env.example");

if (!existsSync(example)) {
  console.error("supabase/functions/.env.example is missing.");
  process.exit(1);
}

if (!existsSync(target)) {
  const template = readFileSync(example, "utf8");
  const generated = template
    .replace(
      /^CONTACT_IP_SALT=.*$/m,
      `CONTACT_IP_SALT=${randomBytes(32).toString("base64url")}`,
    )
    .replace(
      /^MCP_ADMIN_TOKEN=.*$/m,
      `MCP_ADMIN_TOKEN=${randomBytes(32).toString("base64url")}`,
    );
  writeFileSync(target, generated, "utf8");
  console.log(`Created ${target}`);
  console.log("Generated CONTACT_IP_SALT and MCP_ADMIN_TOKEN (values not printed).");
} else {
  console.log(`${target} already exists; leaving it untouched.`);
}

const current = readFileSync(target, "utf8");
const missing = ["RESEND_API_KEY", "CONTACT_TO_EMAIL"].filter((key) => {
  const match = new RegExp(`^${key}=(.*)$`, "m").exec(current);
  return !match || !match[1].trim();
});

if (missing.length) {
  console.log(`Still blank: ${missing.join(", ")}`);
} else {
  console.log("Resend values are present.");
}
console.log("Never commit this file. It is covered by .gitignore.");
