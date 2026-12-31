import { signOut } from 'firebase/auth';
import { firebaseAuth } from '../firebase';

export const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

// Evita que una petición se quede colgada para siempre si el backend no responde.
export const API_TIMEOUT_MS = 20_000;

export async function getFirebaseToken(forceRefresh = false): Promise<string | null> {
  const user = firebaseAuth.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

// Un fallo de red no es un ApiError del servidor, pero la interfaz lo trata
// igual: necesita un mensaje que pueda enseñar.
function isAbortError(reason: unknown): boolean {
  return reason instanceof DOMException && reason.name === 'AbortError';
}

export class ApiError extends Error {
  status: number;
  body?: unknown;

  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

export async function apiFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const url = typeof input === 'string' && !input.startsWith('http')
    ? `${API_BASE_URL.replace(/\/$/, '')}/${input.replace(/^\//, '')}`
    : input;

  const token = await getFirebaseToken();
  const headers = new Headers(init.headers);

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (!headers.has('Content-Type') && init.body && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      signal: init.signal ?? controller.signal,
    });
  } catch (reason) {
    if (controller.signal.aborted) {
      throw new ApiError('El servidor no ha respost a temps. Comprova que el backend estigui en marxa.', 408);
    }

    // Cancelación del propio cliente: no es un fallo de red.
    if (isAbortError(reason)) {
      throw new ApiError('La petició s’ha cancel·lat.', 499);
    }

    // Fallo de red (sin conexión, servidor caído, DNS…): se traduce a un
    // ApiError para que la interfaz pueda explicarlo en lugar de dejar un
    // «TypeError: Failed to fetch» sin contexto.
    throw new ApiError(
      'No s’ha pogut connectar amb el servidor. Comprova la connexió a internet.',
      0,
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (response.status === 401) {
    // Només una petició que portava token pot expirar la sessió. Un 401 d'una
    // petició sense token (per exemple un endpoint públic consultat mentre la
    // sessió encara no s'ha restaurat) no ha de desconnectar l'usuari: si no,
    // una simple recàrrega de la pàgina el faria tornar a iniciar sessió.
    if (token) {
      await signOut(firebaseAuth).catch(() => undefined);
    }
    throw new ApiError('Sessió caducada. Torna a iniciar sessió.', 401);
  }

  return response;
}

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => ({}));
    const message = typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string'
      ? body.message
      : `Error ${response.status}`;
    throw new ApiError(message, response.status, body);
  }

  // Una respuesta sin cuerpo (por ejemplo, un 204 No Content de los endpoints DELETE)
  // no tiene JSON que parsear. Si se intentara, response.json() lanzaría un error de
  // sintaxis y el llamante creería que la operación ha fallado cuando en realidad
  // ha ido bien. Se devuelve undefined en su lugar.
  if (response.status === 204) return undefined as T;

  const text = await response.text();
  if (text.trim() === '') return undefined as T;

  return JSON.parse(text) as T;
}

export async function apiGet<T>(input: RequestInfo | URL): Promise<T> {
  const response = await apiFetch(input, { method: 'GET' });
  return parseJson<T>(response);
}

export async function apiPost<T>(input: RequestInfo | URL, body: unknown): Promise<T> {
  const response = await apiFetch(input, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return parseJson<T>(response);
}

// Enviam un formulari multipart (per exemple, una imatge). El navegador posa
// el Content-Type amb el límit de les parts, així que no s'ha de posar a mà.
export async function apiPostForm<T>(input: RequestInfo | URL, form: FormData): Promise<T> {
  const response = await apiFetch(input, {
    method: 'POST',
    body: form,
  });
  return parseJson<T>(response);
}

export async function apiPatch<T>(input: RequestInfo | URL, body: unknown): Promise<T> {
  const response = await apiFetch(input, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return parseJson<T>(response);
}

export async function apiPut<T>(input: RequestInfo | URL, body: unknown): Promise<T> {
  const response = await apiFetch(input, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  return parseJson<T>(response);
}

export async function apiDelete<T>(input: RequestInfo | URL, body?: unknown): Promise<T> {
  const response = await apiFetch(input, {
    method: 'DELETE',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return parseJson<T>(response);
}
