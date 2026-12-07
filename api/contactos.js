// Descarga los contactos guardados como archivo para Excel (separado por punto y coma, con acentos).
// Uso: /api/contactos?clave=LA_CLAVE   (la clave está en la variable CONTACTOS_CLAVE de Vercel)

const COLUMNAS = [
  ['fecha', 'Fecha (hora de Venezuela)'], ['landing', 'Landing'], ['nombre', 'Nombre'], ['correo', 'Correo'],
  ['asesor', 'Asesor'], ['telefono_asesor', 'Teléfono del asesor'], ['metros_cubicos', 'Metros cúbicos'],
  ['peso_kg', 'Peso (kg)'], ['se_cobra', 'Se cobra (metros cúbicos)'], ['monto_aproximado', 'Monto aproximado (USD)'],
  ['origen', 'Origen'], ['campana', 'Campaña'], ['palabra_clave', 'Palabra clave'], ['anuncio', 'Anuncio'],
  ['dispositivo', 'Dispositivo'], ['pagina', 'Página']
];
const LISTA = 'brian:contactos';

function celda(v) { const s = String(v == null ? '' : v); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function horaVenezuela(iso) {
  try { return new Date(iso).toLocaleString('es-VE', { timeZone: 'America/Caracas', hour12: false }); } catch (e) { return iso; }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const clave = process.env.CONTACTOS_CLAVE;
  if (!clave) { res.status(503).send('Falta configurar la clave de descarga'); return; }
  const pedida = (req.query && req.query.clave) || '';
  if (pedida !== clave) { res.status(401).send('Clave incorrecta'); return; }

  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) { res.status(503).send('Almacenamiento no conectado'); return; }

  try {
    const r = await fetch(url.replace(/\/$/, '') + '/lrange/' + encodeURIComponent(LISTA) + '/0/-1', { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) throw new Error('Redis respondió ' + r.status);
    const filas = ((await r.json()).result || []).map(function (s) { try { return JSON.parse(s); } catch (e) { return null; } }).filter(Boolean);
    const lineas = [COLUMNAS.map(function (c) { return c[1]; }).join(';')];
    filas.forEach(function (f) {
      lineas.push(COLUMNAS.map(function (c) { return celda(c[0] === 'fecha' ? horaVenezuela(f.fecha) : f[c[0]]); }).join(';'));
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Contactos Brian Importa.csv"');
    res.status(200).send('﻿' + lineas.join('\r\n'));
  } catch (e) {
    res.status(503).send('No se pudieron leer los contactos');
  }
};
