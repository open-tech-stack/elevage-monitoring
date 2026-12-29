import { ApiError } from '../errors';
import { authedFetch, http } from './http';

/** Les fichiers sont privés : une photo se range dans un champ texte sous la forme « media:<id> » et ne se lit qu'avec le jeton de connexion. */
export const MEDIA_PREFIX = 'media:';
export const isMediaRef = (v: string | undefined): v is string => !!v && v.startsWith(MEDIA_PREFIX);
export const mediaIdOf = (ref: string) => ref.slice(MEDIA_PREFIX.length);

export interface UploadContext { farmId: string; purpose: 'TASK_PROOF' | 'INCIDENT' | 'BATCH' | 'DOCUMENT' | 'OTHER'; refType?: string; refId?: string }
interface ApiMedia { id: string; kind: string; name: string; size: number; contentType: string }

/** Réduit une grande photo avant l'envoi (le téléphone en prend de 5 à 10 Mo) ; les autres fichiers partent tels quels. */
async function shrink(file: File, max = 1600): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || typeof document === 'undefined') return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('Image illisible.')); i.src = url; });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    if (scale === 1 && file.size < 1_500_000) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? file), 'image/jpeg', 0.8));
  } catch { return file; } finally { URL.revokeObjectURL(url); }
}

/** Envoie un fichier au service media et renvoie sa référence « media:<id> ». */
export async function uploadFile(file: File, ctx: UploadContext): Promise<string> {
  const blob = await shrink(file);
  const form = new FormData();
  form.append('farmId', ctx.farmId); form.append('purpose', ctx.purpose);
  if (ctx.refType) form.append('refType', ctx.refType);
  if (ctx.refId) form.append('refId', ctx.refId);
  form.append('file', blob, blob === file ? file.name : file.name.replace(/\.\w+$/, '') + '.jpg');
  const created = await http<ApiMedia>('POST', '/media', form);
  return MEDIA_PREFIX + created.id;
}

const urls = new Map<string, Promise<string>>();
/** Lit un fichier privé avec le jeton et renvoie une adresse locale (blob:) utilisable dans <img>. Gardée en mémoire pour ne pas retélécharger. */
export function mediaUrl(ref: string): Promise<string> {
  const id = mediaIdOf(ref);
  let p = urls.get(id);
  if (!p) {
    p = authedFetch('GET', `/media/${id}/content`).then(async (r) => URL.createObjectURL(await r.blob())).catch((e) => { urls.delete(id); throw e instanceof ApiError ? e : new ApiError(503, 'Fichier indisponible.'); });
    urls.set(id, p);
  }
  return p;
}
