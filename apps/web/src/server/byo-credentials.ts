import { BYO_CREDENTIAL_FIELDS } from "@/lib/byo-credentials";

export function readByoCredentialEnv(headers: Headers): NodeJS.ProcessEnv {
  const env = {} as NodeJS.ProcessEnv;

  for (const field of BYO_CREDENTIAL_FIELDS) {
    const value = headers.get(field.header)?.trim();
    if (value) {
      env[field.env] = value;
    }
  }

  return env;
}

export function mergeByoCredentialEnv(headers: Headers): NodeJS.ProcessEnv {
  return {
    ...process.env,
    ...readByoCredentialEnv(headers)
  };
}
