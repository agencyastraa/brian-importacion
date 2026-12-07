// Turno de asesores compartido por las landings de Brian Importa
// (página principal, Puerta a Puerta y carros).
// Cada llamada suma 1 a un contador compartido (Upstash Redis) y devuelve
// el asesor que toca, en este orden: Yurelith, Martín, Jean, Christian.
// Si el contador no está conectado, responde 503 y la landing usa un asesor al azar.

const ASESORES = [
  { n: 'Yurelith', tel: '584225010432' },
  { n: 'Martín', tel: '584225011152' },
  { n: 'Jean', tel: '584225011145' },
  { n: 'Christian', tel: '584144974176' }
];

const CLAVE = 'brian:landings:turno';

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Usa POST' });
    return;
  }

  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    res.status(503).json({ error: 'El contador de turnos no está conectado' });
    return;
  }

  try {
    const r = await fetch(url.replace(/\/$/, '') + '/incr/' + encodeURIComponent(CLAVE), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token }
    });
    if (!r.ok) throw new Error('Redis respondió ' + r.status);
    const datos = await r.json();
    const turno = Number(datos.result);
    if (!Number.isFinite(turno) || turno < 1) throw new Error('Turno inválido');
    const asesor = ASESORES[(turno - 1) % ASESORES.length];
    res.status(200).json({ n: asesor.n, tel: asesor.tel, turno: turno });
  } catch (e) {
    res.status(503).json({ error: 'No se pudo leer el contador de turnos' });
  }
};
