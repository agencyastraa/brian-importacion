// Descarga de respaldo de los contactos guardados, como archivo para Excel
// (separado por punto y coma, con acentos). La hoja de Google es la principal.
// Uso: /api/contactos?clave=LA_CLAVE   (la clave está en la variable CONTACTOS_CLAVE de Vercel)

const COLUMNAS = [
  ['fecha', 'Fecha (hora de Venezuela)'], ['servicio', 'Servicio'], ['nombre', 'Nombre'], ['correo', 'Correo'],
  ['detalle', 'Datos del formulario'], ['asesor', 'Asesor'], ['whatsapp', 'Tocó WhatsApp'],
  ['origen', 'Origen'], ['campana', 'Campaña'], ['palabra_clave', 'Palabra clave'], ['anuncio', 'Anuncio'],
  ['dispositivo', 'Dispositivo'], ['pagina', 'Página']
];
const LISTA = 'brian:contactos';
const LISTA_WA = 'brian:whatsapp';

function celda(v) { const s = String(v == null ? '' : v); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function horaVenezuela(iso) {
  try { return new Date(iso).toLocaleString('es-VE', { timeZone: 'America/Caracas', hour12: false }); } catch (e) { return iso; }
}
function detalleCarga(f) {
  if (!f.metros_cubicos) return '';
  let s = 'Carga de ' + f.metros_cubicos + ' metros cúbicos';
  if (f.se_cobra && f.se_cobra !== f.metros_cubicos) s += ', se cobra ' + f.se_cobra;
  if (f.peso_kg) s += ', ' + f.peso_kg + ' kg';
  if (f.monto_aproximado) s += '. Total aproximado: $' + f.monto_aproximado;
  return s;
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

  async function leer(lista) {
    const r = await fetch(url.replace(/\/$/, '') + '/lrange/' + encodeURIComponent(lista) + '/0/-1', { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) throw new Error('Redis respondió ' + r.status);
    return ((await r.json()).result || []).map(function (s) { try { return JSON.parse(s); } catch (e) { return null; } }).filter(Boolean);
  }

  try {
    const [filas, avisos] = await Promise.all([leer(LISTA), leer(LISTA_WA)]);
    const tocaron = new Set(avisos.map(function (a) { return a.id; }));
    const lineas = [COLUMNAS.map(function (c) { return c[1]; }).join(';')];
    filas.forEach(function (f) {
      const v = {
        fecha: horaVenezuela(f.fecha), servicio: f.servicio || f.landing || 'Puerta a puerta',
        detalle: f.detalle || detalleCarga(f), whatsapp: f.id && tocaron.has(f.id) ? 'Sí' : 'No'
      };
      lineas.push(COLUMNAS.map(function (c) { return celda(c[0] in v ? v[c[0]] : f[c[0]]); }).join(';'));
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Contactos Brian Importa.csv"');
    res.status(200).send('﻿' + lineas.join('\r\n'));
  } catch (e) {
    res.status(503).send('No se pudieron leer los contactos');
  }
};
