export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...extraHeaders,
    },
  });
}

export function errorJson(status, code, message, details) {
  const body = { ok: false, error: code, message };
  if (details !== undefined) body.details = details;
  return json(body, status);
}
