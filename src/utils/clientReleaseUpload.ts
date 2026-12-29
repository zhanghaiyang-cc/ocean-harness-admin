import axios from "axios";

export const PLATFORM_OPTIONS = [
  { value: "android", label: "Android 系统" },
  { value: "mac", label: "macOS 系统" },
  { value: "win", label: "Windows 系统" },
];

export const ARCH_OPTIONS = [
  { value: "any", label: "通用（不区分架构）" },
  { value: "arm64", label: "arm64" },
  { value: "x64", label: "x64" },
];

export const PLATFORM_EXTENSIONS: Record<string, string[]> = {
  android: ["apk"],
  mac: ["dmg"],
  win: ["exe"],
};

/**
 * SHA-256 of a local file. WebCrypto has no streaming digest, so the whole file
 * is held in one ArrayBuffer while hashing: ~310 MB for a mac installer.
 */
export async function sha256OfFile(file: File): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("当前浏览器不支持 WebCrypto，无法计算校验值");
  const digest = await subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** PostObject direct upload; `file` must be the last form field. */
export async function uploadToOss(
  host: string,
  fields: Record<string, string>,
  file: File,
  onProgress?: (ratio: number) => void,
): Promise<void> {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    form.append(name, value);
  }
  form.append("file", file);
  // OSS rejects the admin Bearer header, and the shared client caps at 60s.
  await axios.post(host, form, {
    timeout: 0,
    withCredentials: false,
    onUploadProgress: (event) => {
      if (event.total) onProgress?.(event.loaded / event.total);
    },
  });
}

export function fileExtension(name: string): string {
  const index = name.lastIndexOf(".");
  return index < 0 ? "" : name.slice(index + 1).toLowerCase();
}

/** major*10000 + minor*100 + patch — the same rule the backend enforces. */
export function semverToCode(versionName: string): number | null {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(versionName.trim());
  if (!match) return null;
  const [major, minor, patch] = match.slice(1).map(Number);
  return major * 10000 + minor * 100 + patch;
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}
