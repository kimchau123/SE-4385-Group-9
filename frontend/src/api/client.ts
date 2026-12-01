let authorizationHeader: string | null = null

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
const GET_CACHE_TTL_MS = 60_000

type CachedResponse = {
    status: number
    statusText: string
    contentType: string | null
    body: string
}

type GetCacheEntry = {
    expiresAt: number
    request: Promise<CachedResponse>
}

const getResponseCache = new Map<string, GetCacheEntry>()

function responseFromCache(cached: CachedResponse): Response {
    return new Response(cached.body || null, {
        status: cached.status,
        statusText: cached.statusText,
        headers: cached.contentType ? { 'Content-Type': cached.contentType } : undefined,
    })
}

function cachedGet(url: string, init: RequestInit, key: string): Promise<Response> {
    const now = Date.now()
    for (const [cacheKey, entry] of getResponseCache) {
        if (entry.expiresAt <= now) getResponseCache.delete(cacheKey)
    }

    const existing = getResponseCache.get(key)
    if (existing && existing.expiresAt > now) {
        return existing.request.then(responseFromCache)
    }
    if (existing) getResponseCache.delete(key)

    const request = fetch(url, init).then(async (response): Promise<CachedResponse> => ({
        status: response.status,
        statusText: response.statusText,
        contentType: response.headers.get('Content-Type'),
        body: await response.text(),
    }))
    const entry = { expiresAt: Number.POSITIVE_INFINITY, request }
    getResponseCache.set(key, entry)

    request.then((cached) => {
        if (getResponseCache.get(key) === entry) {
            if (cached.status >= 200 && cached.status < 300) entry.expiresAt = Date.now() + GET_CACHE_TTL_MS
            else getResponseCache.delete(key)
        }
    }, () => {
        if (getResponseCache.get(key) === entry) getResponseCache.delete(key)
    })

    return request.then(responseFromCache)
}

export function apiUrl(path: string): string {
    return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

export function setCredentials(personId: string, password: string) {
    getResponseCache.clear()
    authorizationHeader = `Basic ${btoa(`${personId}:${password}`)}`
}

export function clearCredentials() {
    getResponseCache.clear()
    authorizationHeader = null
}

export async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
    const headers = new Headers(options.headers)
    if (authorizationHeader) {
        headers.set('Authorization', authorizationHeader)
    }
    const method = (options.method ?? 'GET').toUpperCase()
    const requestUrl = apiUrl(url)
    const requestOptions = { ...options, method, headers }

    if (method === 'GET' && options.cache !== 'no-store') {
        const cacheKey = `${requestUrl}\n${headers.get('Authorization') ?? ''}\n${headers.get('Accept') ?? ''}`
        return cachedGet(requestUrl, requestOptions, cacheKey)
    }

    const response = await fetch(requestUrl, requestOptions)
    if (method !== 'HEAD' && response.ok) getResponseCache.clear()
    return response
}