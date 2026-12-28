export function cookieValue(cookies: string, name: string): string {
  const value = cookies.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  if (!value) return "";
  try { return decodeURIComponent(value.slice(value.indexOf("=") + 1)); }
  catch { return ""; }
}
