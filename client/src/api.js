const BASE = 'http://localhost:3001';

export const getToken = () => localStorage.getItem('rota_token');
export const setToken = t => localStorage.setItem('rota_token', t);
export const clearToken = () => localStorage.removeItem('rota_token');

const h = () => ({
  'Content-Type': 'application/json',
  ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
});

const handle = async r => {
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || 'Request failed');
  return data;
};

export const api = {
  get:    path          => fetch(`${BASE}${path}`, { headers: h() }).then(handle),
  post:   (path, body)  => fetch(`${BASE}${path}`, { method:'POST',  headers: h(), body: JSON.stringify(body) }).then(handle),
  patch:  (path, body)  => fetch(`${BASE}${path}`, { method:'PATCH', headers: h(), body: JSON.stringify(body) }).then(handle),
  delete: path          => fetch(`${BASE}${path}`, { method:'DELETE', headers: h() }).then(handle),
};
