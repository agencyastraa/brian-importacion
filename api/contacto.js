// Guarda cada formulario enviado en la landing de Puerta a Puerta (Upstash Redis).
// Se descargan todos juntos como archivo de Excel desde /api/contactos?clave=...

const CAMPOS = ['nombre', 'correo', 'asesor', 'telefono_asesor', 'metros_cubicos', 'peso_kg', 'se_cobra',
  'monto_aproximado', 'origen', 'campana', 'palabra_clave', 'anuncio', 'dispositivo', 'pagina'];
const LISTA = 'brian:contactos';

function texto(v, max) { return String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, max || 300); }

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); res.status(405).json({ error: 'Usa POST' }); return; }

  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) { res.status(503).json({ error: 'Almacenamiento no conectado' }); return; }

  let d = req.body;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }
  if (!d || typeof d !== 'object') { res.status(400).json({ error: 'Datos inválidos' }); return; }

  const nombre = texto(d.nombre, 120), correo = texto(d.correo, 160).toLowerCase();
  if (nombre.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) { res.status(400).json({ error: 'Faltan nombre o correo válidos' }); return; }

  const fila = { fecha: new Date().toISOString(), landing: texto(d.landing || 'Puerta a Puerta', 60) };
  CAMPOS.forEach(function (c) { fila[c] = texto(d[c]); });
  fila.nombre = nombre; fila.correo = correo;

  try {
    const r = await fetch(url.replace(/\/$/, ''), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(['RPUSH', LISTA, JSON.stringify(fila)])
    });
    if (!r.ok) throw new Error('Redis respondió ' + r.status);
    res.status(200).json({ ok: true });
  } catch (e) {
    res.status(503).json({ error: 'No se pudo guardar' });
  }
};
