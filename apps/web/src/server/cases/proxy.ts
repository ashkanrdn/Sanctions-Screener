const workerApiOrigin = "http://127.0.0.1:4010";

export async function proxyCaseApi(pathname: string, init?: RequestInit) {
  return fetch(`${workerApiOrigin}${pathname}`, {
    ...init,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });
}
