export const platforms = [
  { key: "facebook", name: "Facebook", host: "facebook.com" },
  { key: "instagram", name: "Instagram", host: "instagram.com" },
  { key: "whatsapp", name: "WhatsApp", host: "whatsapp.com" },
  { key: "tiktok", name: "TikTok", host: "tiktok.com" },
] as const;

export function profileUrl(
  platform: (typeof platforms)[number],
  raw: string | undefined,
) {
  const value = (raw || "").trim();
  if (!value) return "";
  if (platform.key === "whatsapp" && /^[+\d\s()-]+$/.test(value)) {
    const digits = value
      .replace(/\D/g, "")
      .replace(/^00/, "")
      .replace(/^01(?=\d{9}$)/, "201");
    return /^[1-9]\d{6,14}$/.test(digits) ? "https://wa.me/" + digits : "";
  }
  try {
    const url = new URL(value.includes("://") ? value : "https://" + value);
    const host = url.hostname;
    const validHost =
      host === platform.host ||
      host.endsWith("." + platform.host) ||
      (platform.key === "whatsapp" && host === "wa.me") ||
      (platform.key === "facebook" && host === "fb.me");
    return url.protocol === "https:" &&
      validHost &&
      !url.username &&
      !url.password &&
      !url.port &&
      (url.pathname !== "/" || url.search)
      ? url.href
      : "";
  } catch {
    return "";
  }
}
export function socialLinks(config: Record<string, string>) {
  return platforms
    .map((platform) => ({
      name: platform.name,
      url: profileUrl(platform, config[platform.key]),
    }))
    .filter((link) => link.url);
}
