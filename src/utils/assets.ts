const SAFE_RASTER_DATA_RE =
  /^data:image\/(jpeg|jpg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/i;

export function resolveAssetUrl(rawPath?: string): string {
  if (!rawPath) return '';
  const trimmed = rawPath.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();

  if (lower.startsWith('data:')) {
    return SAFE_RASTER_DATA_RE.test(trimmed) ? trimmed : '';
  }
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return '';
  }
  if (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('blob:')
  ) {
    return trimmed;
  }

  const base = import.meta.env?.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRelative = trimmed.replace(/^\/+/, '');
  return `${normalizedBase}${cleanRelative}`;
}
