export const shared = true;

export async function request(path, data) {
  const response = await fetch('http://127.0.0.1:3001/' + path, {
    signal: AbortSignal.timeout(4000),
    method: data ? 'POST' : 'GET',
    headers: data && { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}
