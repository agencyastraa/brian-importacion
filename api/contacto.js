// Guarda cada formulario completo de las landings de Brian Importa
// (Puerta a Puerta e Investigación en China) y avisa cuando la persona toca WhatsApp.
//  1. Lo guarda como respaldo en Upstash Redis (se descarga desde /api/contactos?clave=...).
//  2. Lo manda a la hoja de Google "Brian Importa - Contactos de landings" (Apps Script).
//
// Formulario nuevo:   POST { id, servicio, nombre, correo, detalle, asesor, ... }
// Tocó WhatsApp:      POST { accion: 'whatsapp', id }

// Dirección de la aplicación web de Apps Script que escribe en la hoja.
const HOJA_URL = process.env.HOJA_CONTACTOS_URL || 'https://script.google.com/macros/s/AKfycbxF_2QPpqUs-dXskdAjc5OLq4uuA9IuPAkccmcZPz6Zpx2B4SjtnHc1ieIx9ZjYbpcr/exec';

const CAMPOS = ['servicio', 'detalle', 'asesor', 'telefono_asesor', 'productos', 'experiencia',
  'metros_cubicos', 'peso_kg', 'se_cobra', 'monto_aproximado',
  'origen', 'campana', 'palabra_clave', 'anuncio', 'dispositivo', 'pagina'];
const LISTA = 'brian:contactos';
const LISTA_WA = 'brian:whatsapp';

function texto(v, max) { return String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, max || 300); }
function idValido(v) { const s = texto(v, 40); return /^[a-z0-9]{6,40}$/i.test(s) ? s : ''; }

function detalleCarga(f) {
  if (!f.metros_cubicos) return '';
  let s = 'Carga de ' + f.metros_cubicos + ' metros cúbicos';
  if (f.se_cobra && f.se_cobra !== f.metros_cubicos) s += ', se cobra ' + f.se_cobra;
  if (f.peso_kg) s += ', ' + f.peso_kg + ' kg';
  if (f.monto_aproximado) s += '. Total aproximado: $' + f.monto_aproximado;
  return s;
}

async function guardarRedis(lista, obj) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return false;
  try {
    const r = await fetch(url.replace(/\/$/, ''), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(['RPUSH', lista, JSON.stringify(obj)])
    });
    return r.ok;
  } catch (e) { return false; }
}

async function enviarHoja(obj) {
  if (!HOJA_URL) return false;
  const ctrl = new AbortController();
  const t = setTimeout(function () { ctrl.abort(); }, 9000);
  try {
    const r = await fetch(HOJA_URL, {
      method: 'POST', redirect: 'follow', signal: ctrl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(obj)
    });
    return r.ok;
  } catch (e) { return false; } finally { clearTimeout(t); }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); res.status(405).json({ error: 'Usa POST' }); return; }

  let d = req.body;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }
  if (!d || typeof d !== 'object') { res.status(400).json({ error: 'Datos inválidos' }); return; }

  // La persona tocó el botón de WhatsApp
  if (d.accion === 'whatsapp') {
    const id = idValido(d.id);
    if (!id) { res.status(400).json({ error: 'Falta el identificador' }); return; }
    const aviso = { fecha: new Date().toISOString(), id: id };
    const [enRedis, enHoja] = await Promise.all([guardarRedis(LISTA_WA, aviso), enviarHoja({ accion: 'whatsapp', id: id })]);
    res.status(enRedis || enHoja ? 200 : 503).json({ ok: enRedis || enHoja });
    return;
  }

  // Formulario nuevo: solo con nombre y correo válidos
  const nombre = texto(d.nombre, 120), correo = texto(d.correo, 160).toLowerCase();
  if (nombre.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) { res.status(400).json({ error: 'Faltan nombre o correo válidos' }); return; }

  const fila = { fecha: new Date().toISOString(), id: idValido(d.id) || (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)) };
  CAMPOS.forEach(function (c) { fila[c] = texto(d[c], c === 'detalle' || c === 'productos' ? 600 : 300); });
  fila.nombre = nombre; fila.correo = correo;
  fila.servicio = fila.servicio || texto(d.landing, 60) || 'Puerta a puerta';
  if (!fila.detalle) fila.detalle = detalleCarga(fila);

  const [enRedis, enHoja] = await Promise.all([guardarRedis(LISTA, fila), enviarHoja(Object.assign({ accion: 'nuevo' }, fila))]);
  if (!enRedis && !enHoja) { res.status(503).json({ error: 'No se pudo guardar' }); return; }
  res.status(200).json({ ok: true, hoja: enHoja });
};
