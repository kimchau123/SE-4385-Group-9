let authorizationHeader: string | null = null

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

export function apiUrl(path: string): string {
    return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

export function setCredentials(
    personId:string,
    password:string
) { authorizationHeader = `Basic ${btoa(`${personId}:${password}`)}` 
} 
export function clearCredentials() { 
    authorizationHeader = null 
} 
export async function apiFetch( 
    url: string, 
    options: RequestInit = {} 
): Promise<Response> { 
    const headers = new Headers(options.headers) 
    if (authorizationHeader) { 
        headers.set('Authorization', authorizationHeader) 
    } 
    return fetch(apiUrl(url), {...options, headers })
}