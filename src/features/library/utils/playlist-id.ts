export function playlistIdFromInput(input: string) {
  const value = input.trim();
  const valid = /^[1-9]\d{0,18}$/;
  if (valid.test(value)) return value;
  const link = value.match(/https?:\/\/(?:y\.)?music\.163\.com\/[^\s]+/i)?.[0];
  if (!link) return null;
  const url = new URL(link.replace("/#/", "/"));
  const match = url.pathname.match(/^\/(?:m\/)?playlist(?:\/(\d+))?\/?$/);
  if (!match) return null;
  const id = match[1] ?? url.searchParams.get("id");
  return id && valid.test(id) ? id : null;
}
